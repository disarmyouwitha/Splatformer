/** One step of the game. */
import {cuttleWeapons} from '../cuttle-weapons.ts';
import {submerged} from '../enemy.ts';
import {launchChargeTime} from '../launch-timing.ts';
import type {Moves} from '../runner-step.ts';
import {aimedBomb,firePlayer,throwBomb,updateBombs,updateShots} from './weapons.ts';
import {holdWeapon,updateAim,type Aiming} from './aim.ts';
import {bs} from './contacts.ts';
import {updateDrains,updateEnemies} from './enemies.ts';
import {bombObjectives,course,exitGoal,exitReady,goalInPlane,goals,onLaunchPad,props} from './level.ts';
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
  toast(course().gate?'KEY FOUND — RETURN TO THE DOOR':'KEY FOUND');
 }else if(event==='gate')toast(exitReady()?'DOOR OPEN — EXIT PAD READY':'DOOR OPEN');
}
/** Charges the exit pad, or saves the checkpoint she stands on. */
function reachGoals(fluid:boolean){
 const exit=exitGoal();
 const onExit=exitReady()&&onLaunchPad(exit);
 game.launchCharge=onExit&&fluid?Math.min(launchChargeTime,game.launchCharge+STEP):0;
 if(game.launchCharge>=launchChargeTime-1e-6){announce({type:'launch'});return;}
 const goal=goals()[game.checkpoint];
 // The lockbox course places a checkpoint directly on the key crate. Custom
 // doors elsewhere don't change the order of existing checkpoints.
 const spot=course().puzzles[game.checkpoint];
 const needsKey=course().gate&&goal&&!props.hasKey
  &&course().crates?.some(c=>c.key&&Math.abs(c.x-spot.x)<.01&&Math.abs(c.y-spot.y)<.01);
 if(goal&&goal!==exit&&!needsKey&&p.ground&&goalInPlane(goal)&&Math.abs(p.x-goal.x)<1.55&&Math.abs(p.y-goal.y)<.15&&
    (goal.guard===undefined||game.enemies[goal.guard]?.hp===0)&&
    (!goal.stealth||submerged(p))&&(!goal.ink||bombObjectives.has(game.checkpoint))){
  game.checkpoint++;
  toast('CHECKPOINT '+game.checkpoint+' SAVED');
 }
}
/** Moves everything in the level on by one step. */
export function simulate(controls:Controls,watch?:Watch){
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
  game.deaths++;
  p.vx=p.vy=0;game.muzzleFlash=0;
  announce({type:'died'});
  return;
 }
 useProps();
 reachGoals(fluid);
}
