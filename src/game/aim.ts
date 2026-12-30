/** Where the player is aiming. */
import * as T from 'three';
import {mesh,cube} from '../actors';
import {isSquidRolling,weaponWall} from '../physics';
import {FRIENDLY_INK} from '../ink-palette';
import {padAimDirection} from '../gamepad';
import {p,game} from './state';
import {actors,scene,sideCamera} from './stage';
import {playDepth} from './arena';
import {directionalInput,bombInput,inputMode,pointer} from './input';
import {camera,cameraForward,cameraView,drawDepth} from './camera';

const pointerRay=new T.Vector3();
export const aim=new T.Vector2(1,0),target=new T.Vector3();
export function updateAim(){
 const directional=directionalInput();
 const rollAim=isSquidRolling(p)?p.rollDirection:null;
 if(rollAim===null&&directional){
  if(!directional.aiming){game.waitForStickNeutral=false;game.centerAimDirection=null;}
  else if(!game.waitForStickNeutral)game.centerAimDirection=null;
 }
 if(rollAim!==null||game.centerAimDirection!==null||(!directional&&!game.pointerAiming)){
  const direction=rollAim??game.centerAimDirection??p.facing;
  if(direction!==null){
   aim.set(direction,0);
   target.set(p.x+direction*3.2,p.y+.73,0);return;
  }
 }
 if(directional){
  if(bombInput.held&&directional.aiming){
   game.bombAimDirection??=new T.Vector2();
   game.bombAimDirection.set(directional.aimX,directional.aimY).normalize();
  }
  if(bombInput.held&&game.bombAimDirection)aim.copy(game.bombAimDirection);
  else aim.set(...padAimDirection(directional,p.facing)).normalize();
  target.set(p.x+aim.x*3.2,p.y+.73+aim.y*3.2,0);return;
 }
 const v=pointerRay.set(pointer.x,pointer.y,0).unproject(camera);
 if(camera instanceof T.PerspectiveCamera){
  v.sub(camera.position).normalize();
  const towardPlane=(playDepth()-camera.position.z)*v.z;
  const distance=towardPlane>0?Math.min(24,(playDepth()-camera.position.z)/v.z):24;
  target.copy(camera.position).addScaledVector(v,distance);
 }else{
  const depth=cameraForward.z;
  // Limit the pick distance when the ray grazes the play plane.
  target.copy(v).addScaledVector(cameraForward,(playDepth()-v.z)*depth/Math.max(depth*depth,.04));
 }
 target.z=0;
 aim.set(target.x-p.x,target.y-p.y-.73).normalize();
}
export function playerMuzzle(facing:number,preparing=false){
 const offset=actors.muzzle(facing,preparing,Math.abs(p.vx)>.3);
 // Bring the outlet under the grip for vertical fire so the 2D shot can hit
 // enemies beneath the Inkling's center, including at low jump heights.
 const down=T.MathUtils.smoothstep(-aim.y,.87,.994);
 let x=p.x+offset.x*(1-down);
 const wall=weaponWall(p);
 if(wall&&wall.side*(x-wall.x)>-.01)x=wall.x-wall.side*.01;
 return {x,y:p.y+Math.max(offset.y,.31*down)};
}
export function playerShotDirection(origin:{x:number;y:number}){
 if(directionalInput()||isSquidRolling(p)||game.centerAimDirection!==null||!game.pointerAiming)return aim;
 const direction=new T.Vector2(target.x-origin.x,target.y-origin.y);
 return direction.lengthSq()>.0001?direction.normalize():aim;
}
export const reticle=new T.Group();
export const retMat=new T.MeshBasicMaterial({color:FRIENDLY_INK.light,transparent:true,opacity:.75,depthTest:false});
reticle.add(mesh(new T.RingGeometry(.12,.155,24),retMat),cube(retMat,0,0,0,.045,.045,.01));
reticle.position.z=2;
scene.add(reticle);
/** Puts the crosshair where she aims. */
export function placeReticle(facing:number,roomSide:boolean){
 if(!p.fluid&&(directionalInput()||game.centerAimDirection!==null)){
  const barrel=playerMuzzle(facing);
  target.set(barrel.x+aim.x*3.2,barrel.y+aim.y*3.2,0);
 }
 if(camera instanceof T.PerspectiveCamera&&inputMode==='keyboard'&&game.pointerAiming&&game.centerAimDirection===null){
  reticle.position.set(pointer.x,pointer.y,0).unproject(camera);
 }else{
  reticle.position.copy(target);
  if(camera===sideCamera||roomSide)reticle.position.addScaledVector(cameraForward,-3);
 }
 const scale=camera instanceof T.PerspectiveCamera?
  reticle.position.distanceTo(camera.position)*.105:1;
 reticle.scale.setScalar(scale);
 reticle.position.z+=drawDepth();
 reticle.quaternion.copy(camera.quaternion);
 reticle.visible=game.active&&!game.launch&&!p.dead&&!p.fluid&&game.viewTurn===0&&cameraView==='side';
}
