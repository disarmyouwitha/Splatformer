/** Moving the view: WASD or right stick turn, arrows or left stick pan, D-pad and triggers zoom. */
import {spotOf,cellIndex,toCourse} from '../corner-blocks.ts';
import {type PadInput,decodePad,preferredGamepad} from '../gamepad.ts';
import {ed,depthOf,unit,$} from './state.ts';
import {target,look,heading,tiltTo,zoomBy} from './view.ts';
import {refresh} from './draft.ts';

export function setFlat(v:number){
 ed.flat=true;ed.view=v;
 // Start on the depth that holds the most blocks above the floor.
 const count=new Map<number,number>();
 for(const spot of Object.keys(ed.drawing.cells).map(spotOf))if(spot[1]>=0){
  const depth=depthOf(spot);
  count.set(depth,(count.get(depth)??0)+1);
 }
 ed.slice=[...count].sort((a,b)=>b[1]-a[1])[0]?.[0]??cellIndex(0,unit());
 refresh();
}
/** Turn a flat view by quarters. */
export const turnFlat=(quarters:number)=>setFlat((ed.view+quarters+4)%4);

export const MOVES=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
export const held=new Set<string>();
let lastPad:PadInput|undefined;
export function moveCamera(dt:number){
 let pad:PadInput|undefined;
 try{if(document.hasFocus()&&$('playtest').hidden)pad=decodePad(preferredGamepad(navigator.getGamepads?.()??[]));}catch{/* no controller */}
 const previous=lastPad;
 lastPad=pad;
 if(pad?.cameraReset&&!previous?.cameraReset){
  const [i,j,k]=ed.drawing.spawn;
  target.set(i*unit(),j+1+2.25,k*unit());
  look.yaw=0;look.pitch=0;look.distance=framingDistance();look.zoom=30;
  // Use a flat projection while keeping the orbit controls available.
  look.orthographicOrbit=true;ed.flat=false;ed.view=0;
  refresh();
  return;
 }
 const quarter=Number(!!pad?.resetView&&!previous?.resetView)-Number(!!pad?.dpadLeft&&!previous?.dpadLeft);
 if(quarter){
  if(ed.flat)turnFlat(quarter);
  else look.yaw+=quarter*Math.PI/2;
 }
 const key=(code:string)=>held.has(code)?1:0;
 const turn=key('KeyD')-key('KeyA')+(pad?.aimX??0),tilt=key('KeyW')-key('KeyS')+(pad?.aimY??0);
 const right=key('ArrowRight')-key('ArrowLeft')+(pad?.move??0),up=key('ArrowUp')-key('ArrowDown')+(pad?.forward??0);
 if(ed.flat){
  // A right-stick flick steps to the next side.
  const flick=(x:number)=>Math.abs(x)>.6?Math.sign(x):0;
  const now=flick(pad?.aimX??0);
  if(now&&!flick(previous?.aimX??0))turnFlat(now);
  const speed=look.zoom*.8*dt,angle=heading();
  target.x+=Math.cos(angle)*right*speed;target.z-=Math.sin(angle)*right*speed;target.y+=up*speed;
 }else{
  look.yaw+=turn*1.8*dt;tiltTo(look.pitch+tilt*1.4*dt);
  const speed=look.distance*.6*dt;
  const alongGround=look.orthographicOrbit?up*Math.sin(look.pitch):up;
  target.x+=(Math.cos(look.yaw)*right-Math.sin(look.yaw)*alongGround)*speed;
  target.z+=(-Math.sin(look.yaw)*right-Math.cos(look.yaw)*alongGround)*speed;
  if(look.orthographicOrbit)target.y+=Math.cos(look.pitch)*up*speed;
 }
 const out=Number(!!(pad?.fluid||pad?.zoomOut))-Number(!!(pad?.fire||pad?.zoomIn));
 if(out)zoomBy(Math.pow(2.5,out*dt));
}
export function framingDistance(){
 // Step back far enough to see a long level.
 const reach=Math.max(16,...toCourse(ed.drawing).platforms.flatMap(([left,,width])=>[Math.abs(left),Math.abs(left+width)]));
 return Math.min(260,Math.max(62,reach*2.4));
}
