/** The runner's own turn in each step of the game: moving, inking walls, and what the ink underfoot does. */
import {damageInHostileInk,healInFriendlyInk} from '../enemy.ts';
import {HOSTILE_INK,SALMON_INK,SALMON_INK_OWNER} from '../ink-palette.ts';
import {advanceWallCoat,CELL,hostileInkOwner,isSquidRolling} from '../physics.ts';
import {advanceRunner,type Moves,type StepOptions} from '../runner-step.ts';
import type {Aiming} from './aim.ts';
import {setContacts} from './contacts.ts';
import {props,protectedBySpawn,room} from './level.ts';
import {announce,burst,game,p,toast,tuning} from './state.ts';

/** At the edge of the ink on a wall, swimming on up splashes a little more of it. */
function inkWallAhead(input:Moves){
 if(input.down||!p.wall)return;
 const climbUp=p.wall.b.topOnly?input.up:input.climbUp;
 if(!climbUp)return;
 const wallNeighbors=room.surfaces.filter(s=>!s.ghost&&!s.glass).map(s=>s.block);
 const newWallInk=advanceWallCoat(p,wallNeighbors);
 if(newWallInk){
  if(p.coatWall){
   const at=Math.floor((p.y+.47-newWallInk.y)/CELL)*CELL+CELL/2;
   room.splat(newWallInk,p.coatWall.face,at,p.z,.24,.26,1,true);
  }
  burst(p.x,p.y+.32);
 }
}
/** Hostile ink hurts, friendly ink heals, and neither counts inside the spawn shield. */
function feelInk(dt:number){
 const shielded=protectedBySpawn();
 p.spawnInk=shielded;
 if(!shielded)game.leftSpawn=true;
 const hostileOwner=shielded?0:hostileInkOwner(p);
 const surfaceInk=hostileOwner===SALMON_INK_OWNER?SALMON_INK:HOSTILE_INK;
 const inkDamaged=!shielded&&damageInHostileInk(p,dt);
 if(hostileOwner&&p.health<100&&(inkDamaged||hostileOwner!==game.lastHostileOwner)){
  const entered=inkDamaged&&hostileOwner!==game.lastHostileOwner;
  announce({type:'hurt',palette:surfaceInk,hit:entered});
  if(entered)burst(p.x,p.y+.1,false,surfaceInk);
 }
 game.lastHostileOwner=hostileOwner;
 if(!hostileOwner)healInFriendlyInk(p,dt);
}
type Before={rolling:boolean;rollDirection:number|null;facing:number};
/** A roll or a turn on the ground points the aim ahead again. */
function aimAhead(before:Before,{stick}:Aiming){
 const rolling=isSquidRolling(p);
 if(!before.rolling&&rolling){
  game.centerAimDirection=p.rollDirection;game.waitForStickNeutral=stick?.aiming??false;
  if(p.rollDirection!==before.rollDirection){burst(p.x,p.y+.12);toast(p.surgeFlight>0?'SQUID SURGE!':'SQUID ROLL!');}
 }else if(before.rolling&&!rolling){
  game.centerAimDirection=game.pointerAiming&&!stick?null:p.facing;game.waitForStickNeutral=stick?.aiming??false;
 }else if(!rolling&&before.facing!==p.facing&&!stick?.aiming&&(stick||!game.pointerAiming)){
  // A turn restores the forward aim when the right stick is neutral.
  // An intentional right-stick deflection continues to control the weapon.
  game.centerAimDirection=p.facing;
  game.waitForStickNeutral=false;
 }
}
/** Hears about each step before and after it, for the depth debug view. */
export type Watch={before(moves:Moves):void;after():void;explain:StepOptions['explain']};
export function moveRunner(dt:number,asked:Moves,aiming:Aiming,watch?:Watch){
 const {charge}=p,hadSurgeArmor=p.surgeArmor>0;
 const before:Before={rolling:isSquidRolling(p),rollDirection:p.rollDirection,facing:p.facing};
 watch?.before(asked);
 const input=advanceRunner(room,p,asked,{dt,explain:watch?.explain,tuning,props,ready:contacts=>{
  setContacts(contacts);
  p.spawnInk=protectedBySpawn();
 }});
 watch?.after();
 if(charge<1&&p.charge===1)announce({type:'surge ready'});
 inkWallAhead(input);
 feelInk(dt);
 aimAhead(before,aiming);
 if(!hadSurgeArmor&&p.surgeArmor>0){burst(p.x,p.y+.35);toast('SURGE ARMOR!');}
 if(input.jumpReleased&&charge>0&&p.vy>9){burst(p.x,p.y+.3);announce({type:'surge'});toast('SQUID SURGE!');}
 return input;
}
