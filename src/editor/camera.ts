/** Moving the view: WASD or right stick turn, arrows or left stick pan, and triggers zoom. Y, A and X turn it as in the game. */
import {spotOf,cellIndex,toCourse} from '../corner-blocks.ts';
import {type PadInput,decodePad,preferredGamepad} from '../gamepad.ts';
import {ed,depthOf,$,undo,redo} from './state.ts';
import {target,look,lookStraight,heading,tiltTo,zoomBy} from './view.ts';
import {refresh,step} from './draft.ts';

export function setFlat(v:number){
 ed.flat=true;ed.view=v;
 // Start on the depth that holds the most blocks above the floor.
 const count=new Map<number,number>();
 for(const spot of Object.keys(ed.drawing.cells).map(spotOf))if(spot[1]>=0){
  const depth=depthOf(spot);
  count.set(depth,(count.get(depth)??0)+1);
 }
 ed.slice=[...count].sort((a,b)=>b[1]-a[1])[0]?.[0]??cellIndex(0);
 refresh();
}
/** Turn a flat view by quarters. */
export const turnFlat=(quarters:number)=>setFlat((ed.view+quarters+4)%4);

export const MOVES=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
export const held=new Set<string>();
let lastPad:PadInput|undefined;
/** Whether a mouse button is down. Undo waits for the end of a drag. */
let mouseDown=false;
for(const event of ['pointerdown','pointerup','pointercancel'] as const)addEventListener(event,e=>{mouseDown=e.buttons>0;},true);
/** How far the view still has to swing round. */
let spin=0;
/** The game's three-quarter view. */
const angledTurn=Math.PI/5,angledTilt=Math.PI*.31;
/** The side the view is nearest to, in quarters from the South. */
const quarterFacing=()=>ed.flat?ed.view:Math.round((look.yaw+spin)/(Math.PI/2));
function show(yaw:number,pitch:number){spin=0;lookStraight(yaw,pitch);refresh();}
export function moveCamera(dt:number){
 let pad:PadInput|undefined;
 try{if(document.hasFocus()&&$('playtest').hidden)pad=decodePad(preferredGamepad(navigator.getGamepads?.()??[]));}catch{/* no controller */}
 const previous=lastPad;
 lastPad=pad;
 const pressed=(button:'cameraReset'|'faceRight'|'swapWeapon'|'zoomIn'|'zoomOut'|'dpadLeft'|'resetView'|'jump')=>!!pad?.[button]&&!previous?.[button];
 if(pressed('jump')&&!mouseDown)step(undo,redo);
 if(pressed('resetView')){
  // The default view: the spawn, level from the South, as the game opens. The zoom stays as it is.
  const [i,j,k]=ed.drawing.spawn;
  target.set(i,j+1+2.25,k);
  ed.view=0;
  return show(0,0);
 }
 if(pressed('zoomIn'))return show(0,Math.PI/2);
 if(pressed('zoomOut')&&!mouseDown)$('save').click();
 if(pressed('swapWeapon')){
  // As X does in the game: the three-quarter view of this side, and back to the side.
  const side=quarterFacing(),angled=!ed.flat&&Math.abs(look.pitch-angledTilt)<.01;
  return show(side*Math.PI/2+(angled?0:angledTurn),angled?0:angledTilt);
 }
 const quarter=Number(pressed('faceRight'))-Number(pressed('cameraReset'));
 if(quarter){if(ed.flat)turnFlat(quarter);else spin+=quarter*Math.PI/2;}
 if(pressed('dpadLeft')){
  const tools=['select','block','erase'] as const;
  ed.tool=tools[(tools.indexOf(ed.tool as typeof tools[number])+1)%tools.length];refresh();
 }
 if(spin){
  // A turn swings round, and ends exactly a quarter further.
  const part=Math.abs(spin)<.002?spin:spin*(1-Math.exp(-dt*12));
  look.yaw+=part;spin-=part;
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
  look.yaw+=turn*1.8*dt;
  if(tilt)tiltTo(look.pitch+tilt*1.4*dt);
  const speed=look.distance*.6*dt;
  const alongGround=look.orthographicOrbit?up*Math.sin(look.pitch):up;
  target.x+=(Math.cos(look.yaw)*right-Math.sin(look.yaw)*alongGround)*speed;
  target.z+=(-Math.sin(look.yaw)*right-Math.cos(look.yaw)*alongGround)*speed;
  if(look.orthographicOrbit)target.y+=Math.cos(look.pitch)*up*speed;
 }
 const out=Number(!!pad?.fluid)-Number(!!pad?.fire);
 if(out)zoomBy(Math.pow(2.5,out*dt));
}
export function framingDistance(){
 // Step back far enough to see a long level.
 const reach=Math.max(16,...toCourse(ed.drawing).platforms.flatMap(([left,,width])=>[Math.abs(left),Math.abs(left+width)]));
 return Math.min(260,Math.max(62,reach*2.4));
}
