/** The exit: the cue that points to it and the super jump. */
import * as T from 'three';
import {launchChargeTime,launchLegTime,landingSettleTime,launchOffset} from '../launch-timing';
import {BONUS,nextCampaignCourse} from '../maps';
import {el,toast} from './page';
import {courses} from './campaign';
import {inputMode,clearInput} from './input';
import {friendlyPalette} from './paint';
import {clearProjectiles} from '../sim/weapons';
import {launchPad,spawnPad} from './arena';
import {openLevel} from './level';
import {camera} from './camera';
import {burst,game,p} from '../sim/state';
import {course,exitGoal,exitReady,goalDepth,onLaunchPad,placePlayer,room} from '../sim/level';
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
function showTurf(){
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
export function startLaunch(){
 showTurf();
 const goal=exitGoal();
 game.launch={x:goal.x,y:goal.y,time:0,arriving:false};
 burst(goal.x,goal.y+.18);
 game.checkpoint=course().puzzles.length;
 clearInput();
 clearProjectiles();
 const next=nextCampaignCourse(courses,game.courseIndex);
 toast(game.courseIndex===BONUS?'BONUS LEVEL CLEARED':next<0||next===BONUS?'CAMPAIGN CLEARED':'COURSE CLEARED — SQUID JUMP!');
}
export function updateLaunch(dt:number){
 if(!game.launch)return;
 game.launch.time+=dt;
 const offset=launchOffset(game.launch.time,game.launch.arriving);
 p.x=game.launch.x+offset.x;
 p.y=game.launch.y+offset.y;
 p.vx=offset.vx;
 p.vy=offset.vy;
 p.fluid=true;
 p.facing=1;
 p.ground=null;
 p.wall=null;
 const seam=game.launch.arriving?1-game.launch.time/.18:(game.launch.time-launchLegTime+.18)/.18;
 el('launch-veil').style.opacity=String(.92*T.MathUtils.smoothstep(seam,0,1));
 if(game.launch.time<launchLegTime)return;
 const next=nextCampaignCourse(courses,game.courseIndex);
 if(!game.launch.arriving&&next>=0){
  game.courseIndex=next;
  game.checkpoint=0;game.deaths=0;game.elapsed=0;game.launchCharge=0;
  openLevel();
  const {x,y}=room.start;
  game.launch={x,y,time:0,arriving:true};
  placePlayer(x-3.4,y+7.6,room.start.z);
  p.fluid=true;
  display.cameraX=p.x+.55;display.cameraY=p.y-.7;
  return;
 }
 if(game.launch.arriving){
  p.fluid=false;
  p.vx=p.vy=0;
  if(game.launch.time<launchLegTime+landingSettleTime)return;
  game.launch=null;
  game.invuln=.6;
  clearInput();
  toast(game.courseIndex===BONUS?'BONUS LEVEL · '+course().name.replace(/^\d+ · /,''):course().name);
  return;
 }
 game.launch=null;
 el('launch-veil').style.opacity='0';
 launchPad?.showTrail(0,0,0,0);
 game.complete=true;
 game.active=false;
 el('overlay').hidden=false;delete el('overlay').dataset.paused;
 el('overlay').querySelector('h1')!.innerHTML=game.courseIndex===BONUS?'BONUS <span>CLEARED</span>':'CAMPAIGN <span>CLEARED</span>';
 el('overlay').querySelector('p')!.textContent=course().name+' · '+game.elapsed.toFixed(1)+' seconds · '+game.deaths+' reconstitutions';
 el('start').textContent='PLAY AGAIN';
}
