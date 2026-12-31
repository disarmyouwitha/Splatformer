/** Shots, bombs, and the damage and paint they leave. */
import {blastDamage,launchBomb,blastReachesDeckMark,BOMB_COST,BLAST_RADIUS,type Bomb} from '../bomb.ts';
import {moveBomb} from '../bomb-depth.ts';
import {cuttleWeapons,type CuttleWeapon} from '../cuttle-weapons.ts';
import {enemyBulletHits} from '../enemy.ts';
import {bossCannons,enemyMuzzle} from '../enemy-motion.ts';
import {enemyStats} from '../enemy-stats.ts';
import {mawsCanCatchBomb,SCRAPPER_STUN,shielded as shieldFaces} from '../enemy-tactics.ts';
import {advanceInk,INK_LIFETIME,INK_DRIP_SPACING,INK_DRIP_RADIUS} from '../ink-flight.ts';
import {HOSTILE_INK,playerInk,type InkPalette} from '../ink-palette.ts';
import {combatPose} from '../input.ts';
import {quarterTurn} from '../quarter-turn.ts';
import {facePoint,faceVisibleFrom,hitBlock} from '../physics.ts';
import {placed} from '../placed.ts';
import {aim,playerMuzzle,playerShotDirection} from './aim.ts';
import {bs,blastTargets,bombSolids,clearSight,inkRayTargets,physicalSight} from './contacts.ts';
import {exitGoal,exitReady,goals,props,protectedBySpawn,room,shield,unlockBombMarker} from './level.ts';
import {announce,burst,flash,game,p,toast,tuning,type Enemy,type Shot} from './state.ts';

export function clearProjectiles(){game.shots=[];game.bombs=[];}
/** Where a spot in the view something was thrown in shows now. */
const shownAt=(view:number,x:number,z:number)=>quarterTurn(x,z,room.view-view);
/** How fast something thrown in another view goes across the screen. After a quarter turn it only goes nearer or farther. */
export const shownSpeed=({vx,view}:{vx:number;view:number})=>[1,0,-1,0][(room.view-view+4)%4]*vx;
/** Ink from a blast, on every face it can see. */
export function inkBlast(x:number,y:number,radius:number,owner:number,z:number){
 const physical=owner!==1&&physicalSight();
 const solids=physical?[...room.solidsAt(z),...props.inLane(z)]:blastTargets(x,y,z);
 for(const block of solids)for(const face of ['top','bottom','left','right'] as const){
  const horizontal=face==='top'||face==='bottom';
  const at=horizontal?Math.max(0,Math.min(block.w,x-block.x)):Math.max(0,Math.min(block.h,y-block.y));
  const point=facePoint(block,face,at);
  const distance=Math.hypot(x-point.x,y-point.y);
  if(physical&&!clearSight({x,y,z},{...point,z}))continue;
  if(distance>=radius||!faceVisibleFrom(block,face,at,x,y,solids))continue;
  if(room.offDepth(block,z)&&(room.hiddenAt(x,y,z)||
   room.hiddenAt(point.x-point.nx*.015,point.y-point.ny*.015,z,block)))continue;
  const span=Math.sqrt(radius**2-distance**2)*.83;
  if(!room.splat(block,face,at,z,span,span*.78,owner))continue;
  const rim=room.visibleRim(block,point.x-point.nx*.035,point.y-point.ny*.035);
  if(rim!==undefined)announce({type:'splash',block,face,at,owner,z:rim+.09});
 }
}
export function spawnShot(x:number,y:number,vx:number,vy:number,enemy:boolean,droplet=false,gravity=.7,blast=false,damage=1,z=p.z,
 stayInLane=room.hiddenAt(x,y,z)){
 game.shots.push(placed(room,{x,y,z,vx,vy,stayInLane,age:0,life:enemy?3:INK_LIFETIME,damage,enemy,droplet,gravity,blast,distance:0,nextDrip:.3,view:room.view}));
}
function paintImpact(hit:NonNullable<ReturnType<typeof hitBlock>>,enemy:boolean,droplet:boolean,damage=1,z=p.z,view=room.view){
 const shown=shownAt(view,hit.x,z);
 if(props.isCrate(hit.b)){
  if(!enemy&&!droplet){
   props.damage(bs,hit.b,damage,{x:shown.x,y:hit.y});
   burst(shown.x,hit.y);
  }
  return;
 }
 const radius=droplet?INK_DRIP_RADIUS:enemy?.65:1.05;
 const mark=room.asSeenFrom(view,()=>room.splat(hit.b,hit.face,hit.at,z,radius,radius*.86,enemy?2:1));
 // Drips are drawn on the side that shows, so ink that lands on another side goes without.
 if(!droplet&&view!==room.view)burst(shown.x,hit.y,enemy,playerInk,mark?room.inView(mark).z:shown.z);
 else if(!droplet){
  burst(hit.x,hit.y,enemy,playerInk,mark?room.inView(mark).z:room.faceDepth(hit.b,z));
  const point=facePoint(hit.b,hit.face,hit.at);
  const rim=room.visibleRim(hit.b,point.x-point.nx*.035,point.y-point.ny*.035);
  if(mark&&rim!==undefined)announce({type:'splash',block:hit.b,face:hit.face,at:hit.at,owner:enemy?2:1,z:rim+.09});
 }
}
/** `stick` is whether she aims with one, and not with the mouse. */
export function firePlayer(weapon:(typeof cuttleWeapons)[CuttleWeapon],stick:boolean){
 const facing=combatPose(p.facing,aim.x,aim.y,true).facing;
 const z=p.z;
 const {origin,hit,stayInLane}=playerInkLaunch(playerMuzzle(facing,true),z);
 if(hit)paintImpact(hit,false,false,weapon.damage,z);
 else{
  const direction=playerShotDirection(origin,stick);
  spawnShot(origin.x,origin.y,direction.x*weapon.speed,direction.y*weapon.speed,false,false,.7,false,weapon.damage,z,stayInLane);
 }
}
export function playerInkLaunch(muzzle:{x:number;y:number},z=p.z){
 return room.inkLaunch(inkRayTargets(z),{x:p.x,y:p.y+.73},muzzle,z);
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
 if(protectedBySpawn()){announce({type:'shield',x:p.x,y:p.y+.55});return false;}
 if(p.rollArmor>0||p.surgeArmor>0){burst(p.x,p.y+.35);return false;}
 if(game.invuln>0)return false;
 p.health=Math.max(0,p.health-amount);
 announce({type:'hurt',palette,hit:true});
 game.invuln=.85;
 burst(p.x,p.y+.5,false,palette);
 if(p.health<=0)p.dead=true;
 return true;
}
function destroyBossGun(e:Enemy,slot:number){
 const stats=enemyStats.boss,offset=enemyMuzzle('boss',stats.width,stats.height,e.direction,slot);
 const x=e.x+offset.x*.82,y=e.y+offset.y;
 flash(x,y,2.2);burst(x,y,true);
 announce({type:'cannon',x,y,direction:e.direction,slot});
 toast(slot===0?'UPPER CANNON DESTROYED':'LOWER CANNON DESTROYED');
}
function hurtEnemy(e:Enemy,amount:number){
 // The opening encounter starts when the player leaves the bubble, even if
 // a longer-range weapon can reach the far end of the runway.
 if(e.hp<=0||((e.kind==='smallfry'||e.kind==='goldie')&&!game.leftSpawn))return;
 const maxHp=enemyStats[e.kind].hp,oldHp=e.hp;
 e.hp=Math.max(0,e.hp-amount);e.hitTime=.16;
 if(e.kind==='boss'){
  const before=bossCannons(oldHp,maxHp),after=bossCannons(e.hp,maxHp);
  for(let guns=before;guns>after;guns--)destroyBossGun(e,2-guns);
  if(before!==after)e.timer=Math.max(e.timer,.65);
 }
 if(e.hp===0){
  e.warning=undefined;e.deathTime=.55;
  burst(e.x,e.y+enemyStats[e.kind].height*.5);
  if(e.kind==='boss'){flash(e.x,e.y+1.5,4);burst(e.x-1,e.y+1.5);burst(e.x+1,e.y+1.5);}
  const clearedExit=e===game.enemies[exitGoal()?.guard??-1]&&exitReady();
  toast(clearedExit?'GUARDIAN DOWN — LAUNCH PAD READY':enemyStats[e.kind].name.toUpperCase()+' DISABLED');
 }
}
/** The throw she would make now. */
export function aimedBomb(stick:boolean){
 const direction=playerShotDirection(playerMuzzle(combatPose(p.facing,aim.x,aim.y,true).facing),stick);
 return launchBomb(p.x,p.y+(p.fluid?.6:1),direction.x,direction.y,tuning,p.vx,p.z);
}
export function directBombHit(b:Bomb){
 return game.enemies.some(e=>e.hp>0&&(e.kind==='maws'?mawsCanCatchBomb(e,b.x,b.y):
  Math.abs(b.x-e.x)<enemyStats[e.kind].width*.42&&b.y>=e.y-.1&&b.y<e.y+enemyStats[e.kind].height));
}
export function throwBomb(stick:boolean){
 const planned=game.bombPlan;
 game.bombPlan=null;
 game.bombAimDirection=null;
 if(p.ink<BOMB_COST){toast('NOT ENOUGH INK');return;}
 p.ink-=BOMB_COST;announce({type:'throw'});
 game.bombs.push(placed(room,{...planned??aimedBomb(stick),view:room.view}));
}
function explode(x:number,y:number,hostile=false,z=p.z){
 const radius=hostile?2.2:BLAST_RADIUS,owner=hostile?2:1;
 inkBlast(x,y,radius,owner,z);
 announce({type:'blast',x,y,z,hostile});
 if(hostile){
  if(Math.hypot(p.x-x,p.y+.4-y)<2.2&&clearSight({x,y,z},{x:p.x,y:p.y+.4,z:p.z}))damage();
  return;
 }
 const near=blastTargets(x,y,z);
 props.blast(bs,x,y,BLAST_RADIUS,near);
 goals().forEach((goal,i)=>{
  if(!goal.ink)return;
  const mark=room.puzzles[i].mark;
  const b=room.surfaces[goal.ink.block].block,at=mark?.at??goal.ink.at;
  if(room.offDepth(b,z)&&room.hiddenAt(b.x+at,b.y+b.h-.015,z,b))return;
  if(blastReachesDeckMark(b,at,x,y,BLAST_RADIUS,near))unlockBombMarker(i);
 });
 for(const e of game.enemies)if(e.hp>0){
  const stats=enemyStats[e.kind],
   distance=Math.hypot(Math.max(0,Math.abs(x-e.x)-stats.width*.32),Math.max(0,Math.abs(y-e.y-stats.height*.5)-stats.height*.36));
  if(e.kind==='maws')continue;
  if(e.kind==='scrapper'&&shieldFaces(e,x))continue;
  const amount=blastDamage(distance,stats.hp,e.kind==='boss');if(amount)hurtEnemy(e,amount);
 }
}
export function updateBombs(dt:number){
 const {bombs}=game;
 for(let i=bombs.length-1;i>=0;i--){
  const b=bombs[i],expired=room.asSeenFrom(b.view,()=>moveBomb(room,b,bombSolids,!!tuning.fezDepth,dt));
  const trap=game.enemies.find(e=>e.kind==='maws'&&e.hp>0&&mawsCanCatchBomb(e,b.x,b.y));
  if(trap)hurtEnemy(trap,trap.hp);
  const direct=!!trap||directBombHit(b);
  if(expired||direct){explode(b.x,b.y,false,b.z);bombs.splice(i,1);}
 }
}
/** Move every shot, and settle what it hits. */
export function updateShots(dt:number){
 const {shots}=game;
 for(let i=shots.length-1;i>=0;i--){
 const s=shots[i];
 // It flies and hits blocks by the view it was fired in. What it does to her, monsters and the spawn shield goes by the
 // view that shows.
 const {next,z,hit}=room.asSeenFrom(s.view,()=>{
  const next=s.enemy?{x:s.x+s.vx*dt,y:s.y+s.vy*dt}:advanceInk(s,dt,s.droplet),{z}=s;
  const hit=s.enemy&&physicalSight()
   ?hitBlock([...room.solidsAt(z),...props.inLane(z)],s.x,s.y,next.x,next.y)
   :room.inkHit(inkRayTargets(z),s.x,s.y,next.x,next.y,z,s.stayInLane);
  return {next,z,hit};
 });
 const nx=shownAt(s.view,next.x,z).x,ny=next.y;
 s.life-=dt;
 if(s.enemy)s.vy-=dt*(s.gravity??.7);
 let kill=s.life<=0;
 const bounce=s.enemy&&!s.deflected&&shield.covers(s.z)?shield.intercept(s.x,s.y,nx,ny):null;
 if(!kill&&bounce&&(!hit||bounce.t<=hit.t)){
  announce({type:'shield',x:bounce.x,y:bounce.y});
  s.vx=shownSpeed(s);s.view=room.view;
  const speed=s.vx*bounce.normal.x+s.vy*bounce.normal.y;
  s.vx=(s.vx-2*speed*bounce.normal.x)*.53;
  s.vy=(s.vy-2*speed*bounce.normal.y)*.53;
  s.x=bounce.x;s.y=bounce.y;s.deflected=true;s.blast=false;s.life=.19;
  continue;
 }
 if(hit){
  const at=shownAt(s.view,hit.x,z);
  if(s.blast)explode(at.x,hit.y,true,at.z);
  else if(!s.deflected)paintImpact(hit,s.enemy,s.droplet,s.damage,z,s.view);
  kill=true;
 }
 if(!kill){
  if(s.enemy&&!s.deflected&&enemyBulletHits(p,nx,ny)&&
   clearSight({x:nx,y:ny,z:s.z},{x:p.x,y:p.y+.5,z:p.z})){
   if(s.blast)explode(nx,ny,true,s.z);else damage();
   kill=true;
  }else if(!s.enemy&&!s.droplet){
   for(const e of game.enemies){
    if(e.hp<=0||Math.abs(nx-e.x)>=enemyStats[e.kind].width*.45||ny<e.y||ny>=e.y+enemyStats[e.kind].height)continue;
 if(e.kind==='maws'&&e.rise<.35)continue;
 if(e.kind==='scrapper'&&shieldFaces(e,s.x)){
  flash(nx,ny,.45);
  if(!e.stun&&(e.shieldHits+=s.damage)>=5){
   e.stun=SCRAPPER_STUN;e.shieldHits=0;
   toast('SCRAPPER STUNNED — HIT THE BACK');
  }
 }else{
  hurtEnemy(e,e.kind==='maws'?s.damage*.35:s.damage);
  burst(nx,ny);
 }
 kill=true;break;}}}
 if(kill)shots.splice(i,1);
 else{
  room.asSeenFrom(s.view,()=>{
   if(!s.enemy&&!s.droplet)shedInk(s,next.x,ny);
   s.x=next.x;
  });
  s.y=ny;
 }}
}
