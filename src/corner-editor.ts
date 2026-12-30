// Block editor for Four Corners. It writes the game's own course data, so playtests run the real runner and ink.
import * as T from 'three';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import './corner-editor.css';
import {faces,panelTexture,type Platform,type SurfaceFace,courses as campaign,drainKinds,type Course,BONUS,type DrainSpawn,type EnemyKind,type EnemySpawn} from './maps.ts';
import {bake} from './bake.ts';
import {areaTheme,chamberPanel} from './chamber-art.ts';
import {cloneCourse,courseProblem,enemyDeck,validCourse} from './level-data.ts';
import {previewCourse,publishCourse,localCourses,saveLocal} from './world.ts';
import {deckAt,roomPlatform} from './room-shape.ts';
import {quarterTurn} from './quarter-turn.ts';
import {FRIENDLY_INK,HOSTILE_INK} from './ink-palette.ts';
import {decodePad,preferredGamepad,type PadInput} from './gamepad.ts';
import {drainSpot} from './room-spots.ts';
import {enemyStats} from './combat-art.ts';
import {monsterDepth,patrolSpan,platformInView,setPatrolEnd,snapHalf,standOn} from './monster-place.ts';
import {addObject,assignTarget,doorHeight,holdKey,moveObject,objectKinds,placedObjects,removeObject,settle,type ObjectKind,
 type Placed} from './placed-objects.ts';
import {fitCanvas} from './fit-canvas.ts';
import {ObjectMarks} from './object-marks.ts';
import {MonsterMarks,patrolMargin,type MonsterHit} from './monster-marks.ts';
import {checkpointColor,drawPreviews,markColors} from './corner-preview.ts';
import {BLOCKS,LIMIT,cellWidth,cellIndex,cubeRoofCenter,blockHeight,cloneTexture,planFusion,fuseSurfaces,separateSurfaces,resizedSurface,resizeSurface,moveSurfaces,removeSurface,restoreBlocks,snapSurfaceToBlocks,fromCourse,keptDrains,keptEnemies,landing,keptProps,spotKey,supported,spotOf,starterDrawing,
 toCourse,type Block,type Drawing,type Spot} from './corner-blocks.ts';

// Every turnable course can be opened; ?level= picks one.
const courses=[...campaign,...localCourses()];
const LEVELS=courses.map((_,index)=>index);
const asked=Number(new URLSearchParams(location.search).get('level')??LEVELS[0]);
const MAP=LEVELS.includes(asked)?asked:LEVELS[0];
const NAME=courses[MAP].name,TITLE=NAME.split('· ')[1]??NAME;
const isLocal=MAP>=campaign.length;
// Keep old browser drafts attached to their local slot when a shared level is added.
const draftSlot=isLocal?MAP-campaign.length+BONUS+1:MAP;
const DRAFT='splatformer.corner-editor.draft.v1'+(MAP===BONUS?'':isLocal||MAP<BONUS?'.'+draftSlot+'.exact':'.shared.'+MAP+'.exact');
// The campaign rooms used to come after the bonus level. Bring drafts along to their new numbers.
if(MAP<BONUS)try{
 const old='splatformer.corner-editor.draft.v1.'+(MAP+BONUS+1)+'.exact',text=localStorage.getItem(old);
 if(text&&!localStorage.getItem(DRAFT)){localStorage.setItem(DRAFT,text);localStorage.removeItem(old);}
}catch{/* start from the saved course */}
const SIDES=['South','East','North','West'];
type Tool=Block|'select'|'spawn'|'checkpoint'|'monster'|'object'|'drain'|'erase';
const MARKERS:readonly Tool[]=['spawn','checkpoint','monster','object','drain'];
const MOST_MONSTERS=60;
const MOST_DRAINS=20,MOST_CHECKPOINTS=3;
/** The brushes that are not blocks. */
const OTHER_TOOLS:Record<Exclude<Tool,Block>,{label:string;help?:string;color?:string}>={
 spawn:{label:'Spawn',help:'Place the player’s starting point'},
 checkpoint:{label:'Checkpoint',help:'Place a checkpoint. The last checkpoint is the exit.'},
 monster:{label:'Monster',help:'Place an enemy on a surface',color:markColors.monster},
 object:{label:'Object',help:'Place an egg, crate, door, or bomb target',color:markColors.object},
 drain:{label:'Sewer drain',help:'drops monsters here after a turn',color:markColors.drain},
 select:{label:'Select',help:'Click a face. Shift-click to add shapes.'},
 erase:{label:'Erase',help:'Remove blocks or whole surfaces, depending on the editor mode'}
};
const BLOCK_KINDS=Object.keys(BLOCKS) as Block[];
const TOOLS:Tool[]=[...BLOCK_KINDS,...Object.keys(OTHER_TOOLS) as (keyof typeof OTHER_TOOLS)[]];
const $=<E extends HTMLElement>(id:string)=>document.getElementById(id) as E;

let drawing:Drawing=starterDrawing();
const unit=()=>cellWidth(drawing);
const cubeBlocks=$<HTMLInputElement>('cube-blocks');
let published='';
let tool:Tool='select',flat=false,view=0,slice=0,cut=99;
const undo:string[]=[],redo:string[]=[];

// ---- scene ----
const canvas=$<HTMLCanvasElement>('screen');
const renderer=new T.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(2,devicePixelRatio));
const scene=new T.Scene();scene.background=new T.Color('#1b2c38');
const sun=new T.DirectionalLight('#ffe9cc',1.8);sun.position.set(12,30,18);
const blocks=new T.Group(),marks=new T.Group();
const monsters=new MonsterMarks(),objects=new ObjectMarks();
scene.add(new T.HemisphereLight('#d5ecff','#3a3550',1.7),sun,blocks,marks,monsters.group,objects.group);
// Grid lines every 4 m, for judging distance.
const showCenter=$<HTMLInputElement>('stage-center');
const centerMarker=new T.Group();
const centerLine=new T.LineBasicMaterial({color:0xffda56,depthTest:false,depthWrite:false,transparent:true});
const cross=new T.LineSegments(new T.BufferGeometry().setFromPoints([
 new T.Vector3(-.6,0,0),new T.Vector3(.6,0,0),
 new T.Vector3(0,-.6,0),new T.Vector3(0,.6,0),
 new T.Vector3(0,0,-.6),new T.Vector3(0,0,.6)
]),centerLine);
const dot=new T.Mesh(new T.SphereGeometry(.09),new T.MeshBasicMaterial({color:0xffda56,depthTest:false,depthWrite:false,transparent:true}));
cross.renderOrder=100;
dot.renderOrder=100;
centerMarker.add(cross,dot);
scene.add(centerMarker);
showCenter.onchange=()=>updateStageCenter(toCourse(drawing));

function updateStageCenter(course:Course){
 const output=$('center-coordinates');
 centerMarker.visible=showCenter.checked&&course.platforms.length>0;
 output.textContent='';
 if(!centerMarker.visible)return;
 // Level Center uses the bounds of every platform, including the hidden floor.
 const bounds=new T.Box3();
 for(const [index] of course.platforms.entries()){
  const {x,y,z,width,height,depth}=roomPlatform(course,index);
  const half=new T.Vector3(width,height,depth).multiplyScalar(.5);
  const middle=new T.Vector3(x,y,z);
  bounds.expandByPoint(middle.clone().sub(half));
  bounds.expandByPoint(middle.add(half));
 }
 bounds.getCenter(centerMarker.position);
 const [x,y,z]=centerMarker.position.toArray().map(n=>Number(n.toFixed(3)));
 output.textContent='X '+x+' · Y '+y+' · Z '+z;
}

const grid=new T.GridHelper(160,40,'#5d8b90','#4a7480');scene.add(grid);
const orbit=new T.PerspectiveCamera(40,1,.1,900),ortho=new T.OrthographicCamera(-1,1,1,-1,.1,900);
const target=new T.Vector3(0,4,0);
const orbitScale=2*Math.tan(T.MathUtils.degToRad(orbit.fov/2));
let orthographicOrbit=false;
const activeCamera=()=>flat||orthographicOrbit?ortho:orbit;
let yaw=.65,pitch=.6,distance=62,zoom=30;
/** Which way the camera looks, in 3D or from the side being edited. */
const heading=()=>flat?view*Math.PI/2:yaw;
function tiltTo(next:number){pitch=T.MathUtils.clamp(next,-.1,1.5);}
function zoomBy(factor:number){
 if(flat)zoom=T.MathUtils.clamp(zoom*factor,8,140);
 else distance=T.MathUtils.clamp(distance*factor,10,260);
}
const cube=new T.BoxGeometry(1,1,1),edgeGeometry=new T.EdgesGeometry(cube);
const edgeLook=new T.LineBasicMaterial({color:'#101820',transparent:true,opacity:.4});
const solid=(color:T.ColorRepresentation,
 opacity=1)=>new T.MeshStandardMaterial({color,roughness:.9,transparent:opacity<1,opacity,depthWrite:opacity===1});
const looks=Object.fromEntries(BLOCK_KINDS.map(t=>[t,
 solid(BLOCKS[t].color,t==='glass'?.3:t==='ghost'?.25:1)])) as unknown as Record<Block,T.Material>;
const friendly=solid(FRIENDLY_INK.top),hostile=solid(HOSTILE_INK.top);
const cursor=new T.LineSegments(edgeGeometry,new T.LineBasicMaterial({color:'#ffffff',depthTest:false}));
cursor.renderOrder=5;cursor.visible=false;scene.add(cursor);

const centre=([i,j,k]:Spot,t:Block)=>new T.Vector3(unit()*i,j+1-blockHeight(t)/2,unit()*k);
let picks:T.Mesh[]=[];
let selected:Platform[]=[];
let textureSource:Platform|undefined;
const texturePreviews=new Map<number,T.Material>();
function previewTexture(index:number){
 let material=texturePreviews.get(index);
 if(!material){
  material=chamberPanel(index,3.7,3.15,index<0,areaTheme(MAP));
  texturePreviews.set(index,material);
 }
 return material;
}
let surfaces=true;
function setMode(on:boolean){
 textureSource=undefined;
 surfaces=on;
 selected=[];
 deselect();
 tool='select';
 refresh();
}
$('blocks').onclick=()=>setMode(false);
$('surfaces').onclick=()=>setMode(true);
$('add-block').onclick=()=>{tool='stone';refresh();};
let side:SurfaceFace='top';
const topLook=new T.MeshBasicMaterial({color:'#fbe28d'});
const highlight=new T.MeshBasicMaterial({color:'#64f6e0',transparent:true,opacity:.65,depthWrite:false});
const sealedLook=new T.MeshBasicMaterial({color:'#f9ac68',transparent:true,opacity:.55,depthWrite:false});
const inkable=$<HTMLInputElement>('inkable');
const topOnly=$<HTMLInputElement>('top-only');
const elevation=$<HTMLInputElement>('surface-y');
const snap=$<HTMLInputElement>('snap');
const halfSnap=$<HTMLInputElement>('half-snap');
const extrude=$<HTMLInputElement>('extrude');
extrude.onchange=()=>showSelection();
const gizmo=new TransformControls(orbit,canvas);
const pivot=new T.Object3D();
const handles=gizmo.getHelper();
scene.add(pivot,handles);
gizmo.setSize(.65);
gizmo.enabled=false;
gizmo.attach(pivot);
const origin=new T.Vector3();
let moving:T.Mesh|undefined;
const moveOrigins=new Map<T.Mesh,T.Vector3>();
let resize:{axis:0|1|2;face:-1|1;steps:number}|undefined;
function moveSelected(value:number,dx=0,dz=0){
 const box=selected[0];
 if(!box||!surfaces)return;
 const top=Math.round(value*1e6)/1e6;
 elevation.value=String(box[1]);
 if(!Number.isFinite(top)||(!dx&&!dz&&top===box[1]))return;
 const before=JSON.stringify(drawing);
 const moved=moveSurfaces(drawing,selected,top-box[1],NAME,dx,dz);
 $('status').textContent='';
 remember(before);
 selected=moved;
 update();
 return true;
}
elevation.onchange=()=>moveSelected(elevation.valueAsNumber);
$('lower').onclick=()=>moveSelected(selected[0][1]-.1);
$('raise').onclick=()=>moveSelected(selected[0][1]+.1);
gizmo.addEventListener('mouseDown',()=>{
 moving=picks.find(mesh=>mesh.userData.box===selected[0]);
 moveOrigins.clear();
 for(const mesh of picks)if(selected.includes(mesh.userData.box))moveOrigins.set(mesh,mesh.position.clone());
 origin.copy(pivot.position);
 resize=undefined;
 if(!extrude.checked)return;
 const axis=gizmo.axis==='X'?0:gizmo.axis==='Y'?1:gizmo.axis==='Z'?2:undefined;
 if(axis===undefined)return;
 // TransformControls uses the same axis name for the two opposing arrows.
 const {pointStart}=gizmo as TransformControls&{pointStart:T.Vector3};
 resize={axis,face:pointStart.getComponent(axis)<0?-1:1,steps:0};
});
gizmo.addEventListener('objectChange',()=>{
 if(!moving)return;
 const delta=pivot.position.clone().sub(origin);
 if(extrude.checked){
  if(!resize)return;
  const {axis,face}=resize;
  const increment=axis===1?1:unit();
  resize.steps=Math.round(face*delta.getComponent(axis)/increment);
  const box=selected[0];
  const next=resizedSurface(box,axis,face,resize.steps,unit())??box;
  moving.scale.set(next[2],next[3],next[7]??6);
  moving.position.set(next[0]+next[2]/2,next[1]-next[3]/2,next[6]??0);
  elevation.value=String(next[1]);
  return;
 }
 // Free height never changes the horizontal lanes.
 const horizontalStep=halfSnap.checked?unit()/2:unit();
 delta.x=Math.round(delta.x/horizontalStep)*horizontalStep;
 delta.z=Math.round(delta.z/horizontalStep)*horizontalStep;
 if(snap.checked&&gizmo.axis?.includes('Y')){
  const top=selected[0][1];
  const verticalStep=halfSnap.checked?.5:1;
  delta.y=Math.round((top+delta.y)/verticalStep)*verticalStep-top;
 }
 for(const [mesh,start] of moveOrigins)mesh.position.copy(start).add(delta);
 elevation.value=String(Math.round((selected[0][1]+delta.y)*1e6)/1e6);
});
gizmo.addEventListener('mouseUp',()=>{
 if(!moving)return;
 const delta=moving.position.clone().sub(origin);
 moving=undefined;
 moveOrigins.clear();
 pivot.position.copy(origin);
 if(extrude.checked){
  const before=JSON.stringify(drawing);
  const next=resize?.steps&&resizeSurface(drawing,selected[0],resize.axis,resize.face,resize.steps);
  if(next){
   remember(before);
   selected=[next];
   $('status').textContent='';
   update();
  }else{
   if(resize&&resize.steps>0)$('status').textContent='Extrusion needs empty grid cells within the level.';
   refresh();
  }
  return;
 }
 if(!moveSelected(selected[0][1]+delta.y,delta.x,delta.z))build();
});
function showSelection(){
 $('selection').hidden=!selected.length;
 const clone=$<HTMLButtonElement>('clone-texture');
 clone.hidden=!surfaces;
 clone.disabled=selected.some(p=>p[4]==='glass'||p[4]==='invisible');
 clone.textContent=textureSource?'Cancel clone':'Clone texture';
 const buildings=new Set(selected.map(p=>surfaces&&p[8]?.building||p));
 const mesh=surfaces&&!flat&&buildings.size===1?picks.find(m=>m.userData.box===selected[0]):undefined;
 gizmo.enabled=handles.visible=!!mesh&&!textureSource;
 if(mesh)pivot.position.copy(mesh.position);
 if(!selected.length)return;
 $('delete-selection').textContent=surfaces||selected.some(p=>drawing.keep?.fixed?.includes(p))?'Delete surface':'Delete block';
 const box=selected[0];
 $('snap-surface').hidden=!surfaces||selected.length!==1||!drawing.keep?.fixed?.includes(box);
 $('selected').textContent=buildings.size+' selected';
 $('elevation').hidden=!surfaces||buildings.size!==1;
 $<HTMLButtonElement>('combine').disabled=!surfaces||selected.length<2;
 elevation.value=String(box[1]);
 extrude.disabled=!mesh||selected.length!==1;
 if(extrude.disabled)extrude.checked=false;
 snap.disabled=halfSnap.disabled=extrude.checked;
 gizmo.showY=!extrude.checked||Number.isInteger(box[3])||!!drawing.keep?.fixed?.includes(box);
 topOnly.disabled=selected.some(p=>p[4]==='glass');
 topOnly.checked=selected.every(p=>p[8]?.topOnly);
 topOnly.indeterminate=!topOnly.checked&&selected.some(p=>p[8]?.topOnly);
 inkable.disabled=buildings.size!==1||['glass','sealed','invisible'].includes(box[4]??'');
 inkable.checked=!inkable.disabled&&!box[8]?.uninkableFaces?.includes(side);
 $('face').textContent=side[0].toUpperCase()+side.slice(1)+' face inkable';
}
function selectFace(x:number,y:number,add:boolean){
 aim(x,y);
 const hit=ray.intersectObjects(picks,false)[0];
 if(!hit){textureSource=undefined;selected=[];refresh();return;}
 const box=hit.object.userData.box as Platform;
 if(textureSource){
  if(box!==textureSource&&box[4]!=='glass'&&box[4]!=='invisible')copyTexture(textureSource,[box]);
  return;
 }
 deselect();
 const building=box[8]?.building;
 const group=surfaces&&building?picks.map(m=>m.userData.box as Platform).filter(p=>p[8]?.building===building):[box];
 if(add)selected=selected.includes(box)?selected.filter(p=>!group.includes(p)):[...selected,...group];
 else selected=[box,...group.filter(p=>p!==box)];
 side=faces[hit.face!.materialIndex];
 refresh();
}
function copyTexture(source:Platform,targets:Platform[]){
 const before=JSON.stringify(drawing);
 const copied=cloneTexture(drawing,source,targets,MAP<BONUS);
 if(!copied)return;
 textureSource=undefined;
 remember(before);
 selected=copied.slice(1);
 $('status').textContent='Texture copied.';
 update();
}
$('clone-texture').onclick=()=>{
 if(textureSource){textureSource=undefined;$('status').textContent='';}
 else if(selected.length>1)return copyTexture(selected[0],selected.slice(1));
 else{
  textureSource=selected[0];
  $('status').textContent='Click the surface that should match this texture.';
 }
 showSelection();
};
$('combine').onclick=()=>{
 const plan=planFusion(drawing,selected);
 if(!plan.box){$('status').textContent=plan.error;return;}
 const changes=[];
 if(plan.fill)changes.push('Fill the empty space inside the combined box and raise covered markers to its roof.');
 if(plan.different)changes.push('Use the first selected object’s material, collision and ink settings throughout.');
 if(changes.length&&!confirm('Fuse into one solid object?\n'+changes.join('\n')))return;
 const box=plan.box;
 change(()=>{selected=[fuseSurfaces(drawing,selected,box)];});
 $('status').textContent='Fused into one solid object.';
};
$('separate').onclick=()=>{
 change(()=>{
  const result=separateSurfaces(drawing,selected);
  selected=surfaces?result:[];
 });
 $('status').textContent='Marked as separate surfaces.';
};
function editFace(){
 if(!selected.length)return;
 change(()=>{selected[0]=bake(drawing,[selected[0]],{side,inkable:inkable.checked})[0];});
 $('status').textContent='Face updated.';
}
inkable.onchange=editFace;
function deleteSelected(){
 change(()=>{
  for(const box of selected)removeSurface(drawing,box);
  selected=[];
 });
}
$('snap-surface').onclick=()=>{
 const before=JSON.stringify(drawing),next=snapSurfaceToBlocks(drawing,selected[0]);
 if(!next){
  $('status').textContent='The snapped surface overlaps occupied cells or exceeds the size limit.';
  return;
 }
 selected=[next];remember(before);$('status').textContent='';update();
};
$('delete-selection').onclick=deleteSelected;
topOnly.onchange=()=>{
 change(()=>{selected=bake(drawing,selected,undefined,topOnly.checked);});
};
/** A block or platform on screen, which the pointer can find. */
function addSolid(type:Block,at:T.Vector3,size:[number,number,number]){
 const mesh=new T.Mesh<T.BoxGeometry,T.Material|T.Material[]>(cube,looks[type]);
 mesh.position.copy(at);mesh.scale.set(...size);
 mesh.add(new T.LineSegments(edgeGeometry,edgeLook));
 blocks.add(mesh);picks.push(mesh);
 return mesh;
}
function cellBox([i,j,k]:Spot,type:Block):Platform{
 return [(i-.5)*unit(),j+1,unit(),blockHeight(type),BLOCKS[type].coat,null,k*unit(),unit()];
}
function build(){
 blocks.clear();marks.clear();picks=[];
 const course=toCourse(drawing);
 updateStageCenter(course);
 $('blocks').setAttribute('aria-pressed',String(!surfaces));
 $('surfaces').setAttribute('aria-pressed',String(surfaces));
 $('add-block').hidden=!surfaces;
 if(tool!=='select')selected=[];
 if(!selected.length)textureSource=undefined;
 if(!surfaces)for(const [key,type] of Object.entries(drawing.cells)){
  const spot=spotOf(key);
  if(spot[1]>cut&&!flat)continue;
  const mesh=addSolid(type,centre(spot,type),[unit(),blockHeight(type),unit()]);
  mesh.userData.spot=spot;
  const box=cellBox(spot,type);
  if(drawing.settings?.[key])box[8]=drawing.settings[key];
  mesh.userData.box=box;
  // In a flat view, shrink everything off the depth being edited.
  if(flat&&depthOf(spot)!==slice)mesh.scale.multiplyScalar(.7);
  mesh.updateMatrixWorld();
  if(tool!=='select')showCoat(spot,type);
 }
 const shapes=surfaces?course.platforms.slice(course.ghostFloor?1:0):drawing.keep?.fixed??[];
 for(const box of shapes){
  const [left,top,width,height,coat,,z,depth]=box;
  const type=BLOCK_KINDS.find(t=>BLOCKS[t].coat===(coat??null)&&(!BLOCKS[t].thin||BLOCKS[t].thin===height))??'stone';
  const mesh=addSolid(type,new T.Vector3(left+width/2,top-height/2,z??0),[width,height,depth??6]);
  if(!surfaces||drawing.keep?.fixed?.includes(box))mesh.userData.piece=drawing.keep?.fixed?.indexOf(box);
  mesh.userData.box=box;
  if(surfaces&&coat!=='glass'&&coat!=='invisible'){
   mesh.material=previewTexture(panelTexture(box,course.platforms.indexOf(box),MAP<BONUS));
  }
  mesh.updateMatrixWorld();
 }
 if(selected.length){
  const boxes=picks.map(mesh=>mesh.userData.box as Platform);
  selected=selected.flatMap(old=>{
   const box=boxes.find(p=>p===old||JSON.stringify(p)===JSON.stringify(old)||
    p[8]?.building===old[8]?.building&&p.slice(0,8).every((n,i)=>n===old[i]));
   return box?[box]:[];
  });
 }
 for(const mesh of picks){
  const box=mesh.userData.box as Platform;
  const base=mesh.material as T.Material;
  const height=box[3];
  const marked=selected.includes(box);
  if(box[8]?.topOnly){
   const rim=new T.Mesh(cube,topLook);
   rim.scale.set(1.01,.035/height,1.01);
   rim.position.y=.5;
   mesh.add(rim);
  }
  if(marked||box[8]?.uninkableFaces?.length){
   mesh.material=faces.map(face=>marked&&(box!==selected[0]||side===face)?highlight:
    box[8]?.uninkableFaces?.includes(face)?sealedLook:base);
  }
  mesh.updateMatrixWorld();
 }
 if(supported(drawing,drawing.spawn))showFlag(drawing.spawn,markColors.spawn,1.3);
 drawing.checkpoints.forEach((spot,n)=>showFlag(spot,checkpointColor(drawing,n),1.7));
 showSelection();
 for(const drain of course.drains??[])showDrain(course,drain);
 showMonsters(course);showObjects(course);
 grid.visible=!flat;
}
/** The ink a block starts with, on the faces that no other block covers. */
function showCoat([i,j,k]:Spot,type:Block){
 if(type!=='floor'&&type!=='hostile'&&type!=='wall')return;
 const strip=(x:number,y:number,z:number,w:number,h:number,d:number)=>{
  const mesh=new T.Mesh(cube,type==='hostile'?hostile:friendly);
  mesh.position.set(x,y,z);mesh.scale.set(w,h,d);blocks.add(mesh);
 };
 const x=unit()*i,z=unit()*k;
 if(!drawing.cells[spotKey([i,j+1,k])])strip(x,j+1.02,z,unit()*.98,.08,unit()*.98);
 if(type==='hostile')return;
 for(const [di,dk] of [[1,0],[-1,0],[0,1],[0,-1]])
  if(!drawing.cells[spotKey([i+di,j,k+dk])])strip(x+di*(unit()/2+.02),j+.5,z+dk*(unit()/2+.02),di?.08:unit()*.9,.98,dk?.08:unit()*.9);
}
function showFlag([i,j,k]:Spot,color:string,height:number){
 const flag=new T.Mesh(new T.ConeGeometry(.55,height,5),new T.MeshBasicMaterial({color}));
 flag.position.set(unit()*i,j+1+height/2,unit()*k);marks.add(flag);
}
/** Drains hang where the game puts them, with a line down to the landing spot. */
function showDrain(course:Course,drain:NonNullable<Course['drains']>[number]){
 const {x,y,z}=drain,{mouth}=drainSpot(course,drain),look=new T.MeshBasicMaterial({color:markColors.drain});
 const pipe=new T.Mesh(new T.CylinderGeometry(.75,.75,1.1,16),look);
 const line=new T.Mesh(cube,look);
 const pad=new T.Mesh(new T.CylinderGeometry(.6,.6,.08,16),look);
 pipe.position.set(x,mouth+.55,z);
 line.position.set(x,(mouth+y)/2,z);line.scale.set(.07,mouth-y,.07);
 pad.position.set(x,y+.1,z);
 if(course.blockSize===1){pipe.scale.set(.56,1,.56);pad.scale.set(.8,1,.8);}
 marks.add(pipe,line,pad);
}

// ---- course ----
function problem(course:Course){
 if(!supported(drawing,drawing.spawn))return 'Place the spawn on a block.';
 if(drawing.checkpoints.some(spot=>!supported(drawing,spot)))return 'A checkpoint has lost its block.';
 if(course.platforms.length>LIMIT.platforms)return `Too many separate shapes (${course.platforms.length} of ${LIMIT.platforms}). Join blocks of the same kind.`;
 return courseProblem(course);
}
const several=(count:number,name:string)=>count?`${count} ${name}${count>1?'s':''}`:'';
function lostMarkers(){
 const {keep}=drawing,{eggs=[],crates=[],gate}=keptProps(drawing);
 const monsters=(keep?.enemies.length??0)-keptEnemies(drawing).length;
 const props=(keep?.eggs?.length??0)+(keep?.crates?.length??0)+(keep?.gate?1:0)-eggs.length-crates.length-(gate?1:0);
 const drains=(drawing.drains?.length??0)-keptDrains(drawing).length;
 const lost=[several(drains,'drain'),several(monsters,'monster'),several(props,'prop')].filter(Boolean).join(' and ');
 return lost?` · ${lost} without a block will be removed on save`:'';
}
function refresh(){
 build();
 const pictures=[0,1,2,3].map(v=>$<HTMLCanvasElement>('preview'+v));
 drawPreviews(pictures,drawing);
 pictures.forEach((picture,v)=>picture.classList.toggle('on',flat&&v===view));
 cubeBlocks.checked=drawing.blockSize===1;
 const course=toCourse(drawing),wrong=problem(course);
 $('report').textContent=wrong
  ??`Ready · ${Object.keys(drawing.cells).length} blocks make ${course.platforms.length} of ${LIMIT.platforms} platforms · ${drawing.checkpoints.length} of 3 checkpoints`+lostMarkers();
 $('report').classList.toggle('bad',!!wrong);
 $<HTMLButtonElement>('play').disabled=$<HTMLButtonElement>('save-as').disabled=$<HTMLButtonElement>('save').disabled=!!wrong;
 for(const kind of ['drain','monster','object'])$(kind+'-options').hidden=tool!==kind;
 $('mode').textContent=flat?`Flat ${SIDES[view]} view · depth ${slice} ([ and ] to move)`:'Free 3D view';
 for(const b of Array.from($('tools').children))b.classList.toggle('on',(b as HTMLElement).dataset.tool===tool);
}
const discard=$<HTMLButtonElement>('discard');
let draftText:string|null=null;
function keep(){
 draftText=JSON.stringify(drawing);
 discard.hidden=false;
 if($('status').textContent==='Restored your unsaved drawing.')$('status').textContent='';
 try{localStorage.setItem(DRAFT,draftText);}catch{/* export still works */}
}
function clearDraft(expected:string|null){
 if(localStorage.getItem(DRAFT)!==expected)throw new Error('The draft changed in another tab. Reload to check it.');
 localStorage.removeItem(DRAFT);
 draftText=null;
 discard.hidden=true;
}
/** Something to go back to with undo. */
function remember(before=JSON.stringify(drawing)){
 undo.push(before);if(undo.length>200)undo.shift();
 redo.length=0;
}
/** Save the draft and show it. */
function update(){keep();refresh();}
/** An edit that undo can take back. */
function change(edit:()=>void){remember();edit();update();}
function step(from:string[],to:string[]){
 const text=from.pop();if(!text)return;
 selected=[];
 to.push(JSON.stringify(drawing));
 const depth=slice*unit();
 drawing=JSON.parse(text);slice=cellIndex(depth,unit());update();
}

// ---- monsters: drag one to move it, drag its arrows to set how far it patrols ----
let chosen=-1;
function deselect(){chosen=-1;picked=undefined;}
/** Whether a block is in front of something the pointer is on. Flat views show everything. */
const covered=(distance:number)=>!flat&&(ray.intersectObjects(picks,false)[0]?.distance??Infinity)<distance;
const placedMonsters=()=>drawing.keep?.enemies??[];
/** A drawing made from scratch gets a place to keep its monsters. */
function monsterList(){
 if(!drawing.keep){
  const {name,start,puzzles}=toCourse(drawing,NAME);
  drawing.keep={name,start,puzzles,enemies:[]};
 }
 return drawing.keep.enemies;
}
function showMonsters(course=toCourse(drawing)){
 const list=placedMonsters();
 if(!list[chosen])chosen=-1;
 monsters.show(list.map((enemy,index)=>{
  const held=enemyDeck(course,enemy)>=0;
  return {enemy,held,z:held?monsterDepth(course,enemy):enemy.z??0,span:patrolSpan(course,enemy,patrolMargin(enemy.kind)),
   chosen:index===chosen};
 }),flat&&view%2===1);
 const enemy=list[chosen];
 $('monster-panel').hidden=!enemy;
 if(!enemy)return;
 const {left,right}=patrolSpan(course,enemy,patrolMargin(enemy.kind)),far=(n:number)=>Math.round(n*10)/10+' m';
 $('monster-name').textContent=enemyStats[enemy.kind].name;
 $('monster-range').textContent=enemyDeck(course,enemy)<0?'Nothing to stand on. Drag it to a platform, or it goes when you save.':
  right-left<.05?'Stands still. Drag an arrow to give it a patrol.':`Patrols ${far(enemy.x-left)} left and ${far(right-enemy.x)} right.`;
}
function monsterAt(x:number,y:number):MonsterHit|undefined{
 aim(x,y);
 const hit=monsters.pick(ray);
 // An arrow can be grabbed through a wall, but not the monster.
 return hit&&!hit.side&&covered(hit.distance)?undefined:hit;
}
function removeMonster(index:number){
 change(()=>{
  const kept=drawing.keep!;
  kept.enemies=kept.enemies.filter((_,i)=>i!==index);
  // Checkpoints name their guard by number.
  kept.puzzles=kept.puzzles.map(({guard,...goal})=>guard===undefined||guard===index?goal:{...goal,guard:guard>index?guard-1:guard});
  chosen=-1;
 });
}
/** Put a changed monster in the place of the chosen one. */
function replaceChosen(next:EnemySpawn){
 drawing.keep!.enemies=placedMonsters().map((old,i)=>i===chosen?next:old);
}
let hauling:{course:Course;enemy:EnemySpawn;side?:'left'|'right';grip:number;moved:boolean;before:string}|undefined;
/** Where the pointer is along the patrol of a monster. */
function alongPatrol(enemy:EnemySpawn,z:number){
 if(flat)return quarterTurn(ray.ray.origin.x,ray.ray.origin.z,view).x*(view===2?-1:1);
 const on=new T.Vector3();
 ray.ray.distanceSqToSegment(new T.Vector3(-400,enemy.y,z),new T.Vector3(400,enemy.y,z),undefined,on);
 return on.x;
}
function grabMonster(hit:MonsterHit){
 chosen=hit.index;picked=undefined;showObjects();
 const course=toCourse(drawing),enemy=placedMonsters()[chosen];
 const span=patrolSpan(course,enemy,patrolMargin(enemy.kind));
 hauling={course,enemy,side:hit.side,grip:hit.side?span[hit.side]-alongPatrol(enemy,monsterDepth(course,enemy)):0,moved:false,
  before:JSON.stringify(drawing)};
 showMonsters(course);
}
function snapOnDeck(course:Course,index:number,x:number,z:number){
 if(index<0)return;
 const at=course.blockSize===1?cubeRoofCenter(course,index,x,z):{x:snapHalf(x),z:snapHalf(z)};
 if(at)return {index,...at};
}
/** The platform the pointer means, and where on it, for something being dragged from a spot. Call aim() first. */
function deckUnder(course:Course,from:{x:number;y:number},depth:number,now:number):{index:number;x:number;z:number}|undefined{
 if(flat){
  const {origin}=ray.ray,u=quarterTurn(origin.x,origin.z,view).x,here=quarterTurn(from.x,depth,view);
  const index=platformInView(course,u,origin.y-.8,view,here.z);
  const at=quarterTurn(course.blockSize===1?u:snapHalf(u),here.z,(4-view)%4);
  return course.blockSize===1?snapOnDeck(course,index,at.x,at.z):index<0?undefined:{index,x:at.x,z:at.z};
 }
 const hit=ray.intersectObjects(picks,false)[0];
 let index=-1,at:T.Vector3|undefined=hit?.point;
 if(hit){
  // Any side of a platform or tower leads to the top above the pointer.
  const inside=hit.point.clone().addScaledVector(hit.face!.normal,-.05);
  for(const [i,[left,top,width,,coat,,z,depth]] of course.platforms.entries()){
   if((i===0&&course.ghostFloor)||coat==='glass'||top<inside.y-.1)continue;
   if(inside.x<left||inside.x>left+width||Math.abs(inside.z-(z??0))>(depth??6)/2)continue;
   if(index<0||top<course.platforms[index][1])index=i;
  }
 }
 if(index<0){
  // Past the edge, slide along the platform it is on.
  index=now;
  at=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-from.y),new T.Vector3())??undefined;
 }
 return at?snapOnDeck(course,index,at.x,at.z):undefined;
}
function haulMonster(x:number,y:number){
 const {course,enemy,side,grip}=hauling!;
 aim(x,y);
 let next:EnemySpawn|undefined;
 if(side)next=setPatrolEnd(course,enemy,side,snapHalf(alongPatrol(enemy,monsterDepth(course,enemy))+grip),patrolMargin(enemy.kind));
 else{
  const now=placedMonsters()[chosen],at=deckUnder(course,now,monsterDepth(course,now),enemyDeck(course,now));
  if(at)next=standOn(course,enemy,at.index,at.x,at.z);
 }
 if(!next||JSON.stringify(next)===JSON.stringify(placedMonsters()[chosen]))return;
 hauling!.moved=true;
 replaceChosen(next);
 showMonsters(course);
}
function dropMonster(){
 const {moved,before}=hauling!;
 hauling=undefined;
 if(moved){remember(before);update();}
}
/** Give the chosen monster a patrol to both ends of its platform, or none. */
function wholePatrol(whole:boolean){
 const course=toCourse(drawing),margin=patrolMargin(placedMonsters()[chosen].kind);
 let enemy=placedMonsters()[chosen];
 for(const side of ['left','right'] as const)enemy=setPatrolEnd(course,enemy,side,whole?(side==='left'?-1e3:1e3):enemy.x,margin);
 change(()=>replaceChosen(enemy));
}
$('monster-still').onclick=()=>wholePatrol(false);
$('monster-whole').onclick=()=>wholePatrol(true);
$('monster-remove').onclick=()=>removeMonster(chosen);

// ---- objects: crates, eggs, the locked door and bomb targets, dragged like monsters ----
let picked:Placed|undefined,carrying:{course:Course;moved:boolean;before:string}|undefined;
const samePlaced=(a:Placed|undefined,b:Placed)=>a?.kind===b.kind&&a.index===b.index;
const objectDepth=(course:Course,at:{x:number;y:number;z?:number})=>at.z??roomPlatform(course,Math.max(0,deckAt(course,at.x,at.y))).z;
const pickedPlace=()=>placedObjects(drawing.keep).find(o=>samePlaced(picked,o));
function showObjects(course=toCourse(drawing)){
 const list=placedObjects(drawing.keep).filter(o=>o.kind!=='target'||o.index<drawing.checkpoints.length);
 if(!list.some(o=>samePlaced(picked,o)))picked=undefined;
 objects.show(list.map(o=>({...o,z:objectDepth(course,o),held:deckAt(course,o.x,o.y,o.z)>=0,chosen:samePlaced(picked,o)})),drawing.keep);
 $('object-panel').hidden=!picked;
 if(!picked)return;
 const {kind,index}=picked,keep=drawing.keep!;
 $('object-name').textContent=objectKinds[kind];
 $('object-key-row').hidden=kind!=='crate';$('object-height-row').hidden=kind!=='gate';$('object-goal-row').hidden=kind!=='target';
 if(kind==='crate')$<HTMLInputElement>('object-key').checked=!!keep.crates![index].key;
 if(kind==='gate'){
  $<HTMLInputElement>('object-height').value=String(keep.gate!.height);
  $('object-height-value').textContent=keep.gate!.height+' m';
 }
 if(kind==='target'){
  const goal=$<HTMLSelectElement>('object-goal');
  goal.replaceChildren(...drawing.checkpoints.map((_,i)=>new Option('Checkpoint '+(i+1),String(i))));goal.value=String(index);
 }
}
function objectAt(x:number,y:number):Placed|undefined{
 aim(x,y);
 const hit=objects.pick(ray);
 if(!hit||flat)return hit?.placed;
 const wall=ray.intersectObjects(picks,false)[0];
 return wall&&wall.distance<hit.distance?undefined:hit.placed;
}
function dropObjectAway(which:Placed){change(()=>{removeObject(drawing.keep!,which);picked=undefined;});}
function grabObject(which:Placed){
 picked=which;chosen=-1;carrying={course:toCourse(drawing),moved:false,before:JSON.stringify(drawing)};
 showMonsters(carrying.course);showObjects(carrying.course);
}
function carryObject(x:number,y:number){
 const {course}=carrying!,now=pickedPlace()!;
 aim(x,y);
 const at=deckUnder(course,now,objectDepth(course,now),deckAt(course,now.x,now.y,now.z));
 if(!at)return;
 const next=settle(course,picked!.kind,at.index,at.x,at.z);
 if(next.x===now.x&&next.y===now.y&&next.z===now.z)return;
 carrying!.moved=true;moveObject(drawing.keep!,picked!,next);showObjects(course);
}
function dropObject(){
 const {moved,before}=carrying!;carrying=undefined;
 if(moved){remember(before);update();}
}
$<HTMLInputElement>('object-key').onchange=e=>{
 const on=(e.target as HTMLInputElement).checked;
 // The door needs a key somewhere, so it can only move to another crate.
 if(!on&&drawing.keep!.gate){showObjects();$('status').textContent='The locked door needs its key. Tick another crate to move it.';return;}
 change(()=>holdKey(drawing.keep!,on?picked!.index:null));
};
$<HTMLInputElement>('object-height').onchange=e=>change(()=>{drawing.keep!.gate!.height=Number((e.target as HTMLInputElement).value);});
$<HTMLInputElement>('object-height').oninput=e=>{$('object-height-value').textContent=(e.target as HTMLInputElement).value+' m';};
$('object-fit').onclick=()=>change(()=>{drawing.keep!.gate!.height=doorHeight(toCourse(drawing),drawing.keep!.gate!);});
$<HTMLSelectElement>('object-goal').onchange=e=>{
 const to=Number((e.target as HTMLSelectElement).value);
 change(()=>{assignTarget(drawing,picked!.index,to);picked={kind:'target',index:to};});
};
$('object-remove').onclick=()=>{if(picked)dropObjectAway(picked);};

// ---- editing ----
function depthOf([i,,k]:Spot){return cellIndex(quarterTurn(i,k,view).z*unit(),unit());}
/** The spot at column u (in cells) of the current depth slice. */
function sliceSpot(u:number,j:number):Spot{
 const p=quarterTurn(u,slice,(4-view)%4);return [p.x+0,j,p.z+0];
}
function apply(spot:Spot,erase:boolean){
 if(!erase&&drawing.blockSize===1&&MARKERS.includes(tool)){
  const [x,j,z]=spot,course=toCourse(drawing),deck=deckAt(course,x,topOf(spot),z);
  const center=deck<0?undefined:cubeRoofCenter(course,deck,x,z);
  if(!center){
   $('status').textContent='Choose a surface with room for a full 1 m cube footprint.';
   return;
  }
  spot=[center.x,j,center.z];
  $('status').textContent='';
 }
 const [i,j,k]=spot,key=spotKey(spot);
 if(Math.abs(i*unit())>LIMIT.side*2||Math.abs(k*unit())>LIMIT.side*2||j<LIMIT.low||j>LIMIT.high)return;
 if(erase){
  const piece=drawing.cells[key]?-1:pieceAt(spot);
  if(piece<0){delete drawing.cells[key];if(drawing.settings)delete drawing.settings[key];}else drawing.keep!.fixed!.splice(piece,1);
  return;
 }
 switch(tool){
  case 'spawn':if(supported(drawing,spot))drawing.spawn=spot;return;
  case 'checkpoint':return toggleCheckpoint(spot);
  case 'monster':return addMonster(spot);
  case 'object':return placeObject(spot);
  case 'drain':return toggleDrain(spot);
  case 'select':case 'erase':return;
 }
 if(drawing.cells[key]!==tool&&drawing.settings)delete drawing.settings[key];
 drawing.cells[key]=tool;
 // The first block placed takes the spawn, so an empty drawing is playable at once.
 if(!supported(drawing,drawing.spawn))drawing.spawn=spot;
}
/** The spot something can stand on. Near the edge of an exact platform, the closest one that is on it. */
const landingNear=([i,j,k]:Spot)=>[0,-1,1].map((d):Spot=>[i,j,k+d]).find(s=>landing(drawing,s));
/** The height of the top of a spot, without rounding noise. */
const topOf=(spot:Spot)=>Math.round((spot[1]+1)*1e6)/1e6;
function toggleCheckpoint(spot:Spot){
 if(!supported(drawing,spot))return;
 const {checkpoints}=drawing,at=checkpoints.findIndex(s=>spotKey(s)===spotKey(spot));
 if(at>=0)checkpoints.splice(at,1);
 else if(checkpoints.push(spot)>MOST_CHECKPOINTS)checkpoints.shift();
}
function addMonster(spot:Spot){
 const at=landingNear(spot),list=monsterList();
 if(!at||list.length>=MOST_MONSTERS)return;
 const course=toCourse(drawing),kind=$<HTMLSelectElement>('monster-kind').value as EnemyKind;
 const fresh={kind,x:unit()*at[0],y:topOf(at),z:unit()*at[2]},deck=enemyDeck(course,fresh);
 if(deck<0)return;
 list.push(standOn(course,fresh,deck,fresh.x,fresh.z));
 chosen=list.length-1;picked=undefined;
}
function placeObject(spot:Spot){
 const at=landingNear(spot);
 if(!at)return;
 monsterList();
 const course=toCourse(drawing),kind=$<HTMLSelectElement>('object-kind').value as ObjectKind;
 const x=unit()*at[0],z=unit()*at[2],deck=deckAt(course,x,topOf(at),z);
 if(deck<0)return;
 const added=addObject(drawing,course,kind,settle(course,kind,deck,x,z));
 if(typeof added==='string'){$('status').textContent=added;return;}
 picked=added;chosen=-1;$('status').textContent='';
}
function toggleDrain(spot:Spot){
 const at=landingNear(spot);
 if(!at)return;
 const kind=$<HTMLSelectElement>('drain-kind').value as DrainSpawn['kind'],count=Number($<HTMLSelectElement>('drain-count').value);
 const drains=drawing.drains??=[],n=drains.findIndex(d=>spotKey(d.at)===spotKey(at));
 if(n<0){if(drains.length<MOST_DRAINS)drains.push({at,kind,count});}
 // Clicking a drain again removes it, unless the choices changed.
 else if(drains[n].kind===kind&&drains[n].count===count)drains.splice(n,1);
 else drains[n]={at,kind,count};
}

/** The exact platform filling a spot, or -1. */
function pieceAt([i,j,k]:Spot){
 const x=unit()*i,y=j+.5,z=unit()*k;
 return drawing.keep?.fixed?.findIndex(([left,top,width,height,,,mid,depth])=>
  x>=left&&x<=left+width&&y<=top&&y>=top-height&&Math.abs(z-(mid??0))<=(depth??6)/2)??-1;
}

const ray=new T.Raycaster();
function aim(x:number,y:number){
 const r=canvas.getBoundingClientRect();
 ray.setFromCamera(new T.Vector2((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2),activeCamera());
}
const up=new T.Vector3(0,1,0);
/** The cell a point is in. */
const cellAt=(x:number,y:number,z:number):Spot=>[cellIndex(x,unit()),Math.floor(y),cellIndex(z,unit())];
/** The spot under the pointer, and the plane a drag from there stays on. `onto` means the block itself, not the space against it. */
function pick(x:number,y:number,onto:boolean):{spot:Spot;plane:T.Plane}|undefined{
 aim(x,y);
 if(flat){
  const o=ray.ray.origin,u=cellIndex(quarterTurn(o.x,o.z,view).x,unit());
  return {spot:sliceSpot(u,Math.floor(o.y)),plane:new T.Plane()};
 }
 const hit=ray.intersectObjects(picks,false)[0];
 if(!hit){
  const at=ray.ray.intersectPlane(new T.Plane(up,0),new T.Vector3());
  // On bare grid the block sits under it, so its top is the game's ground height.
  return at&&!onto?{spot:cellAt(at.x,-1,at.z),plane:new T.Plane(up,.5)}:undefined;
 }
 const n=hit.face!.normal,p=hit.point,{piece}=hit.object.userData;
 if(piece!==undefined){
  // An exact platform: markers sit on its top, and new blocks go against the face clicked.
  const top=drawing.keep!.fixed![piece][1],cubes=unit()===1;
  const spot=cellAt(p.x+n.x*(cubes?.01:1),p.y+n.y*(cubes?.01:.5),p.z+n.z*(cubes?.01:1));
  const marker:Spot=[cubes?p.x:Math.round(p.x/unit()),top-1,cubes?p.z:Math.round(p.z/unit())];
  return {spot:onto?marker:spot,plane:new T.Plane(up,-p.y)};
 }
 if(surfaces){
  const spot=cellAt(p.x+n.x*.01,p.y+n.y*.01,p.z+n.z*.01);
  const on=cellAt(p.x-n.x*.01,p.y-n.y*.01,p.z-n.z*.01);
  return {spot:onto?on:spot,plane:new T.Plane(up,-p.y)};
 }
 const [i,j,k]=hit.object.userData.spot as Spot;
 const spot:Spot=onto?[i,j,k]:[i+n.x,j+n.y,k+n.z];
 // A drag keeps painting on the layer of the face that was clicked.
 const axis=new T.Vector3(Math.abs(n.x),Math.abs(n.y),Math.abs(n.z));
 const middle=new T.Vector3(unit()*spot[0],spot[1]+.5,unit()*spot[2]);
 return {spot,plane:new T.Plane().setFromNormalAndCoplanarPoint(axis,middle)};
}
/** Show the outline around every cell from one spot to another. */
function outline(a:Spot,b=a){
 cursor.visible=true;
 cursor.position.set((a[0]+b[0])*unit()/2,(a[1]+b[1])/2+.5,(a[2]+b[2])*unit()/2);
 cursor.scale.set((Math.abs(a[0]-b[0])+1)*unit(),Math.abs(a[1]-b[1])+1,(Math.abs(a[2]-b[2])+1)*unit());
}
/** Remove the monster or object under the pointer, if there is one. */
function removeAt(x:number,y:number){
 const monster=monsterAt(x,y),object=monster?undefined:objectAt(x,y);
 if(monster)removeMonster(monster.index);
 else if(object)dropObjectAway(object);
 return !!(monster||object);
}
function grabAt(x:number,y:number){
 const monster=monsterAt(x,y),object=monster?undefined:objectAt(x,y);
 if(monster)grabMonster(monster);
 else if(object)grabObject(object);
 return !!(monster||object);
}
const onto=(erase:boolean)=>erase||MARKERS.includes(tool);

let drag:{button:number;x:number;y:number;moved:boolean;erase:boolean;box:boolean;select?:boolean;from?:Spot;to?:Spot;plane?:T.Plane;done:Set<string>}|
 undefined;
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{
 if(gizmo.dragging)return;
 canvas.setPointerCapture(e.pointerId);
 if(tool==='select'&&e.button===0){
  cursor.visible=false;
  drag={button:0,x:e.clientX,y:e.clientY,moved:false,erase:false,box:e.shiftKey,select:true,done:new Set()};
  return;
 }
 if(e.button===0&&!e.altKey&&!e.shiftKey){
  if(tool==='erase'?removeAt(e.clientX,e.clientY):grabAt(e.clientX,e.clientY))return;
  if(chosen>=0||picked){deselect();showMonsters();showObjects();}
 }
 const erase=e.button===2||tool==='erase';
 drag={button:e.button,x:e.clientX,y:e.clientY,moved:false,erase,box:e.shiftKey,done:new Set()};
 if(e.button!==0)return;
 const found=pick(e.clientX,e.clientY,onto(erase));
 if(!found){drag=undefined;return;}
 if(e.altKey){
  const on=drawing.cells[spotKey(found.spot)];
  const type=on??(flat?undefined:drawing.cells[spotKey(pick(e.clientX,e.clientY,true)!.spot)]);
  if(type)tool=type;
  drag=undefined;refresh();return;
 }
 if(surfaces&&!erase&&tool in BLOCKS){
  drag=undefined;
  const key=spotKey(found.spot);
  if(drawing.cells[key]||pieceAt(found.spot)>=0){
   $('status').textContent='Choose an empty grid cell.';
   return;
  }
  const before=JSON.stringify(drawing);
  const type=tool as Block;
  apply(found.spot,false);
  if(!drawing.cells[key])return;
  selected=separateSurfaces(drawing,[cellBox(found.spot,type)]);
  remember(before);
  tool='select';
  side='top';
  $('status').textContent='';
  update();
  return;
 }
 remember();
 drag.from=drag.to=found.spot;drag.plane=found.plane;
 if(!drag.box){apply(found.spot,erase);drag.done.add(spotKey(found.spot));update();}
});
canvas.addEventListener('pointermove',e=>{
 if(gizmo.dragging)return;
 if(hauling)haulMonster(e.clientX,e.clientY);
 else if(carrying)carryObject(e.clientX,e.clientY);
 else if(!drag)hover(e.clientX,e.clientY);
 else if(drag.button===0&&!drag.select)paint(e.clientX,e.clientY);
 else moveView(e.clientX,e.clientY);
});
canvas.addEventListener('pointerleave',()=>{$('depth').textContent='';});
function hover(x:number,y:number){
 const monster=monsterAt(x,y),object=!monster&&objectAt(x,y);
 canvas.style.cursor=monster?.side?'ew-resize':monster||object?'grab':'';
 cursor.visible=false;
 aim(x,y);
 const hit=ray.intersectObjects(picks,false)[0];
 const point=hit?.point??ray.ray.intersectPlane(new T.Plane(up,0),new T.Vector3());
 const depth=flat?slice*unit():point?.z;
 $('depth').textContent=depth===undefined?'':'Depth '+depth.toFixed(2)+' m';
 if(tool==='select'){canvas.style.cursor=hit?'pointer':'';return;}
 if(monster||object)return;
 const found=pick(x,y,onto(tool==='erase'));
 if(found)outline(found.spot);
}
function paint(x:number,y:number){
 if(MARKERS.includes(tool)||!drag?.from)return;
 let spot:Spot|undefined;
 if(flat)spot=pick(x,y,false)?.spot;
 else{
  aim(x,y);
  const at=ray.ray.intersectPlane(drag.plane!,new T.Vector3());
  if(at)spot=cellAt(at.x,at.y+1e-4,at.z);
 }
 if(!spot)return;
 drag.to=spot;
 if(drag.box)outline(drag.from,spot);
 else if(!drag.done.has(spotKey(spot))){drag.done.add(spotKey(spot));apply(spot,drag.erase);update();}
}
/** Right drag turns the 3D view. Any other drag slides the view. */
function moveView(x:number,y:number){
 const dx=x-drag!.x,dy=y-drag!.y;
 if(!drag!.moved&&Math.hypot(dx,dy)<5)return;
 drag!.moved=true;drag!.x=x;drag!.y=y;
 if(drag!.button===2&&!flat){yaw-=dx*.008;tiltTo(pitch+dy*.008);return;}
 const per=(flat?zoom:distance*.73)/canvas.clientHeight,angle=heading();
 target.x-=Math.cos(angle)*dx*per;target.z+=Math.sin(angle)*dx*per;target.y+=dy*per;
}
canvas.addEventListener('lostpointercapture',()=>{
 if(hauling)dropMonster();
 if(carrying)dropObject();
 drag=undefined;
});
canvas.addEventListener('pointerup',e=>{
 if(hauling){dropMonster();return;}
 if(carrying){dropObject();return;}
 const d=drag;drag=undefined;
 if(!d)return;
 if(d.select){if(!d.moved)selectFace(d.x,d.y,d.box);return;}
 if(d.button===0&&d.box&&d.from&&d.to){
  const [low,high]=[Math.min,Math.max].map(end=>d.from!.map((n,axis)=>end(n,d.to![axis])));
  for(let i=low[0];i<=high[0];i++)
   for(let j=low[1];j<=high[1];j++)
    for(let k=low[2];k<=high[2];k++)apply([i,j,k],d.erase);
  update();
 }else if(d.button===2&&!d.moved&&tool!=='select'){
  if(removeAt(e.clientX,e.clientY))return;
  const found=pick(e.clientX,e.clientY,true);
  if(found&&(drawing.cells[spotKey(found.spot)]||pieceAt(found.spot)>=0))change(()=>apply(found.spot,true));
 }
});
canvas.addEventListener('wheel',e=>{
 e.preventDefault();
 const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);
 zoomBy(Math.exp(T.MathUtils.clamp(pixels*.001,-.12,.12)));
},{passive:false});

function setFlat(v:number){
 flat=true;view=v;
 // Start on the depth that holds the most blocks above the floor.
 const count=new Map<number,number>();
 for(const spot of Object.keys(drawing.cells).map(spotOf))if(spot[1]>=0){
  const depth=depthOf(spot);
  count.set(depth,(count.get(depth)??0)+1);
 }
 slice=[...count].sort((a,b)=>b[1]-a[1])[0]?.[0]??cellIndex(0,unit());
 refresh();
}
/** Turn a flat view by quarters. */
const turnFlat=(quarters:number)=>setFlat((view+quarters+4)%4);

// Shift-click must reach the surface even when a handle overlaps it.
addEventListener('keydown',e=>{
 if(e.key==='Shift'&&!gizmo.dragging)gizmo.enabled=false;
 if(gizmo.dragging||e.target instanceof HTMLInputElement&&e.target.type!=='range')return;
 if((e.ctrlKey||e.metaKey)&&(e.code==='KeyZ'||e.code==='KeyY')){
  e.preventDefault();
  if(e.code==='KeyY'||e.shiftKey)step(redo,undo);else step(undo,redo);
  return;
 }
 if(e.ctrlKey||e.metaKey)return;
 if(MOVES.includes(e.code)){
  e.preventDefault();
  // Flat views only turn in quarters; in 3D the held key is read every frame.
  if(flat&&(e.code==='KeyA'||e.code==='KeyD')){if(!e.repeat)turnFlat(e.code==='KeyA'?-1:1);}
  else held.add(e.code);
  return;
 }
 const digit=/^Digit([1-9])$/.exec(e.code),remove=e.code==='Delete'||e.code==='Backspace';
 if(digit)tool=TOOLS[Number(digit[1])-1];
 else if(remove&&selected.length){e.preventDefault();return deleteSelected();}
 else if(remove&&chosen>=0&&!hauling)return removeMonster(chosen);
 else if(remove&&picked&&!carrying)return dropObjectAway(picked);
 else if(e.code==='Escape'){deselect();selected=[];textureSource=undefined;}
 else if(e.code==='KeyX')tool='erase';
 else if(e.code==='KeyF'){if(!flat)return setFlat(view);flat=false;}
 else if(e.code==='KeyQ'||e.code==='KeyE'){
  const turn=e.code==='KeyQ'?-1:1;
  if(flat)turnFlat(turn);else yaw+=turn*Math.PI/2;
  return;
 }
 else if(e.code==='BracketLeft')slice--;
 else if(e.code==='BracketRight')slice++;
 else return;
 refresh();
});

// ---- camera: WASD or right stick turn, arrows or left stick pan, D-pad and triggers zoom ----
const MOVES=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
const held=new Set<string>();
addEventListener('keyup',e=>{
 held.delete(e.code);
 if(e.key==='Shift')gizmo.enabled=handles.visible;
});
addEventListener('blur',()=>{held.clear();gizmo.enabled=handles.visible;});
let lastPad:PadInput|undefined;
function moveCamera(dt:number){
 let pad:PadInput|undefined;
 try{if(document.hasFocus()&&$('playtest').hidden)pad=decodePad(preferredGamepad(navigator.getGamepads?.()??[]));}catch{/* no controller */}
 const previous=lastPad;
 lastPad=pad;
 if(pad?.cameraReset&&!previous?.cameraReset){
  const [i,j,k]=drawing.spawn;
  target.set(i*unit(),j+1+2.25,k*unit());
  yaw=0;pitch=0;distance=framingDistance();zoom=30;
  // Use a flat projection while keeping the orbit controls available.
  orthographicOrbit=true;flat=false;view=0;
  refresh();
  return;
 }
 const quarter=Number(!!pad?.resetView&&!previous?.resetView)-Number(!!pad?.dpadLeft&&!previous?.dpadLeft);
 if(quarter){
  if(flat)turnFlat(quarter);
  else yaw+=quarter*Math.PI/2;
 }
 const key=(code:string)=>held.has(code)?1:0;
 const turn=key('KeyD')-key('KeyA')+(pad?.aimX??0),tilt=key('KeyW')-key('KeyS')+(pad?.aimY??0);
 const right=key('ArrowRight')-key('ArrowLeft')+(pad?.move??0),up=key('ArrowUp')-key('ArrowDown')+(pad?.forward??0);
 if(flat){
  // A right-stick flick steps to the next side.
  const flick=(x:number)=>Math.abs(x)>.6?Math.sign(x):0;
  const now=flick(pad?.aimX??0);
  if(now&&!flick(previous?.aimX??0))turnFlat(now);
  const speed=zoom*.8*dt,angle=heading();
  target.x+=Math.cos(angle)*right*speed;target.z-=Math.sin(angle)*right*speed;target.y+=up*speed;
 }else{
  yaw+=turn*1.8*dt;tiltTo(pitch+tilt*1.4*dt);
  const speed=distance*.6*dt;
  const alongGround=orthographicOrbit?up*Math.sin(pitch):up;
  target.x+=(Math.cos(yaw)*right-Math.sin(yaw)*alongGround)*speed;
  target.z+=(-Math.sin(yaw)*right-Math.cos(yaw)*alongGround)*speed;
  if(orthographicOrbit)target.y+=Math.cos(pitch)*up*speed;
 }
 const out=Number(!!(pad?.fluid||pad?.zoomOut))-Number(!!(pad?.fire||pad?.zoomIn));
 if(out)zoomBy(Math.pow(2.5,out*dt));
}

// ---- panel ----
for(const [n,t] of TOOLS.entries()){
 const {label,help='',color}=t in BLOCKS?BLOCKS[t as Block]:OTHER_TOOLS[t as keyof typeof OTHER_TOOLS];
 const button=document.createElement('button');
 button.dataset.tool=t;button.title=help;
 button.textContent=(n<9?n+1+' ':'')+label;
 if(color)button.style.setProperty('--swatch',color);
 button.onclick=()=>{tool=t;refresh();};
 $('tools').append(button);
}
for(const [kind,{name}] of Object.entries(enemyStats))$<HTMLSelectElement>('monster-kind').add(new Option(name,kind,kind==='smallfry',
 kind==='smallfry'));
for(const [kind,name] of Object.entries(objectKinds))$<HTMLSelectElement>('object-kind').add(new Option(name,kind));
for(const kind of drainKinds)$<HTMLSelectElement>('drain-kind').add(new Option(kind[0].toUpperCase()+kind.slice(1),kind));
cubeBlocks.onchange=()=>{
 const width=cubeBlocks.checked?1:2;
 const next=Object.keys(drawing.cells).length||drawing.keep?.fixed?.length
  ?fromCourse(toCourse(drawing),width,true)
  :{...drawing,blockSize:width===1?1 as const:undefined};
 if(!next){
  $('status').textContent='Put the spawn on a surface before changing the block size.';
  cubeBlocks.checked=drawing.blockSize===1;
  return;
 }
 change(()=>{drawing=next;selected=[];if(flat)slice=depthOf(drawing.spawn);});
};
for(let v=0;v<4;v++)$('preview'+v).onclick=()=>setFlat(v);
$('free').onclick=()=>{flat=false;refresh();};
$('undo').onclick=()=>step(undo,redo);
$('redo').onclick=()=>step(redo,undo);
$<HTMLInputElement>('cut').oninput=e=>{const v=Number((e.target as HTMLInputElement).value);cut=v>=16?99:v;build();};
/** Start again from another drawing, keeping the monsters and objects. */
function startOver(question:string,next:Drawing){
 if(!confirm(question))return;
 change(()=>{
  selected=[];
  const keep=drawing.keep&&{...drawing.keep,fixed:[]};
  const blockSize=drawing.blockSize;
  drawing=blockSize&&Object.keys(next.cells).length?fromCourse(toCourse({...next,keep}),blockSize,true)??next
   :{...next,keep,blockSize};
 });
}
$('clear').onclick=()=>startOver('Remove every block? Undo brings them back until you reload.',
 {cells:{},spawn:[0,-1,0],checkpoints:[]});
$('fresh').onclick=()=>startOver('Replace the drawing with the starter towers? Undo brings it back until you reload.',starterDrawing());
$('export').onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify(toCourse(drawing,NAME),null,2)],{type:'application/json'}));
 Object.assign(document.createElement('a'),{href:url,download:'four-corners.json'}).click();URL.revokeObjectURL(url);
};
$<HTMLInputElement>('import').onchange=async e=>{
 const input=e.target as HTMLInputElement,file=input.files?.[0];if(!file)return;
 try{
  const data=JSON.parse(await file.text());
  const next=validCourse(data)?fromCourse(data):undefined;
  if(!next)throw new Error('That file was not built with this editor.');
  change(()=>{drawing=next;});
 }catch(error){alert('Could not import: '+(error as Error).message);}
 input.value='';
};

const stopPlaying=()=>{$('playtest').hidden=true;$<HTMLIFrameElement>('game').src='about:blank';};
$('play').onclick=()=>{
 const game=$<HTMLIFrameElement>('game');
 $('playtest').hidden=false;game.src=previewCourse(MAP,toCourse(drawing,NAME));
 game.onload=()=>game.contentWindow?.focus();
};
$('stop').onclick=stopPlaying;

async function fetchPublished(){
 if(isLocal){
  const saved=localCourses()[MAP-campaign.length];
  if(!saved)throw new Error('Could not read the local copy.');
  return cloneCourse(saved);
 }
 const response=await fetch(`/world/${MAP}.json`,{cache:'no-store'});
 const course=await response.json();
 if(!response.ok||!validCourse(course))throw new Error('Could not read the saved '+TITLE+'.');
 return cloneCourse(course);
}
function createLevel(copy:boolean){
 const name=prompt('Name for the new level on this device',copy?TITLE+' copy':'')?.trim();
 if(!name)return;
 try{
  const center=cellIndex(0,1),spawn:Spot=[center,-1,center];
  const blank:Drawing={blockSize:1,cells:{[spotKey(spawn)]:'floor'},spawn,checkpoints:[]};
  const course=copy?{...toCourse(drawing,NAME),name}:toCourse(blank,name);
  if(!validCourse(course))throw new Error('Use a name of up to 140 characters.');
  const index=saveLocal(course);
  location.search='?level='+index;
 }catch(error){$('status').textContent=(error as Error).message;}
}
$('new-level').onclick=()=>createLevel(false);
$('save-as').onclick=()=>createLevel(true);
discard.onclick=async()=>{
 if(!confirm('Discard unsaved edits to '+TITLE+' and reload the saved level?'))return;
 const expected=draftText;
 discard.disabled=true;
 try{
  const saved=await fetchPublished();
  const built=fromCourse(saved);
  if(!built)throw new Error('Could not rebuild the saved level. Your draft is still here.');
  if(draftText!==expected)throw new Error('The draft changed while loading. Try again.');
  clearDraft(expected);
  published=JSON.stringify(saved);
  undo.length=redo.length=0;
  selected=[];deselect();
  showDrawing(built);
  $('status').textContent='Saved level restored.';
 }catch(error){$('status').textContent=(error as Error).message;}
 finally{discard.disabled=false;}
};
if(isLocal)$('save').textContent='Save locally';
$('save').onclick=async()=>{
 const course=toCourse(drawing,NAME),expected=draftText;
 try{
  if(isLocal){
   if(JSON.stringify(localCourses()[MAP-campaign.length])!==published)throw new Error('This copy changed. Reload before saving.');
   saveLocal(course,MAP);
  }else await publishCourse(MAP,course,published);
  published=JSON.stringify(cloneCourse(course));
  if(expected!==draftText){$('status').textContent='Saved. Newer edits are still in your draft.';return;}
  clearDraft(expected);
  $('status').textContent=isLocal?'Saved on this device.':'Saved. '+TITLE+' in the game now uses this layout.';
 }catch(error){$('status').textContent=(error as Error).message;}
};

const picker=$<HTMLSelectElement>('level');
for(const index of LEVELS)picker.add(new Option(courses[index].name+(index>=campaign.length?' (local)':''),String(index)));
picker.value=String(MAP);
picker.onchange=()=>{location.search='?level='+picker.value;};
$<HTMLAnchorElement>('open').href='/?map='+MAP;

async function load(){
 let saved:Course|undefined;
 try{saved=await fetchPublished();published=JSON.stringify(saved);}
 catch(error){$('status').textContent=(error as Error).message;}
 let draft:Drawing|undefined;
 try{
  draftText=localStorage.getItem(DRAFT);
  discard.hidden=!draftText;
  if(draftText)draft=JSON.parse(draftText);
 }catch{/* start from the saved course */}
 const built=saved&&fromCourse(saved);
 showDrawing(draft??built??starterDrawing());
 if(draft)$('status').textContent='Restored your unsaved drawing.';
 else if(saved&&!built)$('status').textContent='The old '+TITLE
  +' is not made of blocks, so this is a block rebuild. The game keeps the old one until you save.';
}
function showDrawing(next:Drawing){
 restoreBlocks(next);
 drawing=next;
 if(drawing.keep)drawing.keep.name=NAME;
 distance=framingDistance();
 refresh();
}
function framingDistance(){
 // Step back far enough to see a long level.
 const reach=Math.max(16,...toCourse(drawing).platforms.flatMap(([left,,width])=>[Math.abs(left),Math.abs(left+width)]));
 return Math.min(260,Math.max(62,reach*2.4));
}

function sizeOrtho(height:number,aspect:number){
 ortho.top=height/2;ortho.bottom=-height/2;
 ortho.left=-height*aspect/2;ortho.right=height*aspect/2;
 ortho.updateProjectionMatrix();
}
function aimFlat(aspect:number){
 const angle=heading();
 sizeOrtho(zoom,aspect);
 ortho.position.set(target.x+Math.sin(angle)*300,target.y,target.z+Math.cos(angle)*300);ortho.lookAt(target);
 return ortho;
}
function aimOrbit(aspect:number){
 const camera=activeCamera();
 if(camera===ortho)sizeOrtho(distance*orbitScale,aspect);
 else{orbit.aspect=aspect;orbit.updateProjectionMatrix();}
 camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
 camera.position.multiplyScalar(distance).add(target);camera.lookAt(target);
 return camera;
}
let before=performance.now();
function frame(now:number){
 moveCamera(Math.min(.05,(now-before)/1000));before=now;
 monsters.animate(now/1000,heading(),flat?zoom/40:distance/60);
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(w&&h){
  fitCanvas(renderer);
  const camera=flat?aimFlat(w/h):aimOrbit(w/h);
  gizmo.camera=camera;
  renderer.render(scene,camera);
 }
 requestAnimationFrame(frame);
}
void load();
requestAnimationFrame(frame);
