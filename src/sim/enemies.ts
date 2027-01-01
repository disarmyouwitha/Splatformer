/** Monsters: how they patrol, hunt, attack and drop in from drains. */
import {enemyAttention,enemyTarget} from '../enemy.ts';
import {bossCannons,enemyMuzzle} from '../enemy-motion.ts';
import {enemyStats,isSalmon,salmonStats} from '../enemy-stats.ts';
import {MAWS_WINDUP,MAWS_EXPOSED,MAWS_BITE_DAMAGE,MAWS_BITE_LIFT,inBiteZone} from '../enemy-tactics.ts';
import {SALMON_INK,SALMON_INK_OWNER} from '../ink-palette.ts';
import {patrolLimits,type EnemySpawn} from '../maps.ts';
import {HALF,hitBlock,faceCellCenter,type Block} from '../physics.ts';
import {faced,placed} from '../placed.ts';
import {drainsInSight,patrolInView,roomSpot} from '../room-spots.ts';
import {bs,clearInWorld,clearSight,wallsAt} from './contacts.ts';
import type {Drain} from './drain.ts';
import {course,props,protectedBySpawn,room,shield} from './level.ts';
import {announce,burst,flash,game,p,rand,tuning,type Enemy} from './state.ts';
import {sideSight} from './turn.ts';
import {damage,inkBlast,spawnShot} from './weapons.ts';

const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
/** A new monster, at a place in the view being shown. */
export function spawnEnemy(spawn:EnemySpawn,{deck,x,z}=roomSpot(course(),spawn)):Enemy{
 const {kind,y}=spawn;
 // A small monster with no patrol starts out facing right, and all others left.
 const range=patrolLimits(spawn),direction=isSalmon(kind)&&!range.left&&!range.right?1:-1;
 return faced(room,placed(room,{x,y,z,deck,kind,home:placed(room,{x,z}),range,hp:enemyStats[kind].hp,
  timer:1+rand(roomSpot(course(),spawn).x),attention:enemyAttention(),aimAngle:0,attackTime:0,attackSlot:0,attackCount:0,
  hitTime:0,deathTime:0,moving:false,rise:0,exposed:0,stun:0,shieldHits:0}),direction);
}
/** Where a monster's patrol starts, and how far it goes each way in this view. */
const beat=(e:Enemy)=>({from:e.home.x,patrol:patrolInView(e.range,room.view)});
const mostDrains=3,fallGravity=26;
/** Once a turn has settled, the nearest drains on screen open. Each works once until the level restarts. */
export function updateDrains(dt:number){
 if(game.turnedDrains){
  game.turnedDrains=false;
  if(!p.dead)for(const d of drainsInSight(game.drains.filter(d=>d.waiting),sideSight(),{x:p.x,y:p.y,z:p.z}).slice(0,
   mostDrains))d.start();
 }
 for(const d of game.drains){
  const next=d.advance(dt);
  if(next!==undefined)dropEnemy(d,next);
 }
}
function dropEnemy(d:Drain,index:number){
 const {kind,y}=d.spawn,deck=room.surfaces[d.deck].block,side=(index%2?-1:1)*Math.ceil(index/2)*.8;
 const margin=Math.min(deck.w/2,enemyStats[kind].width*.45);
 const x=clamp(d.x+side,deck.x+margin,deck.x+deck.w-margin);
 const e=spawnEnemy({kind,x:0,y},{deck:d.deck,x,z:d.z});
 e.range=patrolLimits({kind,x,y});e.fall=0;e.direction=Math.sign(p.x-x)||1;
 e.y=Math.max(y,d.mouth-enemyStats[kind].height*.6);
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
}
/** The ledge a monster stands on. */
function enemyDeck(e:Enemy):Block|undefined{
 return room.surfaces[e.deck]?.block;
}
/** Whether a monster can touch her. It has to be in her lane, give or take half of each of them. With FEZ depth on, any
    lane will do. */
const inHerLane=(e:Enemy)=>!!tuning.fezDepth||Math.abs(p.z-e.z)<enemyStats[e.kind].width/2+HALF;
function seesRunner(e:Enemy){
 return clearSight({x:e.x,y:e.y+enemyStats[e.kind].height*.5,z:e.z},{x:p.x,y:p.y+.5,z:p.z});
}
/** Salmonids leave a strip of ink behind them. */
function leaveTrail(e:Enemy,deck:Block,oldX:number,reach:number,deep=0){
 const at=(oldX+e.x)/2-deck.x,radius=reach+Math.abs(e.x-oldX)/2;
 // Ink at another depth can line up with this lane and still leave it bare.
 const bare=deck.ink.top.some((_,i)=>{
  const spot=faceCellCenter(deck,'top',i);
  return Math.abs(spot-at)<=radius&&room.inkInLane(deck,'top',spot,e.z)!==SALMON_INK_OWNER;
 });
 if(!bare)return;
 room.splat(deck,'top',at,e.z,radius,deep||radius,SALMON_INK_OWNER);
 announce({type:'splash',block:deck,face:'top',at,owner:SALMON_INK_OWNER,z:1.69});
}
function salmonHit(enemy:Enemy,amount:number){
 if(!damage(amount,SALMON_INK))return false;
 p.ground=null;
 p.vx=(Math.sign(p.x-enemy.x)||enemy.direction)*3.6;
 p.vy=Math.max(p.vy,1.9);
 return true;
}

function salmonPlayerDeck(){
 if(p.ground&&!props.isCrate(p.ground))return p.ground;
 // An airborne player still belongs to the highest ledge below their feet.
 // A gap, or a landing on a different ledge, breaks pursuit.
 let deck:Block|null=null;
 for(const b of bs){
  const top=b.y+b.h;
  if(p.x<b.x||p.x>b.x+b.w||top>p.y+.04||props.isCrate(b))continue;
  if(!deck||top>deck.y+deck.h)deck=b;
 }
 return deck;
}

/** A monster blocks her way on foot or swimming, at any depth of its platform, unless a wall stands in between. She can always
    walk out of one she is already in. */
export function monsterAhead(fromX:number,toX:number,height:number){
 const deck=salmonPlayerDeck(),ground=room.surfaces.findIndex(s=>s.block===deck);
 if(ground<0)return toX;
 for(const e of game.enemies){
  const stats=enemyStats[e.kind],way=Math.sign(toX-fromX),reach=stats.width*.45+HALF,left=(e.x-fromX)*way;
  // A Maws under the ink is not in the way.
  if(e.hp<=0||e.fall!==undefined||e.kind==='maws'&&e.rise<.35||left<=0||(e.x-toX)*way>=reach)continue;
  if(e.y>=p.y+height-.015||e.y+stats.height<=p.y+.015||!room.samePlatform(ground,e.deck))continue;
  if(!clearInWorld({x:fromX,y:p.y+height/2,z:p.z},{x:e.x,y:p.y+height/2,z:e.z}))continue;
  toX=left>=reach?e.x-way*reach:fromX;
 }
 return toX;
}

/** What stands on a monster's way at this height, for a body from `lo` to `hi` across, anywhere between two depths. */
const standing=(y:number,lo:number,hi:number,back:number,front:number)=>room.surfaces.filter(s=>s.opaque&&s.block.y<y&&s.block.y+s.block.h>y&&
 s.block.x<hi-.001&&s.block.x+s.block.w>lo+.001&&s.back<front+.001&&s.front>back-.001);
/** Moves a monster into another lane if its floor reaches there and nothing is in the way. Top-only walls are only in the way where it
    ends up. */
function takeLane(e:Enemy,z:number,y:number,lo:number,hi:number){
 const floor=room.surfaces[e.deck];
 if(!floor||z<floor.back+HALF-.001||z>floor.front-HALF+.001)return false;
 if(standing(y,lo,hi,z,z).length||standing(y,e.x-.1,e.x+.1,Math.min(e.z,z),Math.max(e.z,z)).some(s=>!s.block.topOnly))return false;
 e.z=z;
 return true;
}
/** Whether a monster can walk on to `next`. Full walls in its lane stop it. It steps in front of a top-only one, as she does, if there is
    floor for it there, and stays in that lane unless Tune says to step back. `y` is the height it looks at. */
function wayOn(e:Enemy,next:number,margin:number,y:number){
 const way=Math.sign(next-e.x);
 if(!way)return true;
 if(tuning.stepBack&&e.aside&&(room.view-e.aside.view)%2===0){
  const home=room.view===e.aside.view?e.aside.z:-e.aside.z;
  // It gets well clear of the wall first. A monster shuffles back between its swings, and would only have to come out again.
  if(takeLane(e,home,y,e.x-margin-1,e.x+margin+1))e.aside=undefined;
 }
 if(hitBlock(wallsAt(e.z),e.x,y,next+way*margin,y))return false;
 const {z}=e,lo=Math.min(e.x,next+way*margin),hi=Math.max(e.x,next+way*margin);
 // One it is already inside, after a turn, does not hold it.
 const ahead=standing(y,lo,hi,z,z).filter(({block:b})=>b.topOnly&&(way>0?b.x>=e.x:b.x+b.w<=e.x));
 if(!ahead.length)return true;
 let front=Math.max(...ahead.map(s=>s.front))+HALF;
 for(let s;(s=standing(y,lo,hi,front,front).find(s=>s.block.topOnly));)front=s.front+HALF;
 if(!takeLane(e,front,y,lo,hi))return false;
 e.aside??={z,view:room.view};
 return true;
}

type Spec=typeof salmonStats[keyof typeof salmonStats];
/** It paints up to the front of its body, and as deep as it is wide. */
const SCRAPPER_TRAIL=.65,SCRAPPER_DEEP=enemyStats.scrapper.width/2;
function updateAmbusher(e:Enemy,dt:number,playerDeck:Block|null){
 const deck=enemyDeck(e);
 if(!deck)return;
 const nearby=playerDeck===deck&&seesRunner(e);
 const margin=e.kind==='scrapper' ? .82 : .15;
 const {from,patrol}=beat(e);
 const left=Math.max(deck.x+margin,from-patrol.left);
 const right=Math.min(deck.x+deck.w-margin,from+patrol.right);
 const dx=p.x-e.x;
 e.moving=false;
 if(e.kind==='maws'){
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
    if(nearby&&inHerLane(e)&&inBiteZone(e,p.x,p.y)&&damage(MAWS_BITE_DAMAGE,SALMON_INK)){
     p.ground=null;p.wall=null;
     p.vx=0;p.vy=Math.max(p.vy,MAWS_BITE_LIFT);
    }
   }
   return;
  }
  if(nearby&&inHerLane(e)&&Math.abs(dx)<.45&&e.timer<=0){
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
 // With nowhere to go, it stays facing the way it does.
 const patrols=right-left>.04;
 if(target===undefined&&patrols&&((e.direction>0&&e.x>=right-.02)||(e.direction<0&&e.x<=left+.02)))e.direction*=-1;
 const goal=target===undefined?(e.direction>0?right:left):clamp(target,lo,hi);
 const delta=goal-e.x;
 if(Math.abs(delta)>.02)e.direction=Math.sign(delta);
 // At the end of its floor it can go no closer, but it still turns to her.
 else if(nearby&&Math.abs(dx)>.02)e.direction=Math.sign(dx);
 const contact=e.kind==='scrapper'&&nearby&&inHerLane(e)&&Math.abs(dx)<1.17&&dx*e.direction>=0&&p.y<e.y+enemyStats.scrapper.height*.74;
 if(contact){
  if(e.timer<=0&&salmonHit(e,25))e.timer=.9;
  return;
 }
 const speed=target===undefined ? .85 : e.kind==='maws'?3.8:2.45;
 const next=e.x+clamp(delta,-speed*dt,speed*dt);
 if(wayOn(e,next,margin,e.y+.25)){
  const oldX=e.x;
  e.moving=Math.abs(next-oldX)>.001;
  e.x=next;
  // A Maws swims under the surface, so only the Scrapper paints.
  if(e.moving&&e.kind==='scrapper')leaveTrail(e,deck,oldX,SCRAPPER_TRAIL,SCRAPPER_DEEP);
 }else if(target===undefined&&patrols)e.direction*=-1;
}

/** Slides a monster out of the spawn shield. True while it is on its way out. */
function leaveSpawn(e:Enemy,dt:number){
 const stats=enemyStats[e.kind];
 if(!shield.covers(e.z,stats.width*.45))return false;
 const outside=shield.enemyBoundary(e.x,e.y+Math.min(stats.height*.5,.7),stats.width*.45);
 if(outside!==e.x){
  const next=e.x+Math.sign(outside-e.x)*Math.min(Math.abs(outside-e.x),dt*13);
  if(!hitBlock(wallsAt(e.z),e.x,e.y+.2,next,e.y+.2)){
   e.x=next;e.direction=Math.sign(outside-shield.x);
   e.moving=true;e.attackTime=0;e.timer=Math.max(e.timer,.15);
   announce({type:'shield',x:e.x,y:e.y+.3});
   return true;
  }
 }
 return false;
}
type Reach={deck:Block|undefined;nearby:boolean;smallfry:boolean};
/** Small ones bite on contact. Larger ones swing, and paint where the swing lands. */
function strike(e:Enemy,spec:Spec,{nearby,smallfry}:Reach,wasAttacking:number){
 const touching=nearby&&inHerLane(e)&&Math.abs(p.x-e.x)<spec.reach&&p.y>=e.y-.1&&p.y<e.y+enemyStats[e.kind].height;
 if(smallfry&&touching&&e.timer<=0&&salmonHit(e,spec.damage)){
  e.timer=spec.recovery;
  e.attackTime=spec.windup;
 }
 if(!smallfry&&wasAttacking>.14&&e.attackTime<=.14){
  const strikeX=e.x+e.direction*spec.reach*.66;
  if(!clearSight({x:e.x,y:e.y+.35,z:e.z},{x:strikeX,y:e.y+.07,z:e.z}))return;
  inkBlast(strikeX,e.y+.07,spec.reach*.78,SALMON_INK_OWNER,e.z);
  burst(strikeX,e.y+.15,false,SALMON_INK);
  if(nearby&&inHerLane(e)&&Math.abs(p.x-strikeX)<spec.reach*.85&&Math.abs(p.y-e.y)<.85)salmonHit(e,spec.damage);
 }
}
/** Walks after the runner on its own ledge, or up and down its patrol. */
function walk(e:Enemy,spec:Spec,{deck,nearby,smallfry}:Reach,dt:number){
 const stats=enemyStats[e.kind];
 const margin=stats.width*.38;
 const {from,patrol}=beat(e);
 const lo=deck?deck.x+margin:from,hi=deck?deck.x+deck.w-margin:from;
 const patrolLeft=Math.min(from,Math.max(lo,from-patrol.left));
 const patrolRight=Math.max(from,Math.min(hi,from+patrol.right));
 if(lo>=hi)return;
 if(!nearby&&patrolRight-patrolLeft>.04){
  if(e.x<=patrolLeft+.02)e.direction=1;
  else if(e.x>=patrolRight-.02)e.direction=-1;
 }
 const approach=nearby&&smallfry?(Math.sign(e.x-p.x)||-e.direction)*.54:0;
 const goal=nearby?clamp(p.x+approach,lo,hi):e.direction===1?patrolRight:patrolLeft;
 const delta=goal-e.x;
 if(Math.abs(delta)>.015)e.direction=Math.sign(delta);
 else if(nearby&&Math.abs(p.x-e.x)>.02)e.direction=Math.sign(p.x-e.x);
 const inReach=nearby&&inHerLane(e)&&!smallfry&&Math.abs(p.x-e.x)<=spec.reach&&Math.abs(p.y-e.y)<.95;
 if(inReach&&e.timer<=0){
  e.attackTime=spec.windup;
  e.timer=spec.recovery;
 }else{
  // A Chum shuffles back into swing range during its recovery.
  const move=inReach?(Math.abs(delta)<spec.reach*.85?-e.direction*spec.pace*dt:0)
   :Math.sign(delta)*Math.min(Math.abs(delta),(nearby?spec.speed:spec.pace)*dt);
  const next=clamp(e.x+move,lo,hi);
  if(wayOn(e,next,margin,e.y+stats.height*.35))e.x=next;
  else if(!nearby)e.direction=-e.direction;
 }
}
function updateSalmon(e:Enemy,dt:number,playerDeck:Block|null,wasAttacking:number){
 const oldX=e.x,spec=salmonStats[e.kind as keyof typeof salmonStats],deck=enemyDeck(e);
 const reach:Reach={deck,nearby:!!deck&&playerDeck===deck&&seesRunner(e),smallfry:e.kind==='smallfry'||e.kind==='goldie'};
 strike(e,spec,reach,wasAttacking);
 if(!e.attackTime)walk(e,spec,reach,dt);
 e.moving=Math.abs(e.x-oldX)>.12*dt;
 if(e.moving&&deck)leaveTrail(e,deck,oldX,spec.trail);
}
/** How far a floating monster bobs above its place. Its shots leave from there too. */
export const hover=(e:Enemy)=>e.kind==='drone'||e.kind==='lobber'?Math.sin(game.elapsed*3+e.x)*.12:0;
/** Drones, sentries and the rest drift along their patrol. */
function drift(e:Enemy,dt:number){
 const oldX=e.x,{from,patrol}=beat(e);
 if(patrol.left||patrol.right){
  const wave=Math.sin(game.elapsed*(e.kind==='boss'?.65:1.3)+from);
  const next=from+wave*(wave<0?patrol.left:patrol.right),{width,height}=enemyStats[e.kind];
  if(wayOn(e,next,width*.38,e.y+height*.35))e.x=next;
 }
 e.speed=dt>0?(e.x-oldX)/dt:0;
 e.moving=Math.abs(e.speed)>.12;
}
function updateGunner(e:Enemy,dt:number){
 const stats=enemyStats[e.kind],oldX=e.x;
 const visible=seesRunner(e);
 if(!visible)e.attention.lastSeen=null;
 const target=visible?enemyTarget(e.attention,e.x,e.y,p,dt,stats.range):null;
 drift(e,dt);
 e.warning=undefined;
 if(!target){if(e.moving)e.direction=e.x<oldX?-1:1;return;}
 const dx=target.x-e.x;
 e.direction=dx<0?-1:1;
 const guns=e.kind==='boss'?bossCannons(e.hp,stats.hp):0;
 const slot=e.kind==='boss'?(guns===2?e.attackCount%2:guns===1?1:2):0;
 const origin=enemyMuzzle(e.kind,stats.width,stats.height,e.direction,slot);
 const x=e.x+origin.x,y=e.y+hover(e)+origin.y;
 if(!clearSight({x:e.x,y:e.y+stats.height*.5,z:e.z},{x,y,z:e.z})||
  !clearSight({x,y,z:e.z},{...target,z:p.z}))return;
 const aimX=target.x-x,aimY=target.y-y,d=Math.hypot(aimX,aimY)||1,angle=Math.atan2(aimY,aimX);
 e.aimAngle=Math.atan2(aimY,Math.abs(aimX));
 if(e.kind==='sentry'&&e.timer<.65&&e.timer>0)e.warning={fromX:origin.x,fromY:origin.y,x:target.x-e.x,y:target.y-e.y-hover(e)};
 if(e.timer<=0)shoot(e,{x,y,aimX,aimY,d,angle,guns,slot});
}
/** `guns` is how many cannons a boss has left, and `slot` which one fires. */
type Aimed={x:number;y:number;aimX:number;aimY:number;d:number;angle:number;guns:number;slot:number};
function shoot(e:Enemy,{x,y,aimX,aimY,d,angle,guns,slot}:Aimed){
 e.attackTime=.24;e.attackSlot=slot;e.attackCount++;
 const z=tuning.fezDepth?p.z:e.z;
 flash(x,y,e.kind==='boss'?1.1:.55);
 if(e.kind==='lobber'||(e.kind==='boss'&&slot===1)){
  const time=Math.max(.75,Math.min(1.5,Math.abs(aimX)/8));
  spawnShot(x,y,aimX/time,aimY/time+7*time,true,false,14,true,1,z);
  e.timer=e.kind==='boss'?(guns===2?1.35:1.75):2.45;
 }else if(e.kind==='sentry'){
  spawnShot(x,y,aimX/d*24,aimY/d*24,true,false,0,false,1,z);e.timer=2.3;
 }else{
  const spread=e.kind==='boss'?(slot===2?[-.36,-.18,0,.18,.36]:[-.25,0,.25]):e.kind==='rival'?[-.075,.075]:[0];
  for(const offset of spread)spawnShot(x,y,11*Math.cos(angle+offset),11*Math.sin(angle+offset),true,false,.7,false,1,z);
  e.timer=e.kind==='boss'?(slot===2?1.5:1.05):e.kind==='rival'?1.15:1.45;
 }
}

export function updateEnemies(dt:number){
 const playerDeck=p.dead||protectedBySpawn()?null:salmonPlayerDeck();
 for(const e of game.enemies){
  if(e.hp<=0){e.deathTime=Math.max(0,e.deathTime-dt);continue;}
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
