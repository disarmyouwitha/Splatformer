/** The camera: the ways of looking at the room, and where it stands in each frame. */
import {placeOrbitCamera} from '../orbit-camera';
import {quarterTurn} from '../quarter-turn';
import {ShoulderCamera} from '../shoulder-camera';
import {easeTurn,turnSwing} from '../view-turn';
import * as T from 'three';
import {HALF} from '../physics';
import {el,physicsConsole,toast} from './page';
import {sideCamera,overviewCamera,canvas,renderer,damageVeil} from './stage';
import {sideTints} from '../chamber-art';
import {blockPanels,roomBounds,roomCenter} from './arena';
import {pad,travelCamera} from './input';
import {depthRules,drawnDepth,emergeDepth,landsBehind} from '../runner-depth';
import {withLedges} from '../runner-step';
import {type CameraView,display} from './display';
import {p,game,tuning} from '../sim/state';
import {course,props,room} from '../sim/level';
import type {LevelCamera} from '../maps';
import {saveCamera} from '../world';
import {bs} from '../sim/contacts';

const shoulderCamera=new ShoulderCamera();
export let camera:T.OrthographicCamera|T.PerspectiveCamera=sideCamera;
export const cameraForward=new T.Vector3(0,0,-1);
export let viewW=28,viewH=16;
const pivotSelect=el('view-turn-pivot') as HTMLSelectElement;
const levelZoom=el('view-level-zoom') as HTMLInputElement;
export const levelPivot=()=>pivotSelect.value==='level';
pivotSelect.onchange=()=>{
 syncZoom();
 fitSideCamera();
 pivotSelect.blur();
};
export let cameraView:CameraView='side';
export function setCameraView(view:CameraView){
 cameraView=view;
 syncZoom();
 resize();
 for(const key of ['side','top','angle'])el('view-'+key).setAttribute('aria-pressed',String(view===key));
 if(view==='side'){display.cameraX=p.x;display.cameraY=p.y+2.25;}
}
const shoulderToggle=el('view-shoulder') as HTMLInputElement;
// Each view keeps its own scale. The slider and D-pad edit the same value.
const zoom={side:1,level:1,above:1};
const zoomKind=()=>cameraView!=='side'?'above':levelPivot()&&!physicsConsole.settings.shoulderCamera?'level':'side';
const levelScale=()=>zoom.level;
const clampZoom=(scale:number)=>T.MathUtils.clamp(scale,.2,10);
function syncZoom(){
 const percent=Math.round(zoom[zoomKind()]*100);
 levelZoom.value=String(percent);
 el('view-level-zoom-value').textContent=percent+'%';
}
function setZoom(scale:number){
 zoom[zoomKind()]=clampZoom(scale);
 syncZoom();
 if(cameraView==='side')fitSideCamera();
}
/** The camera a level opens with. Without one of its own, every level shows the same amount of the room around her. */
export function loadLevelCamera(){
 const {pivot,zoom:percent}:LevelCamera=course().camera??{pivot:'runner',zoom:100};
 pivotSelect.value=pivot;
 zoom.side=zoom.level=zoom.above=1;
 zoom[pivot==='level'?'level':'side']=clampZoom(percent/100);
 syncZoom();
}
levelZoom.oninput=()=>setZoom(levelZoom.valueAsNumber/100);
const saveButton=el('save-level-zoom') as HTMLButtonElement;
saveButton.onclick=async()=>{
 const level=course(),pivot=levelPivot()?'level':'runner';
 const camera:LevelCamera={pivot,zoom:Math.round(zoom[pivot==='level'?'level':'side']*100)};
 saveButton.disabled=true;
 try{
  await saveCamera(game.courseIndex,camera);
  level.camera=camera;
  toast('CAMERA SAVED FOR THIS LEVEL');
 }catch(error){toast((error as Error).message);}
 saveButton.disabled=false;
 saveButton.blur();
};
export function resetCamera(){
 loadLevelCamera();
 display.closeView=false;
 if(cameraView!=='side')setCameraView('side');else resize();
}
/** Zoomed in, the runner stays nearer the middle. */
const lookAbove=()=>2.25*Math.min(1,1/zoom.side);
/** How much of the room the close camera shows. The 2D FriendAlias is a little smaller. */
const closeHeight=()=>physicsConsole.settings.friendAlias?7.6:8.8;
/** Following the runner through a room from behind. The overhead views and the super jump take over from it. */
export const overShoulder=()=>cameraView==='side'&&!game.launch&&!!physicsConsole.settings.shoulderCamera;
export const flatSide=()=>cameraView==='side'&&game.viewTurn===0&&!overShoulder();
export const drawDepth=()=>flatSide()?room.foregroundDepth+.26:p.z;
export function playerDepth(){
 if(!flatSide())return p.z;
 const support=p.ground??p.wall?.b;
 const surface=room.surfaces.find(s=>s.block===support);
 // Only a projected jump across a depth gap needs a visual depth change.
 const supportDepth=surface?room.faceDepth(surface.block,p.z):p.z;
 const shape=withLedges(room,props),peak=p.y+Math.max(0,p.vy)**2/(2*tuning.gravity);
 if(landsBehind(shape,p,depthRules(tuning.fezDepth),peak,1.6,2))return p.z;
 return Math.max(drawnDepth(shape,p,1.6,2),supportDepth,p.emergeForeground?emergeDepth(room,p,depthRules(tuning.fezDepth))??-Infinity:-Infinity);
}
let shownDepth=0;
/** FEZ depth jumps between lanes. Views that show depth glide there instead. Only the drawing does. */
export function glideDepth(dt:number){
 const depth=playerDepth();
 shownDepth=flatSide()||game.viewTurn>0||!physicsConsole.settings.fezDepth?depth
  :depth+(shownDepth-depth)*Math.exp(-dt/.035);
 return shownDepth;
}
/** How long the camera takes to slide to her if a turn had to move her, before the spin starts. */
export const slideSeconds=.14;
/** How long the turn in progress takes. */
export let turnSeconds=.24;
const refusedTurnSeconds=.45;
let refusedTurnDir=0,turnDir=0;
/** Where she was, seen from the new side. The camera slides from there to where she landed. */
export let turnedFrom:{x:number;z:number}|undefined;
/** Swings round to a room that has just turned. `before` is where the runner stood until then. */
export function startTurn(before:{x:number;z:number},dir:-1|1){
 turnedFrom=quarterTurn(before.x,before.z,dir);
 const moved=Math.hypot(turnedFrom.x-p.x,turnedFrom.z-p.z)>.01;
 // Over the shoulder, the camera eases round by itself.
 turnSeconds=overShoulder()?.24:physicsConsole.settings.turnTime;
 turnDir=dir;game.viewTurn=turnSeconds+(moved?slideSeconds:0);
 if(overShoulder())shoulderCamera.turned(before,turnedFrom,dir);
}
/** Starts to turn, then rattles back. */
export function refuseTurn(dir:-1|1){
 if(!display.refusedTurn){display.refusedTurn=refusedTurnSeconds;refusedTurnDir=dir;}
}
export function resize(){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 renderer.setSize(w,h,false);damageVeil.resize(w,h);
 fitSideCamera();
}
function fitSideCamera(){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 viewH=display.closeView?closeHeight():cameraView!=='side'?(17+closeHeight())/2:10.8;
 if(cameraView==='side')viewH/=zoom.side;
 viewW=viewH*w/h;
 sideCamera.left=-viewW/2;sideCamera.right=viewW/2;
 sideCamera.top=viewH/2;sideCamera.bottom=-viewH/2;
 sideCamera.updateProjectionMatrix();
}
window.addEventListener('resize',resize);
export function setShoulderView(on:boolean){
 physicsConsole.setSwitch('shoulderCamera',on);
 syncZoom();
 if(cameraView!=='side')setCameraView('side');
 toast(on?'OVER-THE-SHOULDER VIEW':'SIDE VIEW');
}
shoulderToggle.onchange=()=>{setShoulderView(shoulderToggle.checked);shoulderToggle.blur();};
for(const view of ['side','top','angle'] as const)el('view-'+view).onclick=()=>setCameraView(view);
export let cameraOrbit=0;
/** How much of a turn is still to come, from 1 to 0, as the camera eases through it. */
export let turnAhead=0;
const roomSize=new T.Vector3();
export const roomFraming=new T.Vector2();
const offLaneTint=new T.Color(0x567f9a);
export function updateLaneTint(){
 const depthView=flatSide();
 const odd=room.view%2!==0;
 for(const [index,{block,z,depth,background}] of room.surfaces.entries()){
  const panel=blockPanels.get(index);
  if(!panel)continue;
  // A background block always looks as far away as one she cannot reach.
  const offLane=background||depthView&&!bs.includes(block)&&Math.abs(z-p.z)>depth/2+HALF;
  panel.front.color.copy(odd?sideTints.beside:sideTints.front);
  panel.ends.color.copy(odd?sideTints.front:sideTints.beside);
  panel.deck.color.copy(sideTints.deck);
  for(const material of [panel.front,panel.ends,panel.deck]){
   material.stencilRef=depthView&&z+depth/2>p.z+.01?1:0;
   if(offLane)material.color.lerp(offLaneTint,.55);
  }
 }
}
/** Frame the whole room. Zoomed in, the frame moves to the runner. */
function frameOverview(yaw:number,tilt:number,runner:{x:number;y:number;z:number},wholeOrbit:boolean){
 roomBounds.getSize(roomSize);
 const sin=Math.abs(Math.sin(yaw)),cos=Math.abs(Math.cos(yaw));
 const diameter=Math.hypot(roomSize.x,roomSize.z);
 const width=wholeOrbit?diameter:cos*roomSize.x+sin*roomSize.z;
 const height=Math.sin(tilt)*(sin*roomSize.x+cos*roomSize.z)+Math.cos(tilt)*roomSize.y;
 const aspect=viewW/viewH;
 const scale=wholeOrbit?levelScale():zoom.above;
 const halfHeight=.56*Math.max(height,width/aspect)/scale;
 const framing=T.MathUtils.smoothstep(scale,1,wholeOrbit?2:2.25);
 const dx=runner.x-roomCenter.x,dy=runner.y+.85-roomCenter.y,dz=runner.z-roomCenter.z;
 // Shift the orthographic frame toward the runner. The camera itself
 // keeps its position and look-at pivot on the room's orbit.
 const offsetX=(dx*Math.cos(yaw)-dz*Math.sin(yaw))*framing;
 const offsetY=(dy*Math.cos(tilt)-(dx*Math.sin(yaw)+dz*Math.cos(yaw))*Math.sin(tilt))*framing;
 roomFraming.set(roomCenter.x+offsetX,roomCenter.y+offsetY);
 overviewCamera.left=offsetX-halfHeight*aspect;overviewCamera.right=offsetX+halfHeight*aspect;
 overviewCamera.top=offsetY+halfHeight;overviewCamera.bottom=offsetY-halfHeight;
 const distance=wholeOrbit?Math.max(46,diameter/2+16):46;
 overviewCamera.far=wholeOrbit?(distance+diameter)*1.3+10:140;
 overviewCamera.updateProjectionMatrix();
 placeOrbitCamera(overviewCamera,roomCenter.x,roomCenter.y,distance,yaw,tilt,roomCenter.z);
}
/** Point the camera for this frame. */
export function placeCamera(dt:number,renderX:number,renderZ:number,inFlight:boolean){
 const zoomBy=Number(pad.zoomIn)-Number(pad.zoomOut);
 if(zoomBy&&game.active&&!game.launch)setZoom(zoom[zoomKind()]*Math.exp(zoomBy*dt*1.2));
 const cx=game.launch?p.x+.55:p.x,cy=game.launch?p.y-.7:p.y+lookAbove();
 display.cameraX+=(cx-display.cameraX)*Math.min(1,dt*5);
 display.cameraY+=(cy-display.cameraY)*Math.min(1,dt*5);
 if(inFlight){display.cameraX=cx;display.cameraY=cy;}
 else display.cameraX=p.x;
 const fromShoulder=overShoulder();
 turnAhead=0;
 if(shoulderToggle.checked!==!!physicsConsole.settings.shoulderCamera)shoulderToggle.checked=!shoulderToggle.checked;
 const roomSide=cameraView==='side'&&levelPivot()&&!game.launch&&!fromShoulder;
 if(fromShoulder){
  // Only what stands at the runner's depth can get between them and the camera.
  camera=shoulderCamera.place(dt,renderX,p.y,travelCamera.direction,viewW/viewH,physicsConsole.settings.cameraEaseTime,room.solidsAt(p.z),
   renderZ);
  if(shoulderCamera.camera.zoom!==zoom.side){
   shoulderCamera.camera.zoom=zoom.side;
   shoulderCamera.camera.updateProjectionMatrix();
  }
  cameraOrbit=Math.atan2(camera.position.x-renderX,camera.position.z-renderZ);
 }else{
  shoulderCamera.disable();
  camera=sideCamera;
  const {turnSoftness,turnZoomOut,turnLift}=physicsConsole.settings;
  const turn=easeTurn(game.viewTurn/turnSeconds,turnSoftness),swing=turnSwing(turn);
  turnAhead=turn;
  // A refused turn starts the right way, then rattles back into place.
  const strain=display.refusedTurn/refusedTurnSeconds;
  const spin=-turn*turnDir*Math.PI/2+refusedTurnDir*.075*strain*Math.sin((1-strain)*Math.PI*5);
  const runner={x:renderX,y:p.y,z:renderZ};
  if(cameraView==='side'){
   const lift=swing*T.MathUtils.degToRad(turnLift);
   cameraOrbit=spin;
   if(roomSide){
    camera=overviewCamera;
    frameOverview(cameraOrbit,lift,runner,true);
   }else{
    // It sees past the deepest block, to the picture behind the level.
    sideCamera.far=Math.max(140,(34+renderZ-roomBounds.min.z)*1.3+10);
    placeOrbitCamera(sideCamera,display.cameraX+renderX-p.x,display.cameraY,34,cameraOrbit,lift,renderZ);
   }
  }else{
   camera=overviewCamera;
   cameraOrbit=spin+(cameraView==='angle'?Math.PI/5:0);
   const tilt=cameraView==='top'?Math.PI/2:Math.PI*.31;
   frameOverview(cameraOrbit,tilt,runner,false);
  }
  (camera as T.OrthographicCamera).zoom=1/(1+swing*turnZoomOut/100);
  (camera as T.OrthographicCamera).updateProjectionMatrix();
 }
 return {fromShoulder,roomSide};
}
