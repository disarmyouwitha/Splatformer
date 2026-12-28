/** The camera, the ways of looking at the room, and turning it. */
import {placeOrbitCamera} from '../orbit-camera';
import {quarterTurn} from '../square-course';
import {turnLock,type TurnLock} from '../square-actors';
import {ShoulderCamera} from '../shoulder-camera';
import {TravelCamera} from '../travel-camera';
import * as T from 'three';
import {HALF} from '../physics';
import {enemyStats} from '../combat-art';
import {el,physicsConsole,toast} from './page';
import {type SquareView,p,game} from './state';
import {sideCamera,overviewCamera,canvas,renderer,damageVeil} from './stage';
import {pad} from './controls';
import {liveStyle} from './look';
import {updateSquareContacts,bs} from './weapons';
import {turnEnemy} from './enemies';
import {square,rebuild,squarePanels,roomBounds,roomCenter} from './room';

const shoulderCamera=new ShoulderCamera();
export let camera:T.OrthographicCamera|T.PerspectiveCamera=sideCamera;
export const cameraForward=new T.Vector3(0,0,-1);
export let viewW=28,viewH=16;
const followToggle=el('square-follow') as HTMLInputElement;
try{followToggle.checked=localStorage.getItem('splatformer.four-corners.follow')!=='0';}catch{}
const pivotSelect=el('square-turn-pivot') as HTMLSelectElement;
const pivotKey='splatformer.four-corners.turn-pivot';
const levelZoom=el('square-level-zoom') as HTMLInputElement;
const levelZoomKey='splatformer.four-corners.level-zoom';
try{levelZoom.value=localStorage.getItem(levelZoomKey)??'200';}catch{}
function showLevelZoom(){
 el('square-level-zoom-value').textContent=levelZoom.value+'%';
}
showLevelZoom();
levelZoom.oninput=()=>{
 showLevelZoom();
 try{localStorage.setItem(levelZoomKey,levelZoom.value);}catch{}
};
try{pivotSelect.value=localStorage.getItem(pivotKey)==='level'?'level':'runner';}catch{}
export const levelPivot=()=>pivotSelect.value==='level';
function syncPivotControls(){
 followToggle.disabled=levelPivot();
 el('square-level-zoom-row').hidden=!levelPivot();
}
syncPivotControls();
pivotSelect.onchange=()=>{
 syncPivotControls();
 square.setSingleView(levelPivot());
 updateSquareContacts();
 try{localStorage.setItem(pivotKey,pivotSelect.value);}catch{}
 pivotSelect.blur();
};
export let squareView:SquareView='side';
export function setSquareView(view:SquareView){
 squareView=view;
 resize();
 for(const key of ['side','top','angle'])el('square-'+key).setAttribute('aria-pressed',String(view===key));
 if(view==='side'){game.cameraX=p.x;game.cameraY=p.y+2.25;}
}
const shoulderToggle=el('square-shoulder') as HTMLInputElement;
const lockToggle=el('square-turn-lock') as HTMLInputElement;
const lockKey='splatformer.four-corners.turn-lock';
try{lockToggle.checked=localStorage.getItem(lockKey)!=='0';}catch{}
export const squareTurnSeconds=.24,centerSeconds=.14;
const refusedTurnSeconds=.45;
let refusedTurnDir=0;
/** Whether monsters are holding this view, judged by what the side view shows. */
function findTurnLock():TurnLock{
 if(!lockToggle.checked||game.launch)return undefined;
 const living=game.enemies.filter(e=>e.hp>0).map(e=>({x:e.x,y:e.y,z:e.z,...enemyStats[e.kind]}));
 // A drain that is opening counts as the monsters it is about to drop.
 for(const d of game.drains)if(d.opening)living.push({x:d.x,y:d.spawn.y,z:d.z,...enemyStats[d.spawn.kind]});
 const {here,width,height}=sideSight();
 return turnLock(living,here,{x:square.z,y:p.y+2.25,width,height});
}
/** What the side view shows before the D-pad zoom, so zooming never changes which monsters hold the view or which drains open. */
export function sideSight(){
 const height=game.closeView?(liveStyle?8.8:7.6):10.8,width=height*viewW/viewH;
 const wholeRoom=squareView==='side'&&levelPivot();
 const here=wholeRoom?{x:roomFraming.x,y:roomFraming.y,width:(overviewCamera.right-overviewCamera.left)*zoom.side,height:(overviewCamera.top-overviewCamera.bottom)*zoom.side}:
  {x:game.cameraX,y:game.cameraY+2.25-lookAbove(),width,height};
 return {here,width,height};
}
export function updateTurnLock(dt:number){
 game.refusedTurn=Math.max(0,game.refusedTurn-dt);
 // Hold on briefly, so a monster pacing at the edge does not flicker the lock.
 const found=findTurnLock(),was=game.viewLock;
 if(found){game.viewLock=found;game.lockLinger=.35;}
 // Falling away from monsters does not count as beating them.
 else if(!lockToggle.checked||((p.ground||p.wall)&&!p.dead&&(game.lockLinger-=dt)<=0))game.viewLock=undefined;
 game.unlockedFor=game.viewLock||!lockToggle.checked?0:was?1.3:Math.max(0,game.unlockedFor-dt);
 const badge=el('turn-lock');
 badge.hidden=!game.active||!!game.launch||(!game.viewLock&&!game.unlockedFor);
 badge.dataset.state=game.viewLock??'open';
 badge.dataset.refused=String(game.refusedTurn>0);
 const title=game.viewLock?'VIEW LOCKED':'VIEW UNLOCKED';
 if(el('turn-lock-title').textContent!==title)el('turn-lock-title').textContent=title;
 const reason=game.viewLock==='here'?'Beat the monsters on screen to turn':game.viewLock?'Monsters are waiting around the corner':'Free to turn';
 if(el('turn-lock-reason').textContent!==reason)el('turn-lock-reason').textContent=reason;
 for(const id of ['square-left','square-right'])el(id).setAttribute('aria-disabled',String(!!game.viewLock));
}
/** How far the D-pad has zoomed the side view, and the views from above. */
const zoom={side:1,above:1};
const zoomRange={side:[.6,2.5],above:[.8,6]} as const;
function zoomView(dir:number,dt:number){
 const kind=squareView==='side'?'side':'above',[least,most]=zoomRange[kind];
 zoom[kind]=T.MathUtils.clamp(zoom[kind]*Math.exp(dir*dt*1.2),least,most);
 if(kind==='side')fitSideCamera();
}
/** Zoomed in, the runner stays nearer the middle. */
const lookAbove=()=>2.25*Math.min(1,1/zoom.side);
export let centerFrom:{x:number;z:number}|undefined;
let squareTurnDir=0;
export const playDepth=()=>square.z??0;
/** Following the runner through a room from behind. The overhead views and the super jump take over from it. */
export const overShoulder=()=>squareView==='side'&&!game.launch&&!!physicsConsole.settings.shoulderCamera;
export const flatSide=()=>squareView==='side'&&game.squareTurn===0&&!overShoulder();
export const drawDepth=()=>flatSide()?square.foregroundDepth+.26:playDepth();
export function playerDepth(){
 if(!flatSide())return playDepth();
 const support=p.ground??p.wall?.b;
 const surface=square.surfaces.find(s=>s.block===support);
 // Only a projected jump across a depth gap needs a visual depth change.
 return surface?square.faceDepth(surface.block,playDepth()):playDepth();
}
export const travelCamera=new TravelCamera();
export function rotateSquare(dir:-1|1){
 if(!game.active||game.launch||p.dead||game.squareTurn>0)return;
 if(game.viewLock||findTurnLock()){
  if(!game.refusedTurn){game.refusedTurn=refusedTurnSeconds;refusedTurnDir=dir;}
  return;
 }
 const before={x:p.x,z:square.z};
 square.rotate(p,dir);
 for(const e of game.enemies)turnEnemy(e,dir);
 game.turnedDrains=true;
 centerFrom=quarterTurn(before.x,before.z,dir);
 const center=Math.hypot(centerFrom.x-p.x,centerFrom.z-square.z)>.01;
 squareTurnDir=dir;game.squareTurn=squareTurnSeconds+(center?centerSeconds:0);
 if(overShoulder())shoulderCamera.turned(before,centerFrom,dir);
 rebuild(true);
 game.cameraX=p.x;
 game.centerAimDirection=p.facing;
 const side=['South','East','North','West'][square.view];
 el('square-heading').textContent=side+' view';
}
export function resize(){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 renderer.setSize(w,h,false);damageVeil.resize(w,h);
 fitSideCamera();
}
function fitSideCamera(){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 viewH=game.closeView?(liveStyle?8.8:7.6):squareView!=='side'?(17+(liveStyle?8.8:7.6))/2:10.8;
 if(squareView==='side')viewH/=zoom.side;
 viewW=viewH*w/h;
 sideCamera.left=-viewW/2;sideCamera.right=viewW/2;
 sideCamera.top=viewH/2;sideCamera.bottom=-viewH/2;
 sideCamera.updateProjectionMatrix();
}
window.addEventListener('resize',resize);
export function setShoulderView(on:boolean){
 if(!!physicsConsole.settings.shoulderCamera!==on)physicsConsole.toggleShoulder();
 if(squareView!=='side')setSquareView('side');
 toast(on?'OVER-THE-SHOULDER VIEW':'SIDE VIEW');
}
shoulderToggle.onchange=()=>{setShoulderView(shoulderToggle.checked);shoulderToggle.blur();};
lockToggle.onchange=()=>{
 try{localStorage.setItem(lockKey,lockToggle.checked?'1':'0');}catch{}
 lockToggle.blur();
};
followToggle.onchange=()=>{
 try{localStorage.setItem('splatformer.four-corners.follow',followToggle.checked?'1':'0');}catch{}
 followToggle.blur();
};
for(const view of ['side','top','angle'] as const)el('square-'+view).onclick=()=>setSquareView(view);
el('square-left').onclick=()=>rotateSquare(-1);
el('square-right').onclick=()=>rotateSquare(1);
export let cameraOrbit=0;
const roomSize=new T.Vector3();
export const roomFraming=new T.Vector2();
const offLaneTint=new T.Color(0x567f9a);
export function updateSquareLaneTint(){
 const depthView=flatSide();
 for(const {block,z,depth} of square.surfaces){
  const entry=squarePanels.get(block);
  if(!entry)continue;
  const offLane=depthView&&!levelPivot()&&!bs.includes(block)&&Math.abs(z-square.z)>depth/2+HALF;
  for(const [i,material] of entry.materials.entries()){
   material.color.copy(entry.colors[i]);
   if(offLane)material.color.lerp(offLaneTint,.55);
  }
 }
}
/** Frame the whole room. Zoomed in, the frame moves to the runner. */
function frameSquareOverview(yaw:number,tilt:number,runner:{x:number;y:number;z:number},wholeOrbit:boolean){
 roomBounds.getSize(roomSize);
 const sin=Math.abs(Math.sin(yaw)),cos=Math.abs(Math.cos(yaw));
 const diameter=Math.hypot(roomSize.x,roomSize.z);
 const width=wholeOrbit?diameter:cos*roomSize.x+sin*roomSize.z;
 const height=Math.sin(tilt)*(sin*roomSize.x+cos*roomSize.z)+Math.cos(tilt)*roomSize.y;
 const aspect=viewW/viewH;
 const scale=wholeOrbit?zoom.side*levelZoom.valueAsNumber/100:zoom.above;
 const halfHeight=.56*Math.max(height,width/aspect)/scale;
 const framing=T.MathUtils.smoothstep(scale,1,2.25);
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
 const cx=game.launch?p.x+.55:!followToggle.checked?p.x:p.x+p.facing*Math.min(3.1,viewW*.15),cy=game.launch?p.y-.7:p.y+lookAbove();game.cameraX+=(cx-game.cameraX)*Math.min(1,dt*5);game.cameraY+=(cy-game.cameraY)*Math.min(1,dt*5);
 if(inFlight){game.cameraX=cx;game.cameraY=cy;}
 else if(!followToggle.checked)game.cameraX=p.x;
 const fromShoulder=overShoulder();
 if(shoulderToggle.checked!==!!physicsConsole.settings.shoulderCamera)shoulderToggle.checked=!shoulderToggle.checked;
 const roomSide=squareView==='side'&&levelPivot()&&!game.launch&&!fromShoulder;
 if(fromShoulder){
  // Only what stands at the runner's depth can get between them and the camera.
  camera=shoulderCamera.place(dt,renderX,p.y,travelCamera.direction,viewW/viewH,physicsConsole.settings.cameraEaseTime,square.blocks(),renderZ);
  cameraOrbit=Math.atan2(camera.position.x-renderX,camera.position.z-renderZ);
 }else{
  shoulderCamera.disable();
  camera=sideCamera;
  const turn=T.MathUtils.smoothstep(game.squareTurn,0,squareTurnSeconds);
  // A refused turn starts the right way, then rattles back into place.
  const strain=game.refusedTurn/refusedTurnSeconds;
  const spin=-turn*squareTurnDir*Math.PI/2+refusedTurnDir*.075*strain*Math.sin((1-strain)*Math.PI*5);
  const runner={x:renderX,y:p.y,z:renderZ};
  if(squareView==='side'){
   cameraOrbit=spin;
   if(roomSide){
    camera=overviewCamera;
    frameSquareOverview(cameraOrbit,0,runner,true);
   }else placeOrbitCamera(sideCamera,game.cameraX+renderX-p.x,game.cameraY,34,cameraOrbit,0,renderZ);
  }else{
   camera=overviewCamera;
   cameraOrbit=spin+(squareView==='angle'?Math.PI/5:0);
   const tilt=squareView==='top'?Math.PI/2:Math.PI*.31;
   frameSquareOverview(cameraOrbit,tilt,runner,false);
  }
 }
 return {fromShoulder,roomSide};
}
