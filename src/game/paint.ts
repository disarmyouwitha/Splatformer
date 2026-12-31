/** Ink on the level: its materials, and drawing the coats on each block. */
import {RoomInkRender} from '../room-ink';
import {InkRunoff} from '../ink-runoff';
import {faceInk,inkCoatMaterials,activeInkMaterial} from '../ink-coating';
import {inkUniforms,styleInk} from '../ink-finish';
import {InkStream,type MuzzleSplash} from '../ink-stream';
import type {Shot} from '../sim/state';
import {shownSpeed} from '../sim/weapons';
import type {InkFlight} from '../ink-flight';
import * as T from 'three';
import {CELL,type Face} from '../physics';
import type {Surface} from '../room-shape';
import {FRIENDLY_INK,HOSTILE_INK,SALMON_INK,playerInk,type InkPalette} from '../ink-palette';
import {scene,world} from './stage';
import {cameraOrbit,cameraView,overShoulder} from './camera';
import {room} from '../sim/level';

export const roomInk=new RoomInkRender();
world.add(roomInk.group);scene.add(roomInk.rims);
export const runoff=new InkRunoff(scene);
export const friendlyPalette:InkPalette=playerInk;
export const friendlyInkMat=new T.MeshBasicMaterial({color:FRIENDLY_INK.top,toneMapped:false}),
 hostileInkMat=new T.MeshBasicMaterial({color:HOSTILE_INK.top,toneMapped:false});
export const salmonInkMat=new T.MeshBasicMaterial({color:SALMON_INK.top,toneMapped:false});
export const inkMats=[null,...[friendlyInkMat,hostileInkMat,salmonInkMat].map(m=>styleInk(m.clone()))];
export const coatings=[null,...[FRIENDLY_INK,HOSTILE_INK,SALMON_INK].map((palette,i)=>inkCoatMaterials(palette.top,i===0))];
export const inkGlow={value:0};
const inkStreams:InkStream[]=[];
export function drawInkStreams(shots:readonly Shot[],cx:number,cy:number,width:number,height:number,muzzle:MuzzleSplash|null,depth:number){
 const lanes=new Map<number,InkFlight[]>();
 if(muzzle)lanes.set(depth,[]);
 for(const shot of shots){
  if(shot.enemy||shot.droplet)continue;
  // The stream leans the way each shot goes on screen.
  const {x,y,z,vy,age}=shot,seen={x,y,z,vy,age,vx:shownSpeed(shot)},lane=lanes.get(z);
  if(lane)lane.push(seen);
  else lanes.set(z,[seen]);
 }
 let index=0;
 for(const [z,lane] of lanes){
  let stream=inkStreams[index++];
  if(!stream){
   stream=new InkStream(inkGlow);
   inkStreams.push(stream);
   scene.add(stream.mesh);
  }
  stream.setPalette(friendlyPalette);
  stream.update(lane,cx,cy,width,height,z===depth?muzzle:null);
  stream.mesh.position.z=z;
 }
 for(;index<inkStreams.length;index++)inkStreams[index].mesh.visible=false;
}
/** The ink a level starts with, as each view shows it. */
const coats:T.Group[]=[];
export function clearCoats(){
 for(const view of coats)view.traverse(part=>{
  if(part instanceof T.InstancedMesh)part.dispose();
  if(part instanceof T.Mesh)part.geometry.dispose();
 });
 for(const view of coats)view.removeFromParent();
 coats.length=0;
}
/** Paints the starting ink for all four views, so a turn only has to pick one. */
export function drawCoats(){
 clearCoats();
 for(const [view,{surfaces}] of room.views.entries()){
  const group=new T.Group(),across=new T.Group();
  across.rotation.y=Math.PI/2;group.add(across);
  for(const surface of surfaces)coat(group,surface,['top','bottom','left','right']);
  // The walls that face the camera are the edges of the next view.
  for(const [i,surface] of room.views[(view+1)%4].surfaces.entries())if(i)coat(across,surface,['left','right']);
  across.userData.facing=true;
  group.visible=view===room.view;
  coats.push(group);scene.add(group);
 }
}
export function showCoats(){for(const [view,group] of coats.entries())group.visible=view===room.view;}
/** Gives the starting ink the current ink's material. */
export function restyleCoats(){
 for(const view of coats)view.traverse(part=>{
  if(part instanceof T.Mesh&&part.userData.inkCoat)part.material=activeInkMaterial(coatings[part.userData.inkCoat]!);
 });
}
/** Starting ink is not shown on the side that squarely faces the camera. It closes up as a turn brings that side round. */
export function shapeFacingInk(){
 for(const group of coats[room.view].children){
  const facing=group.userData.facing,across=Math.abs(facing?Math.sin(cameraOrbit):Math.cos(cameraOrbit));
  const open=cameraView==='side'&&!overShoulder()?T.MathUtils.smoothstep(across,.1,.6):1;
  for(const slab of facing?group.children:[group])for(const part of slab.children)if(part.userData.upright){
   part.visible=open>0;part.scale.z=Math.max(.001,open);
  }
 }
}
function coat(parent:T.Group,{block:b,initial,z,depth,glass,ghost,invisible}:Surface,faces:Face[]){
 if(glass||ghost||invisible)return;
 const group=new T.Group();
 group.position.z=z;
 const rounded=inkUniforms.inkFinish.value>=0;
 for(const f of faces){
  const a=initial[f];
  let i=0;
  while(i<a.length){
   if(!a[i]){i++;continue}
   let j=i+1;
   while(j<a.length&&a[j]===a[i])j++;
   const mat=inkMats[a[i]]!,start=i*CELL,len=Math.min((j-i)*CELL,(f==='top'||f==='bottom'?b.w:b.h)-start),mid=start+len/2;
   const horizontal=f==='top'||f==='bottom';
   const x=horizontal?b.x+mid:f==='left'?b.x:b.x+b.w;
   const y=horizontal?(f==='top'?b.y+b.h:b.y):b.y+mid;
   const strip=faceInk(len,depth,f,x,y,rounded?activeInkMaterial(coatings[a[i]]!):mat);
   strip.userData.inkCoat=a[i];strip.userData.upright=!horizontal;
   group.add(strip);
   i=j;
  }
 }
 if(group.children.length)parent.add(group);
}
