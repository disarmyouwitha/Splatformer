/** Shots, bombs, and the damage and paint they leave. */
import {inkEffect} from '../chamber-art';
import {enemyBulletHits} from '../enemy';
import {advanceInk,INK_SPEED,INK_LIFETIME,INK_DRIP_SPACING,INK_DRIP_RADIUS} from '../ink-flight';
import * as T from 'three';
import {mesh} from '../actors';
import {facePoint,faceVisibleFrom,hitBlock,type Block} from '../physics';
import {HOSTILE_INK,type InkPalette} from '../ink-palette';
import {SplatBombModel} from '../splat-bomb-model';
import {cuttleWeapons,type CuttleWeapon} from '../cuttle-weapons';
import {combatPose} from '../input';
import {basic} from '../art';
import {BOMB_REST_HEIGHT,bombSupport} from '../bomb-shape';
import {advanceBomb,blastDamage,launchBomb,blastReachesDeckMark,BOMB_COST,BLAST_RADIUS,type Bomb} from '../bomb';
import {enemyStats} from '../combat-art';
import {mawsCanCatchBomb,SCRAPPER_STUN,shielded as shieldFaces} from '../enemy-tactics';
import {bossCannons,enemyMuzzle} from '../enemy-motion';
import {toast,physicsConsole} from './page';
import {type Shot,p,type Enemy,game} from './state';
import {scene,damageVeil,rand,modelLook,bombPreview} from './stage';
import {runoff,friendlyPalette} from './paint';
import {burst,enemyFlash} from './effects';
import {aim,playerMuzzle,playerShotDirection} from './aim';
import {room,spawnShield,courseProps,exitGoal,exitReady,goals,unlockBombMarker,playDepth,protectedBySpawn} from './arena';
import {bs,inkRayTargets,shotBlocks} from './contacts';
import {drawDepth,cameraView} from './camera';

export let shots:Shot[]=[];
let bombs:(Bomb&{z:number;mesh:T.Object3D;model?:SplatBombModel})[]=[];
export function clearProjectiles(){
 for(const s of shots)if(s.mesh)scene.remove(s.mesh);shots=[];
 for(const b of bombs)removeBomb(b);bombs=[];
}
/** Ink from a blast, on every face it can see. */
export function inkBlast(x:number,y:number,radius:number,owner:number,z:number){
 const solids=shotBlocks(z);
 for(const block of solids)for(const face of ['top','bottom','left','right'] as const){
  const horizontal=face==='top'||face==='bottom';
  const at=horizontal?T.MathUtils.clamp(x-block.x,0,block.w):T.MathUtils.clamp(y-block.y,0,block.h);
  const point=facePoint(block,face,at);
  const distance=Math.hypot(x-point.x,y-point.y);
  if(distance>=radius||!faceVisibleFrom(block,face,at,x,y,solids))continue;
  if(room.offDepth(block,z)&&(room.hiddenAt(x,y,z)||
   room.hiddenAt(point.x-point.nx*.015,point.y-point.ny*.015,z,block)))continue;
  const span=Math.sqrt(radius**2-distance**2)*.83;
  if(!room.splat(block,face,at,z,span,span*.78,owner,false,!!physicsConsole.settings.blockCoveredInk))continue;
  const rim=room.visibleRim(block,point.x-point.nx*.035,point.y-point.ny*.035);
  if(rim!==undefined)runoff.splash(block,face,at,owner,rim+.09);
 }
}
export function spawnShot(x:number,y:number,vx:number,vy:number,enemy:boolean,droplet=false,gravity=.7,blast=false,damage=1,z=playDepth(),stayInLane=room.hiddenAt(x,y,z)){
 const m=enemy?inkEffect(true,'drop',.43,.25):null;
 if(m){m.position.set(x,y,z);m.rotation.z=Math.atan2(vy,vx);scene.add(m);}
 shots.push({x,y,z,vx,vy,stayInLane,age:0,life:enemy?3:INK_LIFETIME,damage,enemy,droplet,gravity,blast,distance:0,nextDrip:.3,mesh:m});
}
function paintImpact(hit:NonNullable<ReturnType<typeof hitBlock>>,enemy:boolean,droplet:boolean,damage=1,z=playDepth()){
 if(courseProps.isCrate(hit.b)){
  if(!enemy&&!droplet){
   courseProps.damage(bs,hit.b,damage,hit);
   burst(hit.x,hit.y);
  }
  return;
 }
 const radius=droplet?INK_DRIP_RADIUS:enemy?.65:1.05;
 const mark=room.splat(hit.b,hit.face,hit.at,z,radius,radius*.86,enemy?2:1,false,!!physicsConsole.settings.blockCoveredInk);
 if(!droplet){
  burst(hit.x,hit.y,enemy,friendlyPalette,mark?.z??room.faceDepth(hit.b,z));
  const point=facePoint(hit.b,hit.face,hit.at);
  const rim=room.visibleRim(hit.b,point.x-point.nx*.035,point.y-point.ny*.035);
  if(mark&&rim!==undefined)runoff.splash(hit.b,hit.face,hit.at,enemy?2:1,rim+.09);
 }
}
function playerInkHit(x:number,y:number,nx:number,ny:number,z=playDepth(),stayInLane?:boolean){
 return room.inkHit(inkRayTargets(z),x,y,nx,ny,z,!!physicsConsole.settings.inkPastLedges,
  !!physicsConsole.settings.blockCoveredInk,stayInLane);
}
export function firePlayer(weapon:(typeof cuttleWeapons)[CuttleWeapon]){
 const facing=combatPose(p.facing,aim.x,aim.y,true).facing;
 const z=playDepth();
 const {origin,hit,stayInLane}=playerInkLaunch(playerMuzzle(facing,true),z);
 if(hit)paintImpact(hit,false,false,weapon.damage,z);
 else{
  const direction=playerShotDirection(origin);
  spawnShot(origin.x,origin.y,direction.x*weapon.speed,direction.y*weapon.speed,false,false,.7,false,weapon.damage,z,stayInLane);
 }
}
export function playerInkLaunch(muzzle:{x:number;y:number},z=playDepth()){
 return room.inkLaunch(inkRayTargets(z),{x:p.x,y:p.y+.73},muzzle,z,
  !!physicsConsole.settings.inkPastLedges,!!physicsConsole.settings.blockCoveredInk);
}
export function fire(x:number,y:number,dx:number,dy:number,enemy=false){
 const speed=enemy?11:INK_SPEED;
 spawnShot(x,y,dx*speed,dy*speed,enemy);
}
function shedInk(s:Shot,nx:number,ny:number){
 // Simulate falling paint coverage without showing individual tiny sprinkles.
 const length=Math.hypot(nx-s.x,ny-s.y);
 const end=s.distance+length;
 while(s.nextDrip<=end&&length>0){
  const t=(s.nextDrip-s.distance)/length;
  spawnShot(s.x+(nx-s.x)*t,s.y+(ny-s.y)*t,s.vx*.035,Math.min(0,s.vy*.15),false,true,.7,false,1,s.z,s.stayInLane);
  s.nextDrip+=INK_DRIP_SPACING;
 }
 s.distance=end;
}
export function damage(amount=25,palette:InkPalette=HOSTILE_INK){
 if(protectedBySpawn()){spawnShield.flash(p.x,p.y+.55);return false;}
 if(p.rollArmor>0||p.surgeArmor>0){burst(p.x,p.y+.35);return false;}
 if(game.invuln>0)return false;
 p.health=Math.max(0,p.health-amount);
 damageVeil.hit(palette);
 game.invuln=.85;
 burst(p.x,p.y+.5,false,palette);
 if(p.health<=0)p.dead=true;
 return true;
}
function destroyBossGun(e:Enemy,slot:number){
 const stats=enemyStats.boss,offset=enemyMuzzle('boss',stats.width,stats.height,e.direction,slot);
 const x=e.x+offset.x*.82,y=e.mesh.position.y+offset.y;
 enemyFlash(x,y,2.2);burst(x,y,true);
 for(let i=0;i<14;i++){
  const size=.12+rand(i+slot*20)*.21,material=basic(i%3===0?0x302833:i%3===1?0xffb545:0xe56b2e);
  const chunk=mesh(new T.PlaneGeometry(size,size*.58),material,x,y,2.5);
  chunk.rotation.z=rand(i+2)*6.28;scene.add(chunk);
  game.particles.push({mesh:chunk,vx:(rand(i+8)-.5)*9+e.direction*2,vy:2+rand(i+13)*5,life:.4+rand(i+22)*.45});
 }
 toast(slot===0?'UPPER CANNON DESTROYED':'LOWER CANNON DESTROYED');
}
function hurtEnemy(e:Enemy,amount:number){
 // The opening encounter starts when the player leaves the bubble, even if
 // a longer-range weapon can reach the far end of the runway.
 if(e.hp<=0||((e.kind==='smallfry'||e.kind==='goldie')&&!game.leftSpawn))return;
 const maxHp=enemyStats[e.kind].hp,oldHp=e.hp;
 e.hp=Math.max(0,e.hp-amount);e.bar.scale.x=e.hp/maxHp;e.hitTime=.16;
 if(e.kind==='boss'){
  const before=bossCannons(oldHp,maxHp),after=bossCannons(e.hp,maxHp);
  for(let guns=before;guns>after;guns--)destroyBossGun(e,2-guns);
  if(before!==after)e.timer=Math.max(e.timer,.65);
 }
 if(e.hp===0){
  e.warning.visible=false;e.deathTime=.55;e.bar.visible=false;
  burst(e.x,e.y+enemyStats[e.kind].height*.5);
  if(e.kind==='boss'){enemyFlash(e.x,e.y+1.5,4);burst(e.x-1,e.y+1.5);burst(e.x+1,e.y+1.5);}
  const clearedExit=e===game.enemies[exitGoal()?.guard??-1]&&exitReady();
  toast(clearedExit?'GUARDIAN DOWN — LAUNCH PAD READY':enemyStats[e.kind].name.toUpperCase()+' DISABLED');
 }
}
export function aimedBomb(){
 const direction=playerShotDirection(playerMuzzle(combatPose(p.facing,aim.x,aim.y,true).facing));
 return launchBomb(p.x,p.y+(p.fluid?.6:1),direction.x,direction.y,physicsConsole.settings,p.vx);
}
export function directBombHit(b:Bomb){
 return game.enemies.some(e=>e.hp>0&&(e.kind==='maws'?mawsCanCatchBomb(e,b.x,b.y):
  Math.abs(b.x-e.x)<enemyStats[e.kind].width*.42&&b.y>=e.y-.1&&b.y<e.y+enemyStats[e.kind].height));
}
export function throwBomb(){
 const previewed=bombPreview.takeLaunch();
 game.bombAimDirection=null;
 if(p.ink<BOMB_COST){toast('NOT ENOUGH INK');return;}
 const b=previewed??aimedBomb();p.ink-=BOMB_COST;game.bombThrown=true;
 const model=new SplatBombModel(friendlyPalette,modelLook);
 const mesh=model.group;
 model.update(b.x,b.y,b.roll,b.landed,b.fuse,b.onSurface);
 mesh.position.z=drawDepth();
 scene.add(mesh);
 bombs.push({...b,z:playDepth(),mesh,model});
}
function explode(x:number,y:number,hostile=false,z=playDepth()){
 const radius=hostile?2.2:BLAST_RADIUS,owner=hostile?2:1;
 inkBlast(x,y,radius,owner,z);
 const flash=inkEffect(hostile,'hit',hostile?3.8:6,hostile?3.8:6,friendlyPalette);
 flash.position.set(x,y+.35,z+2.5);scene.add(flash);game.particles.push({mesh:flash,vx:0,vy:1,life:.27});
 for(let i=0;i<9;i++){
  const angle=i*Math.PI/4,drop=inkEffect(hostile,'drop',.38+rand(i)*.45,.26+rand(i+7)*.24,friendlyPalette);
  drop.position.set(x,y+.3,z+2.4);drop.rotation.z=angle;scene.add(drop);
  game.particles.push({mesh:drop,vx:Math.cos(angle)*5,vy:Math.sin(angle)*4+2,life:.32+rand(i)*.16});
 }
 if(hostile){if(Math.hypot(p.x-x,p.y+.4-y)<2.2)damage();return;}
 courseProps.blast(bs,x,y,BLAST_RADIUS,z);
 goals().forEach((goal,i)=>{
  if(!goal.ink)return;
  const mark=room.puzzles[i].mark;
  if(mark&&room.view%2&&Math.abs(mark.z-z)>BLAST_RADIUS)return;
  const b=room.surfaces[goal.ink.block].block;
  if(blastReachesDeckMark(b,mark?.at??goal.ink.at,x,y,BLAST_RADIUS,bs))unlockBombMarker(i);
 });
 for(const e of game.enemies)if(e.hp>0){
  const stats=enemyStats[e.kind],
   distance=Math.hypot(Math.max(0,Math.abs(x-e.x)-stats.width*.32),Math.max(0,Math.abs(y-e.y-stats.height*.5)-stats.height*.36));
  if(e.kind==='maws')continue;
  if(e.kind==='scrapper'&&shieldFaces(e,x))continue;
  const amount=blastDamage(distance,stats.hp,e.kind==='boss');if(amount)hurtEnemy(e,amount);
 }
}
function removeBomb(b:(typeof bombs)[number]){
 if(b.model)b.model.dispose();
 else scene.remove(b.mesh);
}
export function updateBombs(dt:number){
 for(let i=bombs.length-1;i>=0;i--){
  const b=bombs[i],expired=advanceBomb(b,shotBlocks(b.z),dt);
  if(b.model)b.model.update(b.x,b.y,b.roll,b.landed,b.fuse,b.onSurface);
  else{
   b.mesh.position.set(b.x,b.y+(b.onSurface?bombSupport(b.roll).height:BOMB_REST_HEIGHT),2.3);
   b.mesh.rotation.z=b.roll;
  }
  b.mesh.position.z=cameraView!=='side'?b.z:drawDepth();
  const trap=game.enemies.find(e=>e.kind==='maws'&&e.hp>0&&mawsCanCatchBomb(e,b.x,b.y));
  if(trap)hurtEnemy(trap,trap.hp);
  const direct=!!trap||directBombHit(b);
  if(expired||direct){explode(b.x,b.y,false,b.z);removeBomb(b);bombs.splice(i,1);}
 }
}
/** Move every shot, and settle what it hits. */
export function updateShots(dt:number){
 for(let i=shots.length-1;i>=0;i--){
 const s=shots[i];
 const next=s.enemy?{x:s.x+s.vx*dt,y:s.y+s.vy*dt}:advanceInk(s,dt,s.droplet);
 const nx=next.x,ny=next.y;
 s.life-=dt;
 if(s.enemy)s.vy-=dt*(s.gravity??.7);
 let kill=s.life<=0;
 const hit=s.enemy?room.inkHit(inkRayTargets(s.z),s.x,s.y,nx,ny,s.z,false,!!physicsConsole.settings.blockCoveredInk,s.stayInLane)
  :playerInkHit(s.x,s.y,nx,ny,s.z,s.stayInLane);
 const shield=s.enemy&&!s.deflected?spawnShield.intercept(s.x,s.y,nx,ny):null;
 if(!kill&&shield&&(!hit||shield.t<=hit.t)){
  spawnShield.flash(shield.x,shield.y);
  const speed=s.vx*shield.normal.x+s.vy*shield.normal.y;
  s.vx=(s.vx-2*speed*shield.normal.x)*.53;
  s.vy=(s.vy-2*speed*shield.normal.y)*.53;
  s.x=shield.x;s.y=shield.y;s.deflected=true;s.blast=false;s.life=.19;
  continue;
 }
 if(hit){
  if(s.blast)explode(hit.x,hit.y,true,s.z);
  else if(!s.deflected)paintImpact(hit,s.enemy,s.droplet,s.damage,s.z);
  kill=true;
 }
 if(!kill){
  if(s.enemy&&!s.deflected&&enemyBulletHits(p,nx,ny)){
   if(s.blast)explode(nx,ny,true,s.z);else damage();
   kill=true;
  }else if(!s.enemy&&!s.droplet){
   for(const e of game.enemies){
    if(e.hp<=0||Math.abs(nx-e.x)>=enemyStats[e.kind].width*.45||ny<e.y||ny>=e.y+enemyStats[e.kind].height)continue;
 if(e.kind==='maws'&&e.rise<.35)continue;
 if(e.kind==='scrapper'&&shieldFaces(e,s.x)){
  enemyFlash(nx,ny,.45);
  if(!e.stun&&(e.shieldHits+=s.damage)>=5){
   e.stun=SCRAPPER_STUN;e.shieldHits=0;
   toast('SCRAPPER STUNNED — HIT THE BACK');
  }
 }else{
  hurtEnemy(e,e.kind==='maws'?s.damage*.35:s.damage);
  burst(nx,ny);
 }
 kill=true;break;}}}
 if(kill){if(s.mesh){scene.remove(s.mesh);s.mesh.geometry.dispose();(s.mesh.material as T.Material).dispose();}shots.splice(i,1);}
 else{
  if(!s.enemy&&!s.droplet)shedInk(s,nx,ny);
  s.x=nx;
  s.y=ny;
  if(s.mesh){s.mesh.position.set(nx,ny,s.z);s.mesh.rotation.z=Math.atan2(s.vy,s.vx);}
 }}
}
