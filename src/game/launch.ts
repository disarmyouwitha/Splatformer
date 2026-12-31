/** The exit: the cue that points to it and the super jump. */
import * as T from 'three';
import {launchChargeTime,launchLegTime} from '../launch-timing';
import {BONUS,nextCampaignCourse} from '../maps';
import {el} from './page';
import {courses} from './campaign';
import {inputMode} from './input';
import {friendlyPalette} from './paint';
import {launchPad,spawnPad} from './arena';
import {camera} from './camera';
import {game,p} from '../sim/state';
import {course,exitGoal,exitReady,goalDepth,onLaunchPad,room} from '../sim/level';
import {display} from './display';

const screenCue=new T.Vector3();

const jumpPadCue=el('jump-pad-cue');
const jumpPadTitle=el('jump-pad-title');
const jumpPadInstruction=el('jump-pad-instruction');

export function jumpPadControl(){
 return inputMode==='touch'?'down on the left stick':inputMode==='gamepad'?'ZL':'Left Shift';
}
export function updateJumpPadCue(){
 const goal=exitGoal();
 if(!goal){jumpPadCue.hidden=true;return;}
 screenCue.set(goal.x,goal.y+1.65,goalDepth(goal)).project(camera);
 const x=.5+screenCue.x*.5,y=.5-screenCue.y*.5;
 const offscreen=x<=.025||x>=.975||y<=.12||y>=.88;
 const show=game.active&&!game.launch&&!p.dead&&exitReady();
 jumpPadCue.hidden=!show;
 if(!show)return;
 const charging=game.launchCharge>0;
 const onPad=onLaunchPad(goal);
 jumpPadCue.dataset.offscreen=String(offscreen);
 jumpPadCue.dataset.charging=String(charging);
 jumpPadCue.style.left=`clamp(var(--cue-inset), ${x*100}%, calc(100% - var(--cue-inset)))`;
 jumpPadCue.style.top=`clamp(18%, ${y*100}%, 81%)`;
 jumpPadCue.style.setProperty('--pad-charge',String(game.launchCharge/launchChargeTime));
 jumpPadCue.style.setProperty('--pad-direction',`${Math.atan2(y-.5,x-.5)}rad`);
 const next=nextCampaignCourse(courses,game.courseIndex),
  title=next<0?'SUPER JUMP TO FINISH':next===BONUS?'SUPER JUMP TO THE BONUS LEVEL':'SUPER JUMP TO NEXT LEVEL';
 const control=jumpPadControl();
 const instruction=charging
  ?`Keep holding ${control} · ${(Math.ceil((launchChargeTime-game.launchCharge)*10)/10).toFixed(1)}s`
  :onPad?`Hold ${control} to launch`
   :offscreen?'Follow the arrow to the jump pad':`Stand on the pad and hold ${control}`;
 if(jumpPadTitle.textContent!==title)jumpPadTitle.textContent=title;
 if(jumpPadInstruction.textContent!==instruction)jumpPadInstruction.textContent=instruction;
}
/** The glow of both pads, and the trail of a super jump between them. */
export function updatePads(now:number,inFlight:boolean){
 launchPad?.update(exitReady(),now,friendlyPalette,game.launchCharge/launchChargeTime);
 spawnPad?.update(true,now,friendlyPalette);
 const heading=Math.atan2(p.vy,p.vx);
 launchPad?.showTrail(p.x,p.y,heading,inFlight&&!game.launch?.arriving?Math.min(1,game.launch!.time*9):0);
 spawnPad?.showTrail(p.x,p.y,heading,inFlight&&game.launch?.arriving?1:0);
 if(launchPad)launchPad.trail.position.z=0;
 if(spawnPad)spawnPad.trail.position.z=0;
}
/** How much of the level she painted. */
export function showTurf(){
 const {total,player,top,paintedTop,projected,paintedProjected}=room.surfaceInk.coverage();
 const percent=(covered:number,available:number)=>available?(100*covered/available).toFixed(1)+'%':'—';
 const banner=el('turf-result');
 banner.style.setProperty('--turf-color',friendlyPalette.top);
 banner.querySelector('strong')!.textContent=percent(paintedProjected,projected);
 banner.querySelector('output')!.textContent=percent(paintedTop,top);
 banner.querySelector('span')!.textContent=player.toFixed(1)+' m² · '+percent(player,total);
 banner.style.setProperty('--turf-width',percent(paintedProjected,projected));
 banner.hidden=false;
 banner.onanimationend=()=>{banner.hidden=true;};
}
/** The flash that hides one level changing into the next. */
export function drawLaunchVeil(){
 const {launch}=game,seam=!launch?0:launch.arriving?1-launch.time/.18:(launch.time-launchLegTime+.18)/.18;
 el('launch-veil').style.opacity=String(.92*T.MathUtils.smoothstep(seam,0,1));
}
/** The camera meets her as she comes down into the next level. */
export function showArrival(){display.cameraX=p.x+.55;display.cameraY=p.y-.7;}
export function showFinish(){
 launchPad?.showTrail(0,0,0,0);
 el('overlay').hidden=false;delete el('overlay').dataset.paused;
 el('overlay').querySelector('h1')!.innerHTML=game.courseIndex===BONUS?'BONUS <span>CLEARED</span>':'CAMPAIGN <span>CLEARED</span>';
 el('overlay').querySelector('p')!.textContent=course().name+' · '+game.elapsed.toFixed(1)+' seconds · '+game.deaths+' reconstitutions';
 el('start').textContent='PLAY AGAIN';
}
