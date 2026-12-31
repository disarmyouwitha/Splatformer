/** Ink on the level: its materials, and drawing the coats on each block. */
import {RoomInkRender} from '../room-ink';
import {InkRunoff} from '../ink-runoff';
import {faceInk,inkCoatMaterials,activeInkMaterial} from '../ink-coating';
import {inkUniforms,styleInk} from '../ink-finish';
import {InkStream,type MuzzleSplash} from '../ink-stream';
import type {Shot} from '../sim/state';
import * as T from 'three';
import {CELL,type Block,type Face} from '../physics';
import {FRIENDLY_INK,HOSTILE_INK,SALMON_INK,playerInk,type InkPalette} from '../ink-palette';
import {scene,batch} from './stage';
import {cameraOrbit,cameraView,overShoulder} from './camera';
import {room} from '../sim/level';

export const roomInk=new RoomInkRender();
scene.add(roomInk.group,roomInk.rims);
export const runoff=new InkRunoff(scene);
export const friendlyPalette:InkPalette=playerInk;
export const friendlyInkMat=new T.MeshBasicMaterial({color:FRIENDLY_INK.top,toneMapped:false}),
 hostileInkMat=new T.MeshBasicMaterial({color:HOSTILE_INK.top,toneMapped:false});
export const salmonInkMat=new T.MeshBasicMaterial({color:SALMON_INK.top,toneMapped:false});
export const inkMats=[null,...[friendlyInkMat,hostileInkMat,salmonInkMat].map(m=>styleInk(m.clone()))];
export const coatings=[null,...[FRIENDLY_INK,HOSTILE_INK,SALMON_INK].map((palette,i)=>inkCoatMaterials(palette.top,i===0))];
export const paintGroups=new Map<Block,T.Group>();
export const inkGlow={value:0};
const inkStreams:InkStream[]=[];
export function drawInkStreams(shots:readonly Shot[],cx:number,cy:number,width:number,height:number,muzzle:MuzzleSplash|null,depth:number){
 const lanes=new Map<number,Shot[]>();
 if(muzzle)lanes.set(depth,[]);
 for(const shot of shots){
  if(shot.enemy||shot.droplet)continue;
  const lane=lanes.get(shot.z);
  if(lane)lane.push(shot);
  else lanes.set(shot.z,[shot]);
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
export function clearPaint(group:T.Group){
 for(const obj of group.children){
  if(!(obj instanceof T.Mesh))continue;
  if(obj instanceof T.InstancedMesh)obj.dispose();
  if(obj.userData.inkFront){
   const material=obj.material as T.MeshBasicMaterial;
   material.map?.dispose();material.dispose();obj.geometry.dispose();
  }else if(obj.userData.inkCoat)obj.geometry.dispose();
 }
 group.clear();
}
/** Ink a block starts with is not shown on the side that squarely faces the camera. It closes up as a turn brings that side round. */
export function shapeFacingInk(){
 for(const paintGroup of paintGroups.values()){
  const across=Math.abs(paintGroup.userData.verticalOnly?Math.sin(cameraOrbit):Math.cos(cameraOrbit));
  const open=cameraView==='side'&&!overShoulder()?T.MathUtils.smoothstep(across,.1,.6):1;
  for(const coat of paintGroup.children)if(coat.userData.upright){coat.visible=open>0;coat.scale.z=Math.max(.001,open);}
 }
}
export function drawInk(b:Block){
 const g=paintGroups.get(b)!;
 clearPaint(g);
 const faces:Face[]=g.userData.verticalOnly?['left','right']:['top','bottom','left','right'];
 const rounded=inkUniforms.inkFinish.value>=0;
 const ink=room.authoredInk(b)??b.ink;
 for(const f of faces){
  const a=ink[f];
  let i=0;
  while(i<a.length){
   if(!a[i]){i++;continue}
   let j=i+1;
   while(j<a.length&&a[j]===a[i])j++;
   const mat=inkMats[a[i]]!,start=i*CELL,len=Math.min((j-i)*CELL,(f==='top'||f==='bottom'?b.w:b.h)-start),mid=start+len/2;
  const horizontal=f==='top'||f==='bottom';
  const x=horizontal?b.x+mid:f==='left'?b.x:b.x+b.w;
  const y=horizontal?(f==='top'?b.y+b.h:b.y):b.y+mid;
  const coat=faceInk(len,g.userData.depth,f,x,y,rounded?activeInkMaterial(coatings[a[i]]!):mat);
  coat.userData.inkCoat=a[i];coat.userData.upright=!horizontal;
  g.add(coat);
 i=j;}}batch(g);
}
