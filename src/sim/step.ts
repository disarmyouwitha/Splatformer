/** One step of the game. */
import {gatesOf} from '../maps.ts';
import {cuttleWeapons} from '../cuttle-weapons.ts';
import {submerged} from '../enemy.ts';
import {launchChargeTime} from '../launch-timing.ts';
import type {Moves} from '../runner-step.ts';
import {aimedBomb,firePlayer,throwBomb,updateBombs,updateShots} from './weapons.ts';
import {holdWeapon,updateAim,type Aiming} from './aim.ts';
import {startLaunch,updateLaunch} from './campaign.ts';
import {bs} from './contacts.ts';
import {updateDrains,updateEnemies} from './enemies.ts';
import {bombObjectives,course,exitGoal,exitReady,goalInPlane,goals,onLaunchPad,props} from './level.ts';
import {roomSpot} from '../room-spots.ts';
import {releaseRunner,respawn,respawnTime} from './respawn.ts';
import {moveRunner,type Watch} from './runner.ts';
import {announce,game,p,toast} from './state.ts';

export const STEP=1/120;
/** Everything the player asks for in one step. */
export type Controls=Aiming&{moves:Moves;/** The bomb button came up. */bombReleased:boolean};

function useWeapons({firing,bombHeld,bombReleased,stick}:Controls){
 const weapon=cuttleWeapons[game.weapon];
 if(firing&&!bombReleased&&!p.fluid&&game.cooldown<=0&&p.ink>=weapon.inkCost){
  p.ink-=weapon.inkCost;game.cooldown=weapon.interval;game.muzzleFlash=.07;firePlayer(weapon,!!stick);
 }
 if(bombReleased)throwBomb(!!stick);
 else if(bombHeld)game.bombPlan=aimedBomb(!!stick);
}
function useProps(){
 const event=props.update(bs,p.x,p.y,game.elapsed,p.z);
 if(event==='key'){
  toast(props.doors.size>1?'KEY FOUND — IT OPENS ANY DOOR':props.doors.size?'KEY FOUND — RETURN TO THE DOOR':'KEY FOUND');
 }else if(event==='gate')toast(exitReady()?'DOOR OPEN — EXIT PAD READY':props.doors.size?`DOOR OPEN — ${props.doors.size} STILL LOCKED`:'DOOR OPEN');
}
/** Charges the exit pad, or saves the checkpoint she stands on. */
function reachGoals(fluid:boolean){
 const exit=exitGoal();
 const onExit=exitReady()&&onLaunchPad(exit);
 game.launchCharge=onExit&&fluid?Math.min(launchChargeTime,game.launchCharge+STEP):0;
 if(game.launchCharge>=launchChargeTime-1e-6){startLaunch();return;}
 const goal=goals()[game.checkpoint];
 // The lockbox course places a checkpoint directly on the key crate. One that only lines up with it, at another depth, is not on it.
 const spot=course().puzzles[game.checkpoint],depth=(at:{x:number;y:number;z?:number})=>roomSpot(course(),at).z;
 const needsKey=gatesOf(course()).length&&goal
  &&course().crates?.some((c,i)=>c.key&&!props.taken.has(i)&&Math.abs(c.x-spot.x)<.01&&Math.abs(c.y-spot.y)<.01&&Math.abs(depth(c)-depth(spot))<.01);
 if(goal&&goal!==exit&&!needsKey&&p.ground&&goalInPlane(goal)&&Math.abs(p.x-goal.x)<1.55&&Math.abs(p.y-goal.y)<.15&&
    (goal.guard===undefined||game.enemies[goal.guard]?.hp===0)&&
    (!goal.stealth||submerged(p))&&(!goal.ink||bombObjectives.has(game.checkpoint))){
  game.checkpoint++;
  toast('CHECKPOINT '+game.checkpoint+' SAVED');
 }
}
/** Whether play waits: during a super jump, while the room turns, and until she is back after a death. */
export const waiting=()=>!!game.launch||game.viewTurn>0||p.dead||game.complete;
/** Moves the game on by one step. This is all it takes to play from the first level to the last. */
export function simulate(controls:Controls,watch?:Watch){
 if(game.complete)return;
 if(game.launch)updateLaunch(STEP);
 else if(game.viewTurn>0)game.viewTurn=Math.max(0,game.viewTurn-STEP);
 else if(p.dead){
  game.respawnIn-=STEP;
  if(game.respawnIn<=0){respawn();toast(game.checkpoint?'BACK AT THE LAST CHECKPOINT':'RESPAWNED AT SPAWNER');}
 }else play(controls,watch);
}
/** Moves everything in the level on. */
function play(controls:Controls,watch?:Watch){
 const dt=STEP;
 game.elapsed+=dt;game.invuln=Math.max(0,game.invuln-dt);game.cooldown-=dt;game.muzzleFlash=Math.max(0,game.muzzleFlash-dt);
 const {fluid}=moveRunner(dt,controls.moves,controls,watch);
 updateAim(controls);
 holdWeapon(controls,dt);
 useWeapons(controls);
 updateBombs(dt);
 updateDrains(dt);updateEnemies(dt);
 updateShots(dt);
 if(p.dead){
  game.deaths++;game.respawnIn=respawnTime;
  p.vx=p.vy=0;game.muzzleFlash=0;
  releaseRunner();
  announce({type:'died'});
  return;
 }
 useProps();
 reachGoals(fluid);
}
