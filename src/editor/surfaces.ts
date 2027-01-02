/** Selecting surfaces, and moving, resizing, joining and marking them. */
import * as T from 'three';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {moveSurfaces,resizedSurface,resizeSurface,cloneTexture,planFusion,fuseSurfaces,separateSurfaces,removeSurface,
 snapSurfaceToBlocks} from '../corner-blocks.ts';
import {type Platform,faces,BONUS,unsupporting} from '../maps.ts';
import {bake} from '../bake.ts';
import {NAME,MAP} from './level.ts';
import {ed,deselect,$} from './state.ts';
import {orbit,canvas,scene,aim,ray} from './view.ts';
import {refresh,remember,update,change} from './draft.ts';

function setMode(on:boolean){
 ed.textureSource=undefined;
 ed.surfaces=on;
 ed.selected=[];
 deselect();
 ed.tool='select';
 refresh();
}
$('blocks').onclick=()=>setMode(false);
$('surfaces').onclick=()=>setMode(true);
const inkable=$<HTMLInputElement>('inkable');
const topOnly=$<HTMLInputElement>('top-only');
const elevation=$<HTMLInputElement>('surface-y');
const snap=$<HTMLInputElement>('snap');
const halfSnap=$<HTMLInputElement>('half-snap');
export const gizmo=new TransformControls(orbit,canvas);
export const pivot=new T.Object3D();
export const handles=gizmo.getHelper();
// Only the arrows. The squares between them would be in the way of grabbing the shape itself.
const squares:T.Object3D[]=[];
handles.traverse(part=>{if(['XY','YZ','XZ','XYZ'].includes(part.name))squares.push(part);});
for(const part of squares)part.removeFromParent();
scene.add(pivot,handles);
gizmo.setSize(.65);
gizmo.enabled=false;
gizmo.attach(pivot);
const origin=new T.Vector3();
let moving:T.Mesh|undefined;
const moveOrigins=new Map<T.Mesh,T.Vector3>();
let resize:{axis:0|1|2;face:-1|1;steps:number}|undefined;
function moveSelected(value:number,dx=0,dz=0){
 const box=ed.selected[0];
 if(!box||!ed.surfaces)return;
 const top=Math.round(value*1e6)/1e6;
 elevation.value=String(box[1]);
 if(!Number.isFinite(top)||(!dx&&!dz&&top===box[1]))return;
 const before=JSON.stringify(ed.drawing);
 const moved=moveSurfaces(ed.drawing,ed.selected,top-box[1],NAME,dx,dz);
 $('status').textContent='';
 remember(before);
 ed.selected=moved;
 update();
 return true;
}
elevation.onchange=()=>moveSelected(elevation.valueAsNumber);
$('lower').onclick=()=>moveSelected(ed.selected[0][1]-.1);
$('raise').onclick=()=>moveSelected(ed.selected[0][1]+.1);
gizmo.addEventListener('mouseDown',()=>{
 moving=ed.picks.find(mesh=>mesh.userData.box===ed.selected[0]);
 origin.copy(pivot.position);
 resize=undefined;
 const axis=gizmo.axis==='X'?0:gizmo.axis==='Y'?1:gizmo.axis==='Z'?2:undefined;
 if(axis===undefined)return;
 // TransformControls uses the same axis name for the two opposing arrows.
 const {pointStart}=gizmo as TransformControls&{pointStart:T.Vector3};
 resize={axis,face:pointStart.getComponent(axis)<0?-1:1,steps:0};
});
gizmo.addEventListener('objectChange',()=>{
 if(!moving||!resize)return;
 const {axis,face}=resize;
 resize.steps=Math.round(face*(pivot.position.getComponent(axis)-origin.getComponent(axis)));
 const box=ed.selected[0];
 const next=resizedSurface(box,axis,face,resize.steps)??box;
 moving.scale.set(next[2],next[3],next[7]??6);
 moving.position.set(next[0]+next[2]/2,next[1]-next[3]/2,next[6]??0);
 elevation.value=String(next[1]);
});
gizmo.addEventListener('mouseUp',()=>{
 if(!moving)return;
 moving=undefined;
 pivot.position.copy(origin);
 const before=JSON.stringify(ed.drawing);
 const next=resize?.steps&&resizeSurface(ed.drawing,ed.selected[0],resize.axis,resize.face,resize.steps);
 if(next){
  remember(before);
  ed.selected=[next];
  $('status').textContent='';
  update();
 }else{
  if(resize&&resize.steps>0)$('status').textContent='Extrusion needs empty grid cells within the level.';
  refresh();
 }
});
/** What is selected, being dragged by hand from where it was grabbed. */
export let sliding:{from:T.Vector3;plane:T.Plane;delta:T.Vector3;/** Which ways it goes. */along:boolean;up:boolean}|undefined;
/** The selected shape under the pointer, if that is what is in front. */
function selectedAt(x:number,y:number){
 if(!ed.surfaces||!ed.selected.length)return;
 aim(x,y);
 const hit=ray.intersectObjects(ed.picks,false)[0];
 return hit&&ed.selected.includes(hit.object.userData.box)?hit:undefined;
}
export const overSelected=(x:number,y:number)=>!!selectedAt(x,y);
/** Takes hold of the selected shapes. They slide along the floor, or go up and down with `lift`. Seen level from a side they do both. */
export function grabSurface(x:number,y:number,lift:boolean){
 const hit=selectedAt(x,y);
 if(!hit)return false;
 const facing=ray.ray.direction.clone(),level=ed.flat||Math.abs(facing.y)<.05;
 // From straight above there is no up and down to see.
 const upright=level||lift&&Math.abs(facing.y)<.95;
 facing.y=0;
 moveOrigins.clear();
 for(const mesh of ed.picks)if(ed.selected.includes(mesh.userData.box))moveOrigins.set(mesh,mesh.position.clone());
 const plane=new T.Plane().setFromNormalAndCoplanarPoint(upright?facing.normalize():new T.Vector3(0,1,0),hit.point);
 sliding={from:hit.point.clone(),plane,delta:new T.Vector3(),along:level||!upright,up:upright};
 return true;
}
export function slideSurface(x:number,y:number){
 const {from,plane,delta,along,up}=sliding!;
 aim(x,y);
 const at=ray.ray.intersectPlane(plane,new T.Vector3());
 if(!at)return;
 delta.copy(at).sub(from);
 if(!along)delta.x=delta.z=0;
 if(!up)delta.y=0;
 const step=halfSnap.checked?.5:1,top=ed.selected[0][1];
 delta.x=Math.round(delta.x/step)*step;delta.z=Math.round(delta.z/step)*step;
 if(snap.checked&&delta.y)delta.y=Math.round((top+delta.y)/step)*step-top;
 for(const [mesh,start] of moveOrigins)mesh.position.copy(start).add(delta);
 handles.visible=!delta.lengthSq()&&gizmo.enabled;
 elevation.value=String(Math.round((top+delta.y)*1e6)/1e6);
}
/** Lets go, and returns whether anything moved. */
export function dropSurface(){
 const {delta}=sliding!;
 sliding=undefined;moveOrigins.clear();
 if(!delta.lengthSq())return false;
 if(!moveSelected(ed.selected[0][1]+delta.y,delta.x,delta.z))refresh();
 return true;
}
export function showSelection(){
 $('selection').hidden=!ed.selected.length;
 const clone=$<HTMLButtonElement>('clone-texture');
 clone.hidden=!ed.surfaces;
 clone.disabled=ed.selected.some(p=>unsupporting(p[4])||p[4]==='invisible');
 clone.textContent=ed.textureSource?'Cancel clone':'Clone texture';
 const buildings=new Set(ed.selected.map(p=>ed.surfaces&&p[8]?.building||p));
 const mesh=ed.surfaces&&!ed.flat&&ed.selected.length===1?ed.picks.find(m=>m.userData.box===ed.selected[0]):undefined;
 // Doors and labels look after the arrows themselves, and redraw in the middle of a drag.
 if(ed.picked?.kind!=='gate'&&ed.marker?.kind!=='label')gizmo.enabled=handles.visible=!!mesh&&!ed.textureSource;
 if(mesh)pivot.position.copy(mesh.position);
 if(!ed.selected.length)return;
 $('delete-selection').textContent=ed.surfaces||ed.selected.some(p=>ed.drawing.keep?.fixed?.includes(p))?'Delete surface':'Delete block';
 const box=ed.selected[0];
 $('snap-surface').hidden=!ed.surfaces||ed.selected.length!==1||!ed.drawing.keep?.fixed?.includes(box);
 $('selected').textContent=buildings.size+' selected';
 $('elevation').hidden=!ed.surfaces||buildings.size!==1;
 $<HTMLButtonElement>('combine').disabled=!ed.surfaces||ed.selected.length<2;
 elevation.value=String(box[1]);
 // A thin ledge has one height.
 gizmo.showY=Number.isInteger(box[3])||!!ed.drawing.keep?.fixed?.includes(box);
 topOnly.disabled=ed.selected.some(p=>unsupporting(p[4]));
 topOnly.checked=ed.selected.every(p=>p[8]?.topOnly);
 topOnly.indeterminate=!topOnly.checked&&ed.selected.some(p=>p[8]?.topOnly);
 inkable.disabled=buildings.size!==1||['glass','background','sealed','invisible'].includes(box[4]??'');
 inkable.checked=!inkable.disabled&&!box[8]?.uninkableFaces?.includes(ed.side);
 $('face').textContent=ed.side[0].toUpperCase()+ed.side.slice(1)+' face inkable';
}
export function selectFace(x:number,y:number,add:boolean){
 aim(x,y);
 const hit=ray.intersectObjects(ed.picks,false)[0];
 if(!hit){ed.textureSource=undefined;ed.selected=[];deselect();refresh();return;}
 const box=hit.object.userData.box as Platform;
 if(ed.textureSource){
  if(box!==ed.textureSource&&!unsupporting(box[4])&&box[4]!=='invisible')copyTexture(ed.textureSource,[box]);
  return;
 }
 deselect();
 const building=box[8]?.building;
 const group=ed.surfaces&&building?ed.picks.map(m=>m.userData.box as Platform).filter(p=>p[8]?.building===building):[box];
 if(add)ed.selected=ed.selected.includes(box)?ed.selected.filter(p=>!group.includes(p)):[...ed.selected,...group];
 else ed.selected=[box,...group.filter(p=>p!==box)];
 ed.side=faces[hit.face!.materialIndex];
 refresh();
}
function copyTexture(source:Platform,targets:Platform[]){
 const before=JSON.stringify(ed.drawing);
 const copied=cloneTexture(ed.drawing,source,targets,MAP<BONUS);
 if(!copied)return;
 ed.textureSource=undefined;
 remember(before);
 ed.selected=copied.slice(1);
 $('status').textContent='Texture copied.';
 update();
}
$('clone-texture').onclick=()=>{
 if(ed.textureSource){ed.textureSource=undefined;$('status').textContent='';}
 else if(ed.selected.length>1)return copyTexture(ed.selected[0],ed.selected.slice(1));
 else{
  ed.textureSource=ed.selected[0];
  $('status').textContent='Click the surface that should match this texture.';
 }
 showSelection();
};
$('combine').onclick=()=>{
 const plan=planFusion(ed.drawing,ed.selected);
 if(!plan.box){$('status').textContent=plan.error;return;}
 const changes=[];
 if(plan.fill)changes.push('Fill the empty space inside the combined box and raise covered markers to its roof.');
 if(plan.different)changes.push('Use the first selected object’s material, collision and ink settings throughout.');
 if(changes.length&&!confirm('Fuse into one solid object?\n'+changes.join('\n')))return;
 const box=plan.box;
 change(()=>{ed.selected=[fuseSurfaces(ed.drawing,ed.selected,box)];});
 $('status').textContent='Fused into one solid object.';
};
$('separate').onclick=()=>{
 change(()=>{
  const result=separateSurfaces(ed.drawing,ed.selected);
  ed.selected=ed.surfaces?result:[];
 });
 $('status').textContent='Marked as separate surfaces.';
};
function editFace(){
 if(!ed.selected.length)return;
 change(()=>{ed.selected[0]=bake(ed.drawing,[ed.selected[0]],{side:ed.side,inkable:inkable.checked})[0];});
 $('status').textContent='Face updated.';
}
inkable.onchange=editFace;
export function deleteSelected(){
 change(()=>{
  for(const box of ed.selected)removeSurface(ed.drawing,box);
  ed.selected=[];
 });
}
$('snap-surface').onclick=()=>{
 const before=JSON.stringify(ed.drawing),next=snapSurfaceToBlocks(ed.drawing,ed.selected[0]);
 if(!next){
  $('status').textContent='The snapped surface overlaps occupied cells or exceeds the size limit.';
  return;
 }
 ed.selected=[next];remember(before);$('status').textContent='';update();
};
$('delete-selection').onclick=deleteSelected;
topOnly.onchange=()=>{
 change(()=>{ed.selected=bake(ed.drawing,ed.selected,undefined,topOnly.checked);});
};
