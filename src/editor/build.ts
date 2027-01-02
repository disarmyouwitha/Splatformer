/** Draws the drawing as blocks, flags and marks, and reports what is wrong with it. */
import * as T from 'three';
import {BLOCKS,type Block,type Spot,blockHeight,canRetype,typeOf,toCourse,spotOf,supported,spotKey,LIMIT,keptProps,keptEnemies,
 keptDrains} from '../corner-blocks.ts';
import {FRIENDLY_INK,HOSTILE_INK} from '../ink-palette.ts';
import {chamberPanel,areaTheme} from '../chamber-art.ts';
import {type Platform,panelTexture,unsupporting,BONUS,faces,type Course} from '../maps.ts';
import {markColors,checkpointColor} from '../marker-colors.ts';
import {drainSpot} from '../room-spots.ts';
import {courseProblem} from '../level-data.ts';
import {MAP} from './level.ts';
import {BLOCK_KINDS,ed,$,depthOf,SIDES,MOST_CHECKPOINTS,type Marker} from './state.ts';
import {cube,edgeGeometry,blocks,marks,updateStageCenter,grid} from './view.ts';
import {showSelection} from './surfaces.ts';
import {labelSpot,showMarker,showMonsters,showObjects} from './placed.ts';
import {labelHeight,labelTexture,labelWidth} from '../label.ts';
import {onRedraw} from './draft.ts';

const edgeLook=new T.LineBasicMaterial({color:'#101820',transparent:true,opacity:.4});
const solid=(color:T.ColorRepresentation,
 opacity=1)=>new T.MeshStandardMaterial({color,roughness:.9,transparent:opacity<1,opacity,depthWrite:opacity===1});
const looks=Object.fromEntries(BLOCK_KINDS.map(t=>[t,
 solid(BLOCKS[t].color,t==='glass'?.3:t==='ghost'?.25:t==='background'?.55:1)])) as unknown as Record<Block,T.Material>;
const friendly=solid(FRIENDLY_INK.top),hostile=solid(HOSTILE_INK.top);

const centre=([i,j,k]:Spot,t:Block)=>new T.Vector3(i,j+1-blockHeight(t)/2,k);

const texturePreviews=new Map<number,T.Material>();
function previewTexture(index:number){
 let material=texturePreviews.get(index);
 if(!material){
  material=chamberPanel(index,3.7,3.15,index<0,areaTheme(MAP));
  texturePreviews.set(index,material);
 }
 return material;
}

const ringLook=new T.MeshBasicMaterial({color:'#ffd65c',depthTest:false,transparent:true});
const topLook=new T.MeshBasicMaterial({color:'#fbe28d'});
const highlight=new T.MeshBasicMaterial({color:'#64f6e0',transparent:true,opacity:.65,depthWrite:false});
const sealedLook=new T.MeshBasicMaterial({color:'#f9ac68',transparent:true,opacity:.55,depthWrite:false});
/** A block or platform on screen, which the pointer can find. */
function addSolid(type:Block,at:T.Vector3,size:[number,number,number]){
 const mesh=new T.Mesh<T.BoxGeometry,T.Material|T.Material[]>(cube,looks[type]);
 mesh.position.copy(at);mesh.scale.set(...size);
 mesh.add(new T.LineSegments(edgeGeometry,edgeLook));
 blocks.add(mesh);ed.picks.push(mesh);
 return mesh;
}
export function cellBox([i,j,k]:Spot,type:Block):Platform{
 return [i-.5,j+1,1,blockHeight(type),BLOCKS[type].coat,null,k,1];
}
function build(){
 blocks.clear();marks.clear();ed.picks=[];
 const course=toCourse(ed.drawing);
 updateStageCenter(course);
 $('blocks').setAttribute('aria-pressed',String(!ed.surfaces));
 $('surfaces').setAttribute('aria-pressed',String(ed.surfaces));
 if(ed.tool!=='select')ed.selected=[];
 if(!ed.selected.length)ed.textureSource=undefined;
 if(!ed.surfaces)for(const [key,type] of Object.entries(ed.drawing.cells)){
  const spot=spotOf(key);
  if(spot[1]>ed.cut&&!ed.flat)continue;
  const mesh=addSolid(type,centre(spot,type),[1,blockHeight(type),1]);
  mesh.userData.spot=spot;
  const box=cellBox(spot,type);
  if(ed.drawing.settings?.[key])box[8]=ed.drawing.settings[key];
  mesh.userData.box=box;
  // In a flat view, shrink everything off the depth being edited.
  if(ed.flat&&depthOf(spot)!==ed.slice)mesh.scale.multiplyScalar(.7);
  mesh.updateMatrixWorld();
  if(ed.tool!=='select')showCoat(spot,type);
 }
 const shapes=ed.surfaces?course.platforms.slice(course.ghostFloor?1:0):ed.drawing.keep?.fixed??[];
 for(const box of shapes){
  const [left,top,width,height,coat,,z,depth]=box;
  const type=typeOf(box);
  const mesh=addSolid(type,new T.Vector3(left+width/2,top-height/2,z??0),[width,height,depth??6]);
  if(!ed.surfaces||ed.drawing.keep?.fixed?.includes(box))mesh.userData.piece=ed.drawing.keep?.fixed?.indexOf(box);
  mesh.userData.box=box;
  if(ed.surfaces&&!unsupporting(coat)&&coat!=='invisible'){
   mesh.material=previewTexture(panelTexture(box,course.platforms.indexOf(box),MAP<BONUS));
  }
  mesh.updateMatrixWorld();
 }
 if(ed.selected.length){
  const boxes=ed.picks.map(mesh=>mesh.userData.box as Platform);
  ed.selected=ed.selected.flatMap(old=>{
   const box=boxes.find(p=>p===old||JSON.stringify(p)===JSON.stringify(old)||
    p[8]?.building===old[8]?.building&&p.slice(0,8).every((n,i)=>n===old[i]));
   return box?[box]:[];
  });
 }
 for(const mesh of ed.picks){
  const box=mesh.userData.box as Platform;
  const base=mesh.material as T.Material;
  const height=box[3];
  const marked=ed.selected.includes(box);
  if(box[8]?.topOnly){
   const rim=new T.Mesh(cube,topLook);
   rim.scale.set(1.01,.035/height,1.01);
   rim.position.y=.5;
   mesh.add(rim);
  }
  if(marked||box[8]?.uninkableFaces?.length){
   mesh.material=faces.map(face=>marked&&(box!==ed.selected[0]||ed.side===face)?highlight:
    box[8]?.uninkableFaces?.includes(face)?sealedLook:base);
  }
  mesh.updateMatrixWorld();
 }
 if(supported(ed.drawing,ed.drawing.spawn))showFlag(ed.drawing.spawn,markColors.spawn,1.3,{kind:'spawn',index:0});
 ed.drawing.checkpoints.forEach((spot,n)=>showFlag(spot,checkpointColor(ed.drawing,n),1.7,{kind:'checkpoint',index:n}));
 showSelection();
 for(const drain of course.drains??[])showDrain(course,drain);
 // The exit has no label in the level.
 course.puzzles.slice(0,-1).forEach(({name},index)=>{if(name.trim())showLabel(name,index);});
 showMonsters(course);showObjects(course);showMarker();
 grid.visible=!ed.flat;
}
/** The ink a block starts with, on the faces that no other block covers. */
function showCoat([i,j,k]:Spot,type:Block){
 if(type!=='floor'&&type!=='hostile'&&type!=='wall')return;
 const strip=(x:number,y:number,z:number,w:number,h:number,d:number)=>{
  const mesh=new T.Mesh(cube,type==='hostile'?hostile:friendly);
  mesh.position.set(x,y,z);mesh.scale.set(w,h,d);blocks.add(mesh);
 };
 const x=i,z=k;
 if(!ed.drawing.cells[spotKey([i,j+1,k])])strip(x,j+1.02,z,.98,.08,.98);
 if(type==='hostile')return;
 for(const [di,dk] of [[1,0],[-1,0],[0,1],[0,-1]])
  if(!ed.drawing.cells[spotKey([i+di,j,k+dk])])strip(x+di*.52,j+.5,z+dk*.52,di?.08:.9,.98,dk?.08:.9);
}
function showFlag([i,j,k]:Spot,color:string,height:number,marker:Marker){
 const flag=new T.Mesh(new T.ConeGeometry(.55,height,5),new T.MeshBasicMaterial({color}));
 flag.position.set(i,j+1+height/2,k);addMark(marker,i,j+1,k,flag);
}
const halo=new T.TorusGeometry(.8,.07,8,32);
/** Shows a mark that the pointer can find, with a ring round its foot if it is picked. */
function addMark(marker:Marker,x:number,y:number,z:number,...parts:T.Mesh[]){
 if(ed.marker?.kind===marker.kind&&ed.marker.index===marker.index){
  const ring=new T.Mesh(halo,ringLook);
  ring.rotation.x=Math.PI/2;ring.position.set(x,y+.1,z);ring.renderOrder=6;parts.push(ring);
 }
 for(const part of parts){part.userData.marker=marker;marks.add(part);}
}
/** Each label is drawn once, until it says something else. */
const labels=new Map<string,T.SpriteMaterial>();
function showLabel(text:string,index:number){
 let look=labels.get(text);
 if(!look)labels.set(text,look=new T.SpriteMaterial({map:labelTexture(text),transparent:true,depthWrite:false}));
 const sign=new T.Sprite(look),{x,y,z}=labelSpot(index);
 sign.position.set(x,y,z);sign.scale.set(labelWidth,labelHeight,1);
 sign.userData.marker={kind:'label',index} satisfies Marker;marks.add(sign);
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
 pipe.scale.set(.56,1,.56);pad.scale.set(.8,1,.8);
 const index=ed.drawing.drains!.findIndex(({at})=>at[0]===x&&at[2]===z&&Math.abs(at[1]+1-y)<1e-6);
 addMark({kind:'drain',index},x,y,z,pipe,line,pad);
}

function problem(course:Course){
 if(!supported(ed.drawing,ed.drawing.spawn))return 'Place the spawn on a block.';
 if(ed.drawing.checkpoints.some(spot=>!supported(ed.drawing,spot)))return 'A checkpoint has lost its block.';
 if(course.platforms.length>LIMIT.platforms)return `Too many separate shapes (${course.platforms.length} of ${LIMIT.platforms}). Join blocks of the same kind.`;
 return courseProblem(course);
}
const several=(count:number,name:string)=>count?`${count} ${name}${count>1?'s':''}`:'';
function lostMarkers(){
 const {keep}=ed.drawing,{eggs=[],crates=[],gates=[]}=keptProps(ed.drawing);
 const monsters=(keep?.enemies.length??0)-keptEnemies(ed.drawing).length;
 const props=(keep?.eggs?.length??0)+(keep?.crates?.length??0)+(keep?.gates?.length??0)-eggs.length-crates.length-gates.length;
 const drains=(ed.drawing.drains?.length??0)-keptDrains(ed.drawing).length;
 const lost=[several(drains,'drain'),several(monsters,'monster'),several(props,'prop')].filter(Boolean).join(' and ');
 return lost?` · ${lost} without a block will be removed on save`:'';
}
/** The type of what is selected, or of the brush. */
function showType(){
 const picker=$<HTMLSelectElement>('type'),types=new Set(ed.selected.map(typeOf));
 $('type-row').hidden=!types.size&&ed.tool!=='block';
 for(const option of Array.from(picker.options))option.disabled=!canRetype(ed.selected,option.value as Block);
 picker.value=types.size>1?'':types.size?[...types][0]:ed.type;
 const shown=picker.value as Block|'';
 $('type-help').textContent=shown?BLOCKS[shown].help:'Several types. Pick one to change them all.';
 picker.style.setProperty('--swatch',shown?BLOCKS[shown].color:'transparent');
}
function drawAll(){
 build();
 const course=toCourse(ed.drawing),wrong=problem(course);
 $('report').textContent=wrong
  ??`Ready · ${Object.keys(ed.drawing.cells).length} blocks make ${course.platforms.length} of ${LIMIT.platforms} platforms · ${ed.drawing.checkpoints.length} of ${MOST_CHECKPOINTS} checkpoints`+lostMarkers();
 $('report').classList.toggle('bad',!!wrong);
 $<HTMLButtonElement>('play').disabled=$<HTMLButtonElement>('save-as').disabled=$<HTMLButtonElement>('save').disabled=!!wrong;
 for(const kind of ['drain','monster','object'])$(kind+'-options').hidden=ed.tool!==kind;
 $('mode').textContent=ed.flat?`Flat ${SIDES[ed.view]} view · depth ${ed.slice} ([ and ] to move)`:'Free 3D view';
 $('flat').textContent=ed.flat?'3D view':'Flat view';
 showType();
 for(const b of Array.from(document.querySelectorAll('[data-tool]')))b.classList.toggle('on',(b as HTMLElement).dataset.tool===ed.tool);
}
onRedraw(drawAll);
