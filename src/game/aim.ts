/** Where the mouse points, and the crosshair. */
import * as T from 'three';
import {cube,mesh} from '../actors';
import {FRIENDLY_INK} from '../ink-palette';
import {isSquidRolling} from '../physics';
import {aim,playerMuzzle,target} from '../sim/aim';
import {game,p} from '../sim/state';
import {camera,cameraForward,cameraView,drawDepth} from './camera';
import {directionalInput,inputMode,pointer} from './input';
import {scene,sideCamera} from './stage';

const pointerRay=new T.Vector3();
/** Where the mouse points in the room, as the player sees it now. */
export function readPointer(){
 const v=pointerRay.set(pointer.x,pointer.y,0).unproject(camera),at=new T.Vector3();
 if(camera instanceof T.PerspectiveCamera){
  v.sub(camera.position).normalize();
  const towardPlane=(p.z-camera.position.z)*v.z;
  const distance=towardPlane>0?Math.min(24,(p.z-camera.position.z)/v.z):24;
  at.copy(camera.position).addScaledVector(v,distance);
 }else{
  const depth=cameraForward.z;
  // Limit the pick distance when the ray grazes the play plane.
  at.copy(v).addScaledVector(cameraForward,(p.z-v.z)*depth/Math.max(depth*depth,.04));
 }
 game.pointed.x=at.x;game.pointed.y=at.y;
}
export const reticle=new T.Group();
export const retMat=new T.MeshBasicMaterial({color:FRIENDLY_INK.light,transparent:true,opacity:.75,depthTest:false});
reticle.add(mesh(new T.RingGeometry(.12,.155,24),retMat),cube(retMat,0,0,0,.045,.045,.01));
reticle.position.z=2;
scene.add(reticle);
const mouseAims=()=>!directionalInput()&&game.pointerAiming&&game.centerAimDirection===null&&!isSquidRolling(p);
/** Puts the crosshair where she aims. */
export function placeReticle(facing:number,roomSide:boolean){
 // The mouse is where the player sees it, even if the camera has moved since the last step.
 let {x,y}=mouseAims()?game.pointed:target;
 if(!p.fluid&&(directionalInput()||game.centerAimDirection!==null)){
  const barrel=playerMuzzle(facing);
  x=barrel.x+aim.x*3.2;y=barrel.y+aim.y*3.2;
 }
 if(camera instanceof T.PerspectiveCamera&&inputMode==='keyboard'&&game.pointerAiming&&game.centerAimDirection===null){
  reticle.position.set(pointer.x,pointer.y,0).unproject(camera);
 }else{
  reticle.position.set(x,y,0);
  if(camera===sideCamera||roomSide)reticle.position.addScaledVector(cameraForward,-3);
 }
 const scale=camera instanceof T.PerspectiveCamera?
  reticle.position.distanceTo(camera.position)*.105:1;
 reticle.scale.setScalar(scale);
 reticle.position.z+=drawDepth();
 reticle.quaternion.copy(camera.quaternion);
 reticle.visible=game.active&&!game.launch&&!p.dead&&!p.fluid&&game.viewTurn===0&&cameraView==='side';
}
