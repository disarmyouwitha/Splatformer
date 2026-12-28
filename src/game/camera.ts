/** The camera: the ways of looking at the room, and where it stands in each frame. */
import {placeOrbitCamera} from '../orbit-camera';
import {quarterTurn} from '../quarter-turn';
import {ShoulderCamera} from '../shoulder-camera';
import {easeTurn,turnSwing} from '../view-turn';
import * as T from 'three';
import {HALF} from '../physics';
import {el,physicsConsole,toast} from './page';
import {type CameraView,p,game} from './state';
import {sideCamera,overviewCamera,canvas,renderer,damageVeil} from './stage';
import {room,blockPanels,roomBounds,roomCenter,playDepth} from './arena';
import {bs,updateContacts} from './contacts';
import {pad,travelCamera} from './input';

const shoulderCamera=new ShoulderCamera();
export let camera:T.OrthographicCamera|T.PerspectiveCamera=sideCamera;
export const cameraForward=new T.Vector3(0,0,-1);
export let viewW=28,viewH=16;
const followToggle=el('view-follow') as HTMLInputElement;
try{followToggle.checked=localStorage.getItem('splatformer.four-corners.follow')==='1';}catch{}
const pivotSelect=el('view-turn-pivot') as HTMLSelectElement;
const pivotKey='splatformer.four-corners.turn-pivot';
const levelZoom=el('view-level-zoom') as HTMLInputElement;
const levelZoomKey='splatformer.four-corners.level-zoom';
try{levelZoom.value=localStorage.getItem(levelZoomKey)??'200';}catch{}
function showLevelZoom(){
 el('view-level-zoom-value').textContent=levelZoom.value+'%';
}
showLevelZoom();
levelZoom.oninput=()=>{
 showLevelZoom();
 try{localStorage.setItem(levelZoomKey,levelZoom.value);}catch{}
};
try{pivotSelect.value=localStorage.getItem(pivotKey)==='level'?'level':'runner';}catch{}
export const levelPivot=()=>pivotSelect.value==='level';
function syncPivotControls(){

 el('view-level-zoom-row').hidden=!levelPivot();
}
syncPivotControls();
pivotSelect.onchange=()=>{
 syncPivotControls();
 room.setSingleView(levelPivot());
 updateContacts();
 try{localStorage.setItem(pivotKey,pivotSelect.value);}catch{}
 pivotSelect.blur();
};
export let cameraView:CameraView='side';
export function setCameraView(view:CameraView){
 cameraView=view;
 resize();
 for(const key of ['side','top','angle'])el('view-'+key).setAttribute('aria-pressed',String(view===key));
 if(view==='side'){game.cameraX=p.x;game.cameraY=p.y+2.25;}
}
const shoulderToggle=el('view-shoulder') as HTMLInputElement;
/** How far the D-pad has zoomed the side view, and the views from above. */
const zoom={side:1,above:1};
const levelScale=()=>zoom.side*levelZoom.valueAsNumber/100;
const zoomRange={side:[.6,2.5],above:[.8,6]} as const;
function zoomView(dir:number,dt:number){
 const kind=cameraView==='side'?'side':'above',[least,most]=zoomRange[kind];
 zoom[kind]=T.MathUtils.clamp(zoom[kind]*Math.exp(dir*dt*1.2),least,most);
 if(kind==='side')fitSideCamera();
}
export function resetCamera(){
 zoom.side=zoom.above=1;
 game.closeView=false;
 if(cameraView!=='side')setCameraView('side');else resize();
}
/** Zoomed in, the runner stays nearer the middle. */
const lookAbove=()=>2.25*Math.min(1,1/zoom.side);
/** How much of the room the close camera shows. The 2D FriendAlias is a little smaller. */
const closeHeight=()=>physicsConsole.settings.friendAlias?7.6:8.8;
/** Following the runner through a room from behind. The overhead views and the super jump take over from it. */
export const overShoulder=()=>cameraView==='side'&&!game.launch&&!!physicsConsole.settings.shoulderCamera;
export const flatSide=()=>cameraView==='side'&&game.viewTurn===0&&!overShoulder();
export const drawDepth=()=>flatSide()?room.foregroundDepth+.26:playDepth();
export function playerDepth(){
 if(!flatSide())return playDepth();
 const support=p.ground??p.wall?.b;
 const surface=room.surfaces.find(s=>s.block===support);
 // Only a projected jump across a depth gap needs a visual depth change.
 return surface?Math.max(playDepth(),room.faceDepth(surface.block,playDepth())):playDepth();
}
/** What the side view shows before the D-pad zoom, so zooming never changes which monsters hold the view or which drains open. */
export function sideSight(){
 const height=game.closeView?closeHeight():10.8,width=height*viewW/viewH;
 const wholeRoom=cameraView==='side'&&levelPivot();
 const here=wholeRoom?{x:roomFraming.x,y:roomFraming.y,width:(overviewCamera.right-overviewCamera.left)*zoom.side,
  height:(overviewCamera.top-overviewCamera.bottom)*zoom.side}:
  {x:game.cameraX,y:game.cameraY+2.25-lookAbove(),width,height};
 return {here,width,height};
}

export let centerStart=0,centerEnd=0;
/** How long the turn in progress takes. */
export let turnSeconds=.24;
const refusedTurnSeconds=.45;
let refusedTurnDir=0,turnDir=0;
/** Where the runner was, seen from the new side. The camera blends from there to the landing spot. */
export let centerFrom:{x:number;z:number}|undefined;
/** Swings round to a room that has just turned. `before` is where the runner stood until then. */
export function startTurn(before:{x:number;z:number},dir:-1|1,centered:boolean){
 centerFrom=quarterTurn(before.x,before.z,dir);
 const center=Math.hypot(centerFrom.x-p.x,centerFrom.z-room.z)>.01;
 // Over the shoulder, the camera eases round by itself.
 turnSeconds=overShoulder()?.24:physicsConsole.settings.turnTime;
 // Blend a grid correction into the spin. Collision escapes keep their short lead-in.
 centerStart=centered?0:turnSeconds;
 centerEnd=centered?turnSeconds:turnSeconds+.14;
 turnDir=dir;game.viewTurn=center?centerEnd:turnSeconds;
 if(overShoulder())shoulderCamera.turned(before,centerFrom,dir);
}
/** Starts to turn, then rattles back. */
export function refuseTurn(dir:-1|1){
 if(!game.refusedTurn){game.refusedTurn=refusedTurnSeconds;refusedTurnDir=dir;}
}
export function resize(){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 renderer.setSize(w,h,false);damageVeil.resize(w,h);
 fitSideCamera();
}
function fitSideCamera(){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 viewH=game.closeView?closeHeight():cameraView!=='side'?(17+closeHeight())/2:10.8;
 if(cameraView==='side')viewH/=zoom.side;
 viewW=viewH*w/h;
 sideCamera.left=-viewW/2;sideCamera.right=viewW/2;
 sideCamera.top=viewH/2;sideCamera.bottom=-viewH/2;
 sideCamera.updateProjectionMatrix();
}
window.addEventListener('resize',resize);
export function setShoulderView(on:boolean){
 physicsConsole.setSwitch('shoulderCamera',on);
 if(cameraView!=='side')setCameraView('side');
 toast(on?'OVER-THE-SHOULDER VIEW':'SIDE VIEW');
}
shoulderToggle.onchange=()=>{setShoulderView(shoulderToggle.checked);shoulderToggle.blur();};
followToggle.onchange=()=>{
 try{localStorage.setItem('splatformer.four-corners.follow',followToggle.checked?'1':'0');}catch{}
 followToggle.blur();
};
for(const view of ['side','top','angle'] as const)el('view-'+view).onclick=()=>setCameraView(view);
export let cameraOrbit=0;
const roomSize=new T.Vector3();
export const roomFraming=new T.Vector2();
const offLaneTint=new T.Color(0x567f9a);
export function updateLaneTint(){
 const depthView=flatSide();
 for(const {block,z,depth} of room.surfaces){
  const entry=blockPanels.get(block);
  if(!entry)continue;
  const offLane=depthView&&!levelPivot()&&!bs.includes(block)&&Math.abs(z-room.z)>depth/2+HALF;
  for(const [i,material] of entry.materials.entries()){
   material.stencilRef=depthView&&z+depth/2>room.z+.01?1:0;
   material.color.copy(entry.colors[i]);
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
 const framing=wholeOrbit&&followToggle.checked?1:T.MathUtils.smoothstep(scale,1,wholeOrbit?2:2.25);
 const dx=runner.x-roomCenter.x,dy=runner.y+.85-roomCenter.y,dz=runner.z-roomCenter.z;
 // Shift the orthographic frame toward the runner. The camera itself
 // keeps its position and look-at pivot on the room's orbit.
 const offsetX=(dx*Math.cos(yaw)-dz*Math.sin(yaw))*framing;
 const offsetY=(dy*Math.cos(tilt)-(dx*Math.sin(yaw)+dz*Math.cos(yaw))*Math.sin(tilt))*framing;
 roomFraming.set(roomCenter.x+offsetX,roomCenter.y+offsetY);
 overviewCamera.left=offsetX-halfHeight*aspect;overviewCamera.right=offsetX+halfHeight*aspect;
 overviewCamera.top=offsetY+halfHeight;overviewCamera.bottom=offsetY-halfHeight;
 const distance=wholeOrbit?Math.max(46,diameter/2+16):46;
 overviewCamera.far=wholeOrbit?distance+diameter:140;
 overviewCamera.updateProjectionMatrix();
 placeOrbitCamera(overviewCamera,roomCenter.x,roomCenter.y,distance,yaw,tilt,roomCenter.z);
}
/** Point the camera for this frame. */
export function placeCamera(dt:number,renderX:number,renderZ:number,inFlight:boolean){
 const zoomBy=Number(pad.zoomIn)-Number(pad.zoomOut);
 if(zoomBy&&game.active&&!game.launch&&!overShoulder())zoomView(zoomBy,dt);
 const cx=game.launch?p.x+.55:!followToggle.checked?p.x:p.x+p.facing*Math.min(3.1,viewW*.15),cy=game.launch?p.y-.7:p.y+lookAbove();
 game.cameraX+=(cx-game.cameraX)*Math.min(1,dt*5);
 game.cameraY+=(cy-game.cameraY)*Math.min(1,dt*5);
 if(inFlight){game.cameraX=cx;game.cameraY=cy;}
 else if(!followToggle.checked)game.cameraX=p.x;
 const fromShoulder=overShoulder();
 if(shoulderToggle.checked!==!!physicsConsole.settings.shoulderCamera)shoulderToggle.checked=!shoulderToggle.checked;
 const roomSide=cameraView==='side'&&levelPivot()&&!game.launch&&!fromShoulder;
 const scale=cameraView!=='side'?zoom.above:roomSide?levelScale():zoom.side;
 const label=fromShoulder?'—':Math.round(scale*100)+'%';
 const current=el('view-zoom-value');
 if(current.textContent!==label)current.textContent=label;
 if(fromShoulder){
  // Only what stands at the runner's depth can get between them and the camera.
  camera=shoulderCamera.place(dt,renderX,p.y,travelCamera.direction,viewW/viewH,physicsConsole.settings.cameraEaseTime,room.blocks(),
   renderZ);
  cameraOrbit=Math.atan2(camera.position.x-renderX,camera.position.z-renderZ);
 }else{
  shoulderCamera.disable();
  camera=sideCamera;
  const {turnSoftness,turnZoomOut,turnLift}=physicsConsole.settings;
  const turn=easeTurn(game.viewTurn/turnSeconds,turnSoftness),swing=turnSwing(turn);
  // A refused turn starts the right way, then rattles back into place.
  const strain=game.refusedTurn/refusedTurnSeconds;
  const spin=-turn*turnDir*Math.PI/2+refusedTurnDir*.075*strain*Math.sin((1-strain)*Math.PI*5);
  const runner={x:renderX,y:p.y,z:renderZ};
  if(cameraView==='side'){
   const lift=swing*T.MathUtils.degToRad(turnLift);
   cameraOrbit=spin;
   if(roomSide){
    camera=overviewCamera;
    frameOverview(cameraOrbit,lift,runner,true);
   }else placeOrbitCamera(sideCamera,game.cameraX+renderX-p.x,game.cameraY,34,cameraOrbit,lift,renderZ);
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
