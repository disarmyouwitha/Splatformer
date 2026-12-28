// The poses Render Lab plays: what the chosen animation asks of the Inkling, and of an enemy.
import {HOSTILE_SPEED_MULTIPLIER} from './physics';
import {DEFAULT_PHYSICS} from './physics-tuning';
import {motionFrame,inklingLabFrame} from './inkling-motion';
import {enemyStats} from './combat-art';
import {hasEnemyModel} from './enemy-model';
import {isSalmon,salmonStats} from './salmon-enemy';
import type {CuttleFrame} from './cuttle-live';
import type {EnemyKind} from './maps';

/** The movement an animation stands for, and the frame to show for it. */
export function inklingPose(motion:string,time:number,dt:number,fireInterval:number,aim:number){
 const run=motion==='run'||motion==='bombRun';
 const bombThrow=motion==='bomb'||motion==='bombRun';
 const backpedal=motion==='backpedal',legacyFire=motion==='shootLegacy';
 const firing=motion==='shoot'||legacyFire||backpedal;
 const movingJump=motion==='runningJump',jump=motion==='jump'||movingJump;
 const fall=motion==='fall',drop=motion==='drop';

 const jumpTime=time%1.05,jumpDuration=.71;
 const jumpPhase=Math.min(1,jumpTime/jumpDuration);
 const jumpVelocity=7.85*(1-2*jumpPhase);
 const dropTime=time%1.35,contactTime=.49,hasLanded=dropTime>=contactTime;
 const dropHeight=hasLanded?0:.92*(1-(dropTime/contactTime)**2);
 const lift=drop?dropHeight:jump?4*1.4*jumpPhase*(1-jumpPhase):0;

 let vx=0,vy=0;
 if(backpedal)vx=-6.4;
 else if(run||movingJump)vx=6.4;
 else if(motion==='damageWalk')vx=DEFAULT_PHYSICS.runSpeed*HOSTILE_SPEED_MULTIPLIER;
 if(drop)vy=hasLanded?0:-2-dropTime*15;
 else if(fall)vy=-9;
 else if(jump&&jumpPhase<1)vy=jumpVelocity;

 const input={
  dt,legacyFire,shooting:firing,recoil:firing?Math.max(0,1-(time%fireInterval)/.077):0,
  vx,vy,hostileFooting:motion.startsWith('damage'),stride:movingJump,
  grounded:drop?hasLanded:!fall&&(!jump||jumpPhase>=1),
  landingDistance:drop||jump?lift:undefined,
  facing:1,aimX:Math.cos(aim),aimY:Math.sin(aim),aiming:true
 };

 /** `t` is the time to show, which the pose cadence may hold back. */
 function frame(t:number):CuttleFrame{
  if(bombThrow){
   const throwTime=t%1.4;
   if(throwTime>=.77)return inklingLabFrame(run?'run':'idle',t,0);
   return {row:'bomb',index:throwTime<.53?Math.min(2,throwTime*13):3+2*(throwTime-.53)/.24};
  }
  if(drop||jump){
   const landed=drop?hasLanded:jumpPhase>=1;
   const sinceContact=drop?dropTime-contactTime:jumpTime-jumpDuration;
   if(landed)return sinceContact<.24?motionFrame('land',Math.floor(sinceContact*13)):inklingLabFrame('idle',t,0);
   if(drop||jumpVelocity<-.8)return inklingLabFrame('fall',t,0);
   return motionFrame('jump',Math.floor(jumpPhase*11.1));
  }
  return inklingLabFrame(backpedal?'runshoot':firing?'shoot':motion,t,0);
 }
 return {input,lift,frame};
}

/** The animations an enemy has, as [name, value]. */
export function enemyMotions(kind:EnemyKind):[string,string][]{
 if(kind==='rival')return [['Idle','idle'],['Walk','patrol'],['Run','chase'],['Shoot','attack'],['Run and shoot','runshoot'],
  ['Hit reaction','hit'],['Splat','splat']];
 const bumps=kind==='smallfry'||kind==='goldie'||kind==='scrapper';
 const attack=bumps?'Bump':kind==='maws'?'Bite':hasEnemyModel(kind)?'Fire':'Pan swing';
 return [['Idle','idle'],['Patrol','patrol'],['Chase','chase'],[attack,'attack'],['Hit reaction','hit'],['Splat','splat']];
}

/** Matches the game's timing, and leaves a short reset between one-shot poses. */
export function enemyPose(kind:EnemyKind,motion:string,t:number,cameraYaw:number){
 const cycle=t%1.4,attack=motion==='attack',patrol=motion==='patrol',runshoot=motion==='runshoot';
 const running=motion==='chase'||runshoot,rival=kind==='rival';
 const splatting=motion==='splat'&&cycle<.55;
 const windup=isSalmon(kind)?salmonStats[kind].windup:.24;
 let attackTime=0;
 if(rival&&(attack||runshoot))attackTime=.24-t%.24;
 else if(attack)attackTime=Math.max(0,windup-cycle);
 return {
  rise:kind==='maws'&&attack?Math.sin(Math.PI*cycle/1.4):0,
  speed:patrol?1.65:running?5:0,moving:patrol||running,
  time:patrol&&!rival?t*.65:t,cameraYaw,
  aim:kind==='sentry'?.28*Math.sin(t*2):0,direction:1,
  attackTime,attackSlot:0,
  hitTime:motion==='hit'?Math.max(0,.26-cycle):0,
  hp:splatting?0:enemyStats[kind].hp,deathTime:splatting?.55-cycle:0
 };
}
