/** Monsters: how they patrol, hunt, attack and drop in from drains. */
import {drainsInSight,patrolInView,roomSpot,turnSpot} from '../room-spots';
import {SewerDrain} from '../sewer-drain';
import {droneArt} from '../chamber-art';
import {enemyAttention,enemyTarget} from '../enemy';
import * as T from 'three';
import {mesh} from '../actors';
import {hitBlock,type Block,faceCellCenter} from '../physics';
import {HOSTILE_INK,SALMON_INK,SALMON_INK_OWNER} from '../ink-palette';
import {patrolLimits} from '../maps';
import {enemyMaterial,enemyStats} from '../combat-art';
import {hasEnemyModel} from '../enemy-model';
import {MAWS_WINDUP,MAWS_EXPOSED,MAWS_BITE_DAMAGE,MAWS_BITE_LIFT,inBiteZone} from '../enemy-tactics';
import {isSalmon,salmonStats} from '../salmon-enemy';
import {createEnemyVisual} from '../enemy-visual';
import {bossCannons,enemyMuzzle} from '../enemy-motion';
import {type Enemy,p,game} from './state';
import {course} from './campaign';
import {modelLook,group,rand} from './stage';
import {salmonInkMat,hostileInkMat,runoff} from './paint';
import {burst,enemyFlash} from './effects';
import {inkBlast,damage,spawnShot,fire} from './weapons';
import {room,courseProps,spawnShield,protectedBySpawn} from './arena';
import {bs,wallsAt} from './contacts';
import {sideSight,flatSide,cameraOrbit} from './camera';

const droneMat=droneArt();
export function makeEnemy(spawn:ReturnType<typeof course>['enemies'][number]):Enemy{
 const {y,kind}=spawn,stats=enemyStats[kind],e=new T.Group();
 const spot=roomSpot(course(),spawn),{x}=spot,range=patrolLimits(spawn);
 const visual=createEnemyVisual(kind,(isSalmon(kind)||hasEnemyModel(kind))?salmonInkMat:kind==='drone'?droneMat:enemyMaterial(kind),
  modelLook);
 visual.body.position.z=0;
 const bar=mesh(new T.PlaneGeometry(stats.width*.8,.09),isSalmon(kind)||kind==='maws'||kind==='scrapper'?salmonInkMat:hostileInkMat,0,
  stats.height+.14,0);
 const warning=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),
  new T.LineBasicMaterial({color:HOSTILE_INK.light,transparent:true,opacity:.75}));
 warning.visible=false;bar.visible=kind!=='maws';e.add(visual.body,bar,warning);e.position.set(x,y,0);group.add(e);
 return {z:spot.z,deck:spot.deck,home:{x:spot.x,z:spot.z},range,kind,x,y,origin:x,patrol:{...range},hp:stats.hp,mesh:e,visual,
  timer:1+rand(x),attention:enemyAttention(),warning,bar,direction:-1,aimAngle:0,attackTime:0,attackSlot:0,attackCount:0,hitTime:0,
  deathTime:0,moving:false,rise:0,exposed:0,stun:0,shieldHits:0};
}
/** The monster keeps its place in the room while the view goes round it. */
export function turnEnemy(e:Enemy,dir:-1|1){
 ({x:e.x,z:e.z}=turnSpot(e,dir));
 e.home=turnSpot(e.home,dir);e.origin=e.home.x;
 e.patrol=patrolInView(e.range,room.view);
 e.attackTime=0;e.warning.visible=false;e.mesh.position.x=e.x;
}
const mostDrains=3,fallGravity=26;
/** Once a turn has settled, the nearest drains on screen open. Each works once until the level restarts. */
export function updateDrains(dt:number){
 if(game.turnedDrains){
  game.turnedDrains=false;
  if(!p.dead)for(const d of drainsInSight(game.drains.filter(d=>d.waiting),sideSight().here,{x:p.x,y:p.y,z:p.z}).slice(0,
   mostDrains))d.start();
 }
 for(const d of game.drains){
  const next=d.advance(dt);
  if(next!==undefined)dropEnemy(d,next);
 }
}
function dropEnemy(d:SewerDrain,index:number){
 const {kind,y}=d.spawn,deck=room.surfaces[d.deck].block,side=(index%2?-1:1)*Math.ceil(index/2)*.8;
 const margin=Math.min(deck.w/2,enemyStats[kind].width*.45);
 const x=T.MathUtils.clamp(d.x+side,deck.x+margin,deck.x+deck.w-margin);
 const e=makeEnemy({kind,x:0,y});
 const range=patrolLimits({kind,x,y});
 Object.assign(e,{x,z:d.z,deck:d.deck,home:{x,z:d.z},origin:x,range,patrol:patrolInView(range,room.view),fall:0,
  direction:Math.sign(p.x-x)||1});
 e.y=Math.max(y,d.mouth-enemyStats[kind].height*.6);
 e.mesh.position.set(x,e.y,0);
 game.enemies.push(e);
 burst(d.x,d.mouth-.1,false,SALMON_INK);
}
/** A dropped monster falls to its platform and only then starts to hunt. */
function fallEnemy(e:Enemy,dt:number){
 const deck=enemyDeck(e)!,floor=deck.y+deck.h;
 e.fall!+=fallGravity*dt;e.y-=e.fall!*dt;
 if(e.y<=floor){
  e.y=floor;e.fall=undefined;e.timer=Math.max(e.timer,.5);
  if(isSalmon(e.kind)||e.kind==='scrapper')inkBlast(e.x,floor+.07,.9,SALMON_INK_OWNER,e.z);
  burst(e.x,floor+.15,false,SALMON_INK);
 }
 e.mesh.position.y=e.y;
}
/** The ledge a monster stands on. */
function enemyDeck(e:Enemy):Block|undefined{
 return room.surfaces[e.deck]?.block;
}
/** Salmonids leave a strip of ink behind them. */
function leaveTrail(e:Enemy,deck:Block,oldX:number,reach:number){
 const at=(oldX+e.x)/2-deck.x,radius=reach+Math.abs(e.x-oldX)/2;
 const bare=deck.ink.top.some((owner,i)=>owner!==SALMON_INK_OWNER&&Math.abs(faceCellCenter(deck,'top',i)-at)<=radius);
 if(!bare)return;
 room.splat(deck,'top',at,e.z,radius,radius,SALMON_INK_OWNER);
 runoff.splash(deck,'top',at,SALMON_INK_OWNER);
}
function salmonHit(enemy:Enemy,amount:number){
 if(!damage(amount,SALMON_INK))return false;
 p.ground=null;
 p.vx=(Math.sign(p.x-enemy.x)||enemy.direction)*3.6;
 p.vy=Math.max(p.vy,1.9);
 return true;
}

function salmonPlayerDeck(){
 if(p.ground&&!courseProps.isCrate(p.ground))return p.ground;
 // An airborne player still belongs to the highest ledge below their feet.
 // A gap, or a landing on a different ledge, breaks pursuit.
 let deck:Block|null=null;
 for(const b of bs){
  const top=b.y+b.h;
  if(p.x<b.x||p.x>b.x+b.w||top>p.y+.04||courseProps.isCrate(b))continue;
  if(!deck||top>deck.y+deck.h)deck=b;
 }
 return deck;
}

type Spec=typeof salmonStats[keyof typeof salmonStats];
const SCRAPPER_TRAIL=.5;
function updateAmbusher(e:Enemy,dt:number,playerDeck:Block|null){
 const deck=enemyDeck(e);
 if(!deck)return;
 const nearby=playerDeck===deck;
 const margin=e.kind==='scrapper' ? .82 : .15;
 const left=Math.max(deck.x+margin,e.origin-e.patrol.left);
 const right=Math.min(deck.x+deck.w-margin,e.origin+e.patrol.right);
 const dx=p.x-e.x;
 e.moving=false;
 if(e.kind==='maws'){
  e.bar.visible=e.exposed>0;
  if(e.exposed>0){
   e.exposed=Math.max(0,e.exposed-dt);
   e.rise=Math.min(1,(MAWS_EXPOSED-e.exposed)*8,e.exposed*5);
   return;
  }
  if(e.attackTime>0){
   e.attackTime=Math.max(0,e.attackTime-dt);
   if(!e.attackTime){
    e.exposed=MAWS_EXPOSED;e.rise=.01;
    e.timer=MAWS_EXPOSED+.7;
    if(nearby&&inBiteZone(e,p.x,p.y)&&damage(MAWS_BITE_DAMAGE,SALMON_INK)){
     p.ground=null;p.wall=null;
     p.vx=0;p.vy=Math.max(p.vy,MAWS_BITE_LIFT);
    }
   }
   return;
  }
  if(nearby&&Math.abs(dx)<.45&&e.timer<=0){
   e.attackTime=MAWS_WINDUP;
   return;
  }
 }else{
  e.stun=Math.max(0,e.stun-dt);
  if(e.stun>0)return;
 }
 const target=nearby?p.x:undefined;
 const lo=deck.x+margin,hi=deck.x+deck.w-margin;
 if(lo>=hi)return;
 if(target===undefined&&((e.direction>0&&e.x>=right-.02)||(e.direction<0&&e.x<=left+.02)))e.direction*=-1;
 const goal=target===undefined?(e.direction>0?right:left):T.MathUtils.clamp(target,lo,hi);
 const delta=goal-e.x;
 if(Math.abs(delta)>.02)e.direction=Math.sign(delta);
 const contact=e.kind==='scrapper'&&nearby&&Math.abs(dx)<1.17&&dx*e.direction>=0&&p.y<e.y+enemyStats.scrapper.height*.74;
 if(contact){
  if(e.timer<=0&&salmonHit(e,25))e.timer=.9;
  return;
 }
 const speed=target===undefined ? .85 : e.kind==='maws'?3.8:2.45;
 const next=e.x+T.MathUtils.clamp(delta,-speed*dt,speed*dt);
 if(!hitBlock(wallsAt(e.z),e.x,e.y+.25,next+e.direction*margin,e.y+.25)){
  const oldX=e.x;
  e.moving=Math.abs(next-oldX)>.001;
  e.x=next;e.mesh.position.x=next;
  // A Maws swims under the surface, so only the Scrapper paints.
  if(e.moving&&e.kind==='scrapper')leaveTrail(e,deck,oldX,SCRAPPER_TRAIL);
 }else if(target===undefined)e.direction*=-1;
}

/** Slides a monster out of the spawn shield. True while it is on its way out. */
function leaveSpawn(e:Enemy,dt:number){
 const stats=enemyStats[e.kind];
 const outside=spawnShield.enemyBoundary(e.x,e.y+Math.min(stats.height*.5,.7),stats.width*.45);
 if(outside!==e.x){
  const next=e.x+Math.sign(outside-e.x)*Math.min(Math.abs(outside-e.x),dt*13);
  if(!hitBlock(wallsAt(e.z),e.x,e.y+.2,next,e.y+.2)){
   e.x=next;e.mesh.position.x=next;e.direction=Math.sign(outside-spawnShield.x);
   e.moving=true;e.attackTime=0;e.timer=Math.max(e.timer,.15);
   spawnShield.flash(e.x,e.y+.3);
   return true;
  }
 }
 return false;
}
type Reach={deck:Block|undefined;nearby:boolean;smallfry:boolean};
/** Small ones bite on contact. Larger ones swing, and paint where the swing lands. */
function strike(e:Enemy,spec:Spec,{nearby,smallfry}:Reach,wasAttacking:number){
 const touching=nearby&&Math.abs(p.x-e.x)<spec.reach&&p.y>=e.y-.1&&p.y<e.y+enemyStats[e.kind].height;
 if(smallfry&&touching&&e.timer<=0&&salmonHit(e,spec.damage)){
  e.timer=spec.recovery;
  e.attackTime=spec.windup;
 }
 if(!smallfry&&wasAttacking>.14&&e.attackTime<=.14){
  const strikeX=e.x+e.direction*spec.reach*.66;
  inkBlast(strikeX,e.y+.07,spec.reach*.78,SALMON_INK_OWNER,e.z);
  burst(strikeX,e.y+.15,false,SALMON_INK);
  if(nearby&&Math.abs(p.x-strikeX)<spec.reach*.85&&Math.abs(p.y-e.y)<.85)salmonHit(e,spec.damage);
 }
}
/** Walks after the runner on its own ledge, or up and down its patrol. */
function walk(e:Enemy,spec:Spec,{deck,nearby,smallfry}:Reach,dt:number){
 const stats=enemyStats[e.kind];
 const margin=stats.width*.38;
 const lo=deck?deck.x+margin:e.origin,hi=deck?deck.x+deck.w-margin:e.origin;
 const patrolLeft=Math.min(e.origin,Math.max(lo,e.origin-e.patrol.left));
 const patrolRight=Math.max(e.origin,Math.min(hi,e.origin+e.patrol.right));
 if(lo>=hi)return;
 if(!nearby){
  if(e.x<=patrolLeft+.02)e.direction=1;
  else if(e.x>=patrolRight-.02)e.direction=-1;
 }
 const approach=nearby&&smallfry?(Math.sign(e.x-p.x)||-e.direction)*.54:0;
 const goal=nearby?T.MathUtils.clamp(p.x+approach,lo,hi):e.direction===1?patrolRight:patrolLeft;
 const delta=goal-e.x;
 if(Math.abs(delta)>.015)e.direction=Math.sign(delta);
 const inReach=nearby&&!smallfry&&Math.abs(p.x-e.x)<=spec.reach&&Math.abs(p.y-e.y)<.95;
 if(inReach&&e.timer<=0){
  e.attackTime=spec.windup;
  e.timer=spec.recovery;
 }else{
  // A Chum shuffles back into swing range during its recovery.
  const move=inReach?(Math.abs(delta)<spec.reach*.85?-e.direction*spec.pace*dt:0)
   :Math.sign(delta)*Math.min(Math.abs(delta),(nearby?spec.speed:spec.pace)*dt);
  const next=T.MathUtils.clamp(e.x+move,lo,hi);
  const direction=Math.sign(next-e.x);
  const height=e.y+stats.height*.35;
  const blocked=direction&&hitBlock(wallsAt(e.z),e.x,height,next+direction*margin,height);
  if(blocked){
   if(!nearby)e.direction=-e.direction;
  }else e.x=next;
  e.mesh.position.x=e.x;
 }
}
function updateSalmon(e:Enemy,dt:number,playerDeck:Block|null,wasAttacking:number){
 const oldX=e.x,spec=salmonStats[e.kind as keyof typeof salmonStats],deck=enemyDeck(e);
 const reach:Reach={deck,nearby:!!deck&&playerDeck===deck,smallfry:e.kind==='smallfry'||e.kind==='goldie'};
 strike(e,spec,reach,wasAttacking);
 if(!e.attackTime)walk(e,spec,reach,dt);
 e.moving=Math.abs(e.x-oldX)>.12*dt;
 if(e.moving&&deck)leaveTrail(e,deck,oldX,spec.trail);
}
/** How far a floating monster bobs above its place. Its shots leave from there too. */
export const hover=(e:Enemy)=>e.kind==='drone'||e.kind==='lobber'?Math.sin(game.elapsed*3+e.x)*.12:0;
/** Drones, sentries and the rest drift along their patrol. */
function patrol(e:Enemy,dt:number){
 const oldX=e.x;
 if(e.patrol.left||e.patrol.right){
  const wave=Math.sin(game.elapsed*(e.kind==='boss'?.65:1.3)+e.origin);
  e.x=e.origin+wave*(wave<0?e.patrol.left:e.patrol.right);
  e.mesh.position.x=e.x;
 }
 e.speed=dt>0?(e.x-oldX)/dt:0;
 e.moving=Math.abs(e.speed)>.12;
 e.mesh.position.y=e.y+hover(e);
}
function showWarning(e:Enemy,from:{x:number;y:number},target:{x:number;y:number}){
 e.warning.visible=true;
 const pos=e.warning.geometry.attributes.position;
 pos.setXYZ(0,from.x,from.y,0);
 pos.setXYZ(1,target.x-e.x,target.y-e.y-hover(e),0);
 pos.needsUpdate=true;
 e.warning.geometry.computeBoundingSphere();
}
function updateGunner(e:Enemy,dt:number){
 const stats=enemyStats[e.kind],oldX=e.x;
 const target=enemyTarget(e.attention,e.x,e.y,p,dt,stats.range);
 patrol(e,dt);
 e.warning.visible=false;
 if(!target){if(e.moving)e.direction=e.x<oldX?-1:1;return;}
 const dx=target.x-e.x;
 e.direction=dx<0?-1:1;
 const guns=e.kind==='boss'?bossCannons(e.hp,stats.hp):0;
 const slot=e.kind==='boss'?(guns===2?e.attackCount%2:guns===1?1:2):0;
 const origin=enemyMuzzle(e.kind,stats.width,stats.height,e.direction,slot);
 const x=e.x+origin.x,y=e.y+hover(e)+origin.y;
 const aimX=target.x-x,aimY=target.y-y,d=Math.hypot(aimX,aimY)||1,angle=Math.atan2(aimY,aimX);
 e.aimAngle=Math.atan2(aimY,Math.abs(aimX));
 if(e.kind==='sentry'&&e.timer<.65&&e.timer>0)showWarning(e,origin,target);
 if(e.timer<=0)shoot(e,{x,y,aimX,aimY,d,angle,guns,slot});
}
/** `guns` is how many cannons a boss has left, and `slot` which one fires. */
type Aimed={x:number;y:number;aimX:number;aimY:number;d:number;angle:number;guns:number;slot:number};
function shoot(e:Enemy,{x,y,aimX,aimY,d,angle,guns,slot}:Aimed){
 e.attackTime=.24;e.attackSlot=slot;e.attackCount++;
 enemyFlash(x,y,e.kind==='boss'?1.1:.55);
 if(e.kind==='lobber'||(e.kind==='boss'&&slot===1)){
  const time=Math.max(.75,Math.min(1.5,Math.abs(aimX)/8));
  spawnShot(x,y,aimX/time,aimY/time+7*time,true,false,14,true);
  e.timer=e.kind==='boss'?(guns===2?1.35:1.75):2.45;
 }else if(e.kind==='sentry'){
  spawnShot(x,y,aimX/d*24,aimY/d*24,true,false,0);e.timer=2.3;
 }else{
  const spread=e.kind==='boss'?(slot===2?[-.36,-.18,0,.18,.36]:[-.25,0,.25]):e.kind==='rival'?[-.075,.075]:[0];
  for(const offset of spread)fire(x,y,Math.cos(angle+offset),Math.sin(angle+offset),true);
  e.timer=e.kind==='boss'?(slot===2?1.5:1.05):e.kind==='rival'?1.15:1.45;
 }
}

export function updateEnemies(dt:number){
 const playerDeck=p.dead||protectedBySpawn()?null:salmonPlayerDeck();
 for(const e of game.enemies){
  if(e.hp<=0)continue;
  if(e.fall!==undefined){e.hitTime=Math.max(0,e.hitTime-dt);fallEnemy(e,dt);continue;}
  if(leaveSpawn(e,dt))continue;
  e.hitTime=Math.max(0,e.hitTime-dt);e.timer-=dt;
  if(e.kind==='maws'||e.kind==='scrapper'){updateAmbusher(e,dt,playerDeck);continue;}
  const wasAttacking=e.attackTime;
  e.attackTime=Math.max(0,e.attackTime-dt);
  if(isSalmon(e.kind))updateSalmon(e,dt,playerDeck,wasAttacking);
  else updateGunner(e,dt);
 }
}
export function animateEnemies(dt:number){
 for(const d of game.drains)d.draw(game.elapsed,flatSide()?room.foregroundDepth-.1:d.z);
 for(const e of game.enemies){
  // Seen flat, monsters draw in front of the scenery, as everything collides in 2D.
  e.mesh.position.z=flatSide()?room.foregroundDepth:e.z;
  if(e.hp<=0){e.deathTime=Math.max(0,e.deathTime-dt);if(e.deathTime<=0){e.mesh.visible=false;continue;}}
  e.visual.update({speed:e.moving&&e.speed!==undefined?e.speed*e.direction:undefined,cameraYaw:cameraOrbit,rise:e.rise,stunned:e.stun>0,
   time:game.elapsed+e.origin*.13,moving:e.moving,aim:e.aimAngle,direction:e.direction,attackTime:e.attackTime,attackSlot:e.attackSlot,
   hitTime:e.hitTime,hp:e.hp,deathTime:e.deathTime});
 }
}
