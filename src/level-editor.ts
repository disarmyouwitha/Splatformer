import {SquareEditor} from './square-editor';
import {insetLedge,squarePlatform,squareDeckAt,squareSpawnDepth,resolveSquareSpawn,snapSquareTrack,squareGridSize} from './square-course';
import {courses,wallTextures,platformFaces,crateSize,gateWidth,type Course,type EnemyKind,type PatrolLimits,type Platform} from './maps';
import {cloneCourse,oldBrowserLevels,validCourse,courseProblem,courseMarkers,changePlatform,moveMarker,removePlatform,chooseKey,removeProp,addEnemy,removeEnemy,isProp,propBounds,patrolEndpoints,movePatrolEnd,type Marker,type Prop} from './level-data';
import {enemyStats} from './combat-art';
import {isSalmon} from './salmon-enemy';
import {fetchWorld,previewCourse,publishCourse} from './world';
import './level-editor.css';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const canvas=$<HTMLCanvasElement>('editor'),ctx=canvas.getContext('2d')!;
const selector=$<HTMLSelectElement>('course');
const published=await fetchWorld().catch(()=>null);
const legacy=oldBrowserLevels();
const saved=courses.map((course,i)=>cloneCourse(published?.[i]??course));
const lastSaved=saved.map(c=>JSON.stringify(c));
const enemyKind=$<HTMLSelectElement>('enemy-kind');
const enemyButton=$<HTMLButtonElement>('add-enemy');
const enemyDragType='application/x-splatformer-enemy';
const propDragType='application/x-splatformer-prop';
for(const [kind,stats] of Object.entries(enemyStats)){
 enemyKind.add(new Option(stats.name,kind,kind==='smallfry',kind==='smallfry'));
}
const keySource=$<HTMLSelectElement>('key-source');
const keyBox=$<HTMLInputElement>('has-key');
const gateHeight=$<HTMLInputElement>('gate-height');
let publishing=false;
const mapIndex=Number(new URLSearchParams(location.search).get('map'));
let index=Number.isInteger(mapIndex)&&saved[mapIndex]?mapIndex:0;
let course=cloneCourse(saved[index]),selected:number|null=null,marker:Marker|null=null;
let pickedFace:{index:number;face:typeof platformFaces[number];point:{x:number;y:number;z:number}}|undefined;
const layerFilter=$<HTMLSelectElement>('layer-filter');
layerFilter.onchange=()=>{selected=null;marker=null;sync();};
let use3d=!!course.square,view3d:SquareEditor|undefined,placingSpawn=false;
let grid=true,snap=true,scale=24,ox=40,oy=200,width=1,height=1,space=false;
let undo:Course[]=[],redo:Course[]=[];
const gridSize=.4,handles=['nw','n','ne','e','se','s','sw','w'] as const;
type Handle=typeof handles[number];
type Drag={pointer:number;type:'move'|'resize'|'marker'|'pan'|'patrol';before:Course;x:number;y:number;viewX:number;viewY:number;handle?:Handle;side?:keyof PatrolLimits;changed:boolean};
let drag:Drag|null=null;
const screen=(x:number,y:number)=>({x:ox+x*scale,y:oy-y*scale});
const world=(x:number,y:number)=>({x:(x-ox)/scale,y:(oy-y)/scale});
const round=(n:number)=>Math.round(n*1000)/1000;
const snapped=(n:number)=>round(snap?Math.round(n/gridSize)*gridSize:n);
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
function message(text:string){$('status').textContent=text;}
function markDraft(){
 const dirty=JSON.stringify(course)!==lastSaved[index];
 selector.options[index].textContent=course.name+(dirty?' •':'');
 document.title=(dirty?'• ':'')+course.name+' · Level Editor';
}
for(const [i,c] of saved.entries()){const o=document.createElement('option');o.value=String(i);o.textContent=c.name;selector.add(o);}
selector.value=String(index);
const canvas3d=$<HTMLCanvasElement>('editor-3d');
const viewButton=$<HTMLButtonElement>('view-3d');
const placeSpawnButton=$<HTMLButtonElement>('place-spawn');
placeSpawnButton.onclick=()=>{
 placingSpawn=!placingSpawn;
 sync();
};
const markerSelect=$<HTMLSelectElement>('marker-select');
const moveSelect=$<HTMLSelectElement>('move-marker');
const ghostFloor=$<HTMLInputElement>('ghost-floor');
markerSelect.onchange=()=>{
 marker=markerSelect.value?courseMarkers(course)[Number(markerSelect.value)].marker:null;
 selected=null;sync();
};
moveSelect.onchange=()=>{
 if(!marker||!moveSelect.value)return;
 const index=Number(moveSelect.value),b=course.platforms[index];
 mutate(moveMarker(course,marker,b[0]+b[2]/2,b[1],index));
};
$('add-marker').onclick=()=>{
 if(!course.square||selected===null||course.puzzles.length>=3)return;
 const b=course.platforms[selected];
 if(b[4]==='glass')return;
 const next=cloneCourse(course);
 const index=next.puzzles.length;
 next.puzzles.push({x:b[0]+b[2]/2,y:b[1],name:'Marker '+(index+1),tip:'Reach the next marker.'});
 marker={kind:'puzzle',index};
 selected=null;
 mutate(next);
};
$('remove-marker').onclick=()=>{
 if(!course.square||marker?.kind!=='puzzle')return;
 const next=cloneCourse(course);
 next.puzzles.splice(marker.index,1);
 marker=null;mutate(next);
};
function changeFloor(){
 const next=cloneCourse(course);
 if(ghostFloor.checked){
  next.ghostFloor=true;
  const {x,y}=next.start;
  if(squareDeckAt(next,x,y)<0){
   if(next.platforms.length>=120){message('Remove a platform to make space for a spawn ledge.');sync();return;}
   next.platforms.push([x-1.5,y,3,.6,null,null,squareSpawnDepth(next),3]);
  }
  if(!validCourse(next)){message('Move any other objects on the floor to a platform first.');sync();return;}
 }else delete next.ghostFloor;
 selected=null;marker=null;mutate(next);
}
ghostFloor.onchange=changeFloor;
const editorHelp=$('editor-help');
const sideHelp=editorHelp.textContent;
const positionZ=$<HTMLInputElement>('pz'),sizeZ=$<HTMLInputElement>('pd');
function get3d(){
 if(view3d)return view3d;
 try{
  view3d=new SquareEditor(canvas3d,(next,object,face,point)=>{
   pickedFace=next!==null&&face&&point?{index:next,face,point}:undefined;
   selected=next;marker=object??null;sync();
   if(!$('inset-ledge').hidden)$('inset-ledge').scrollIntoView({block:'nearest'});
   else if(face)faceInputs.find(row=>row.face===face)?.label.scrollIntoView({block:'nearest'});
  },(i,x,y,z)=>{
   if(!course.square)return;
   const current=squarePlatform(course,i),b=course.platforms[i];
   if(Math.abs(x-b[0])+Math.abs(y-b[1])+Math.abs(z-current.z)<1e-7)return;
   const origin=squarePlatform(course,0);
   // When a block spans an even number of cells, its center is on a grid line.
   const snapCenter=(n:number,span:number)=>{
    const cells=span/squareGridSize;
    const offset=Number.isInteger(cells)&&cells%2===0?squareGridSize/2:0;
    return snapSquareTrack(n-offset)+offset;
   };
   const left=snap&&i!==0?origin.x+snapCenter(x+b[2]/2-origin.x,b[2])-b[2]/2:x;
   const depth=snap&&i!==0?origin.z+snapCenter(z-origin.z,current.depth):z;
   const next=changePlatform(course,i,[round(left),round(y),b[2],b[3],b[4]]);
   movePlatformDepth(course,next,i,round(depth));
   mutate(next);
  },hit=>{
   if(!placingSpawn)return false;
   if(!hit||course.platforms[hit.index][4]==='glass'){
    message('Click the top face of a solid platform.');
    return true;
   }
   placingSpawn=false;
   const b=course.platforms[hit.index];
   mutate(moveMarker(course,{kind:'start',index:0},round(hit.x),b[1],hit.index,round(hit.z)));
   message('Spawn placed on the surface.');
   return true;
  });
  view3d.fit(course);
  return view3d;
 }catch{
  use3d=false;
  message('The 3D view needs WebGL. The side editor is still available.');
 }
}
const inputs=[$<HTMLInputElement>('px'),$<HTMLInputElement>('py'),$<HTMLInputElement>('pw'),$<HTMLInputElement>('ph')];
const coat=$<HTMLSelectElement>('coat');
const inkableFaces=$('inkable-faces');
const faceInputs=platformFaces.map(face=>{
 const label=document.createElement('label');
 const input=document.createElement('input');
 input.type='checkbox';
 input.id='inkable-'+face;
 const axis={left:'−X',right:'+X',top:'+Y',bottom:'−Y',front:'+Z',back:'−Z'}[face];
 label.title=axis+' in the editor';
 label.append(input,face[0].toUpperCase()+face.slice(1));
 $('inkable-face-options').append(label);
 input.onchange=()=>{
  if(selected===null)return;
  const next=cloneCourse(course),platform=next.platforms[selected];
  const appearance={...platform[8]};
  const sealed=new Set(appearance.uninkableFaces);
  if(input.checked)sealed.delete(face);
  else sealed.add(face);
  if(sealed.size)appearance.uninkableFaces=platformFaces.filter(face=>sealed.has(face));
  else delete appearance.uninkableFaces;
  platform[8]=Object.keys(appearance).length?appearance:null;
  mutate(next);
 };
 return {face,input,label};
});
const projectionMode=$<HTMLSelectElement>('projection-mode');
const textureInput=$<HTMLSelectElement>('wall-texture');
const tintInput=$<HTMLInputElement>('wall-tint');
const defaultTint=$<HTMLButtonElement>('wall-tint-reset');
for(const [value,label] of Object.entries(wallTextures))textureInput.add(new Option(label,value));
const patrolSides=['left','right'] as const;
const patrolInputs={left:$<HTMLInputElement>('patrol-left'),right:$<HTMLInputElement>('patrol-right')};
const patrolMargin=(c:Course,i:number)=>isSalmon(c.enemies[i].kind)?enemyStats[c.enemies[i].kind].width*.38:0;
function patrolHandles(c:Course,i:number){
 const points=patrolEndpoints(c,i,patrolMargin(c,i));
 const left=screen(points.left,c.enemies[i].y);
 const right=screen(points.right,c.enemies[i].y);
 const overlap=right.x-left.x<18;
 left.y-=38+(overlap?7:0);
 right.y-=38-(overlap?7:0);
 return {left,right};
}
$('move-block').onclick=()=>{pickedFace=undefined;sync();};
function sync(){
 if(use3d&&course.square)get3d();
 const show3d=!!course.square&&use3d;
 if(!show3d||pickedFace?.index!==selected)pickedFace=undefined;
 $('layer-filter-row').hidden=!show3d;
 $('move-block').hidden=!pickedFace;
 const inset=$<HTMLButtonElement>('inset-ledge');
 const host=pickedFace&&course.platforms[pickedFace.index];
 inset.hidden=!pickedFace||pickedFace.face==='top'||pickedFace.face==='bottom'||!host||
  host[4]==='invisible'||host[4]==='glass'||!(host[8]?.fixedDepth||host[8]?.layer==='background');
 inset.disabled=course.platforms.length>=120;
 inset.title=host?.[8]?.fixedDepth?'Place a 2 × 1 × 2 ledge and change this building to Background':'Place a 2 × 1 × 2 playable ledge inside this face at the clicked point';
 inset.textContent=host?.[8]?.fixedDepth?'+ Inset · make background':'+ Inset ledge';
 for(const row of faceInputs)row.label.classList.toggle('picked',row.face===pickedFace?.face);
 placeSpawnButton.hidden=!show3d||marker?.kind!=='start';
 if(placeSpawnButton.hidden)placingSpawn=false;
 placeSpawnButton.setAttribute('aria-pressed',String(placingSpawn));
 placeSpawnButton.textContent=placingSpawn?'Cancel placement':'Place spawn on surface';
 canvas3d.hidden=!show3d;
 canvas.style.visibility=show3d?'hidden':'visible';
 viewButton.hidden=!course.square;
 viewButton.setAttribute('aria-pressed',String(show3d));
 viewButton.textContent=show3d?'Side view':'3D view';
 $('snap').textContent=snap?(show3d?'Snap · 4-unit grid':'Snap on'):'Snap off';
 editorHelp.textContent=placingSpawn?'Click the top face of a solid platform':show3d?'Drag to orbit · Right drag to pan · Scroll to zoom · Click a face to edit it or add a block against it · Move block shows the axes':sideHelp;
 $('depth-properties').hidden=!course.square;
 $('add-glass').hidden=!course.square;
 $('ghost-row').hidden=$('marker-row').hidden=!course.square;
 ghostFloor.checked=!!course.ghostFloor;
 const addMarker=$<HTMLButtonElement>('add-marker');
 addMarker.hidden=!course.square;
 addMarker.disabled=selected===null||course.platforms[selected][4]==='glass'||course.puzzles.length>=3;
 addMarker.textContent=course.puzzles.length?'+ Add next marker':'+ Add launch pad';
 addMarker.title='Select a ledge first. The last marker is the launch pad.';
 const entries=courseMarkers(course);
 markerSelect.replaceChildren(new Option('Select an object…',''));
 for(const [i,entry] of entries.entries()){
  markerSelect.add(new Option(entry.label,String(i)));
  if(marker?.kind===entry.marker.kind&&marker.index===entry.marker.index)markerSelect.value=String(i);
 }
 $('remove-marker').hidden=!course.square||marker?.kind!=='puzzle';
 $('move-row').hidden=!course.square||!marker;
 if(course.square&&marker){
  moveSelect.replaceChildren(new Option('Choose a platform…',''));
  for(const [i,b] of course.platforms.entries()){
   if(b[4]==='glass'||(i===0&&course.ghostFloor))continue;
   moveSelect.add(new Option('Platform '+(i+1)+' · Y '+round(b[1]),String(i)));
  }
 }
 const glass=coat.querySelector<HTMLOptionElement>('option[value=glass]')!;
 glass.hidden=!course.square;glass.disabled=!course.square||selected===0;
 const prop=marker&&isProp(marker)?marker:null;
 $('prop-properties').hidden=!prop;
 $('browser-draft').hidden=!legacy[index]||JSON.stringify(legacy[index])===lastSaved[index];
 $<HTMLButtonElement>('add-gate').disabled=!!course.gate;
 $<HTMLButtonElement>('add-egg').disabled=(course.eggs?.length??0)>=60;
 $<HTMLButtonElement>('add-crate').disabled=(course.crates?.length??0)>=60;
 enemyButton.disabled=course.enemies.length>=60;
 $<HTMLButtonElement>('save').disabled=!published||publishing;
 $('empty').hidden=selected!==null||marker!==null;
 $('platform-properties').hidden=selected===null;
 $('marker-properties').hidden=marker===null||!!prop;
 $('patrol-properties').hidden=marker?.kind!=='enemy';
 if(marker?.kind==='enemy'){
  const limits=patrolEndpoints(course,marker.index,patrolMargin(course,marker.index));
  for(const side of patrolSides){
   if(document.activeElement!==patrolInputs[side])patrolInputs[side].value=String(round(limits[side]));
  }
 }
 if(selected!==null){
  const b=course.platforms[selected];
  $('selected-title').textContent='Ledge '+(selected+1);
  inputs.forEach((input,i)=>{if(document.activeElement!==input)input.value=String(round(b[i] as number));});
  coat.value=b[4]??'';
  const sealed=b[4]==='glass'||b[4]==='invisible'||b[4]==='sealed';
  inkableFaces.hidden=sealed||!!b[8]?.layer;

  for(const {face,input,label} of faceInputs){
   input.disabled=sealed;
   label.hidden=!course.square&&(face==='front'||face==='back');
   input.checked=!b[8]?.uninkableFaces?.includes(face);
  }
  projectionMode.disabled=b[4]==='glass'||b[4]==='invisible'||selected===0;
  projectionMode.value=b[8]?.layer??(b[4]==='glass'||b[8]?.fixedDepth?'fixed':'aligned');
  textureInput.disabled=b[4]==='glass'||b[4]==='invisible';
  tintInput.disabled=b[4]==='invisible';
  textureInput.value=b[8]?.texture??'';
  tintInput.value=b[8]?.color??(b[4]==='glass'?'#6ddeef':'#ffffff');
  defaultTint.disabled=!b[8]?.color;
  if(course.square){
   const {z,depth}=squarePlatform(course,selected);
   if(document.activeElement!==positionZ)positionZ.value=String(round(z));
   if(document.activeElement!==sizeZ)sizeZ.value=String(round(depth));
  }
 }else if(marker){
  const entry=courseMarkers(course).find(m=>m.marker.kind===marker!.kind&&m.marker.index===marker!.index)!;
  if(prop){
   const crate=prop.kind==='crate';
   $('prop-title').textContent=prop.kind==='egg'?'Golden egg '+(prop.index+1):crate?'Crate '+(prop.index+1):'Locked door';
   $('prop-position').textContent='X '+round(entry.x)+' · Y '+round(entry.y);
   $('has-key-row').hidden=!crate;
   $('gate-height-row').hidden=$('key-source-row').hidden=prop.kind!=='gate';
   $('remove-prop').textContent=prop.kind==='egg'?'Delete egg':crate?'Delete crate':'Delete door';
   if(crate)keyBox.checked=!!course.crates![prop.index].key;
   else if(prop.kind==='gate'){
    if(document.activeElement!==gateHeight)gateHeight.value=String(round(course.gate!.height));
    keySource.replaceChildren(new Option('Choose a crate…',''));
    for(const [i,box] of (course.crates??[]).entries()){
     const opt=new Option('Crate '+(i+1)+' · X '+round(box.x),String(i));
     keySource.add(opt);
     if(box.key)keySource.value=String(i);
    }
   }
  }
  $('marker-title').textContent=entry.label;
  const markerY=course.square&&marker.kind==='start'?resolveSquareSpawn(course).y:entry.y;
  const z=course.square&&marker.kind==='start'?' · Z '+round(resolveSquareSpawn(course).z):'';
  $('marker-position').textContent='X '+round(entry.x)+' · Y '+round(markerY)+z;
 }
 $<HTMLButtonElement>('undo').disabled=!undo.length;
 $<HTMLButtonElement>('redo').disabled=!redo.length;
 if(!drag)markDraft();
 draw();
}
function fit(){
 if(use3d&&course.square)get3d()?.fit(course);
 const left=Math.min(...course.platforms.map(b=>b[0])),right=Math.max(...course.platforms.map(b=>b[0]+b[2]));
 const bottom=Math.min(...course.platforms.map(b=>b[1]-b[3]));
 const top=Math.max(...course.platforms.map(b=>b[1]),...(course.crates??[]).map(c=>c.y+crateSize),course.gate?course.gate.y+course.gate.height:-Infinity);
 scale=clamp(Math.min((width-90)/(right-left),(height-110)/(top-bottom)),3,80);ox=width/2-(left+right)/2*scale;oy=height/2+(top+bottom)/2*scale;draw();
}
function resize(){
 const r=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio,2);
 width=r.width;height=r.height;canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);fit();
}
function rect(b:Platform){const a=screen(b[0],b[1]);return {x:a.x,y:a.y,w:b[2]*scale,h:b[3]*scale};}
function handlePoints(b:Platform){
 const r=rect(b),x=r.x,y=r.y,w=r.w,h=r.h;
 return {nw:[x,y],n:[x+w/2,y],ne:[x+w,y],e:[x+w,y+h/2],se:[x+w,y+h],s:[x+w/2,y+h],sw:[x,y+h],w:[x,y+h/2]} as Record<Handle,[number,number]>;
}
function objectRect(prop:Prop){
 const bounds=propBounds(course,prop);
 const p=screen(bounds.x+bounds.width/2,bounds.y);
 const w=Math.max(12,bounds.width*scale),h=Math.max(12,bounds.height*scale);
 return {x:p.x-w/2,y:p.y-h,w,h};
}
function drawProp(prop:Prop,active:boolean){
 const {x,y,w,h}=objectRect(prop);
 const box=prop.kind==='crate';
 const key=box&&course.crates![prop.index].key;
 ctx.save();
 ctx.translate(x,y);
 if(prop.kind==='egg'){
  ctx.fillStyle='#ffc641';ctx.strokeStyle=active?'#fff':'#9e592f';ctx.lineWidth=2;
  ctx.beginPath();ctx.ellipse(w/2,h/2,w/2,h/2,0,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.restore();return;
 }
 ctx.fillStyle=box?'#9e592f':'#19242f';
 ctx.fillRect(0,0,w,h);
 ctx.strokeStyle=box?'#f0b571':'#df974f';ctx.lineWidth=clamp(w*.10,1.3,5);
 if(box){
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(w,h);ctx.moveTo(0,h);ctx.lineTo(w,0);ctx.stroke();
 }else{
  const gap=Math.max(5,scale*.54);
  for(let v=gap/2;v<h;v+=gap)ctx.fillRect(0,v,w,1);
  ctx.fillStyle='#de984b';
  for(let v=gap/2;v<h;v+=gap)ctx.fillRect(.12*w,v,.76*w,Math.min(4,gap*.28));
 }
 ctx.strokeStyle=key?'#ffdb69':box?'#f2b269':'#8698a4';
 ctx.strokeRect(0,0,w,h);
 if(key||!box){
  const r=clamp(w*.32,5,12),cy=h/2;
  ctx.fillStyle='#172637';ctx.beginPath();ctx.arc(w/2,cy,r,0,2*Math.PI);ctx.fill();
  ctx.strokeStyle='#ffdc69';ctx.lineWidth=Math.max(1.5,r*.21);
  ctx.beginPath();ctx.arc(w/2,cy-r*.26,r*.3,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.moveTo(w/2,cy);ctx.lineTo(w/2,cy+r*.6);ctx.lineTo(w/2+r*.35,cy+r*.6);ctx.stroke();
 }
 if(active){
  ctx.strokeStyle='#76f5d6';ctx.lineWidth=2;ctx.strokeRect(-3,-3,w+6,h+6);
  ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.fillStyle='#76f5d6';
  ctx.fillText(box?'CRATE '+(prop.index+1):'LOCKED DOOR',w/2,-9);
 }
 ctx.restore();
}
function draw(){
 if(use3d&&course.square&&view3d){view3d.update(course,selected,grid,snap,marker,pickedFace?.face,layerFilter.value);return;}
 ctx.clearRect(0,0,width,height);ctx.fillStyle='#102631';ctx.fillRect(0,0,width,height);
 if(grid){
  const unit=scale*gridSize,major=scale*2;
  for(const [step,color] of [[unit,'#1d3742'],[major,'#30515c']] as const){
   if(step<5)continue;
   ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=1;
   for(let x=((ox%step)+step)%step;x<width;x+=step){ctx.moveTo(x,0);ctx.lineTo(x,height);}
   for(let y=((oy%step)+step)%step;y<height;y+=step){ctx.moveTo(0,y);ctx.lineTo(width,y);}
   ctx.stroke();
  }
  ctx.strokeStyle='#557b7c';ctx.beginPath();ctx.moveTo(0,oy);ctx.lineTo(width,oy);ctx.moveTo(ox,0);ctx.lineTo(ox,height);ctx.stroke();
 }
 for(const [i,b] of course.platforms.entries()){
  if(i===0&&course.ghostFloor)continue;
  const r=rect(b),c=b[4]==='hostile'?'#bc76ff':b[4]==='friendly'||b[4]==='wall'?'#ff9c23':'#a4afb0';
  ctx.fillStyle=b[4]==='invisible'?'#ed8cec2c':b[8]?.color?(b[8].color+(b[4]==='glass'?'45':'95')):b[4]==='glass'?'#69daf32b':i===selected?'#305967':'#203e4c';ctx.fillRect(r.x,r.y,r.w,r.h);
  ctx.strokeStyle=i===selected?'#76f5d6':b[4]==='invisible'?'#e59ee8':b[4]==='glass'?'#8deaff':'#6c8690';ctx.lineWidth=i===selected?2:1;ctx.strokeRect(r.x,r.y,r.w,r.h);
  ctx.fillStyle=c;ctx.fillRect(r.x,r.y,r.w,Math.min(5,r.h));
  if(b[4]==='sealed'){
   ctx.save();
   ctx.beginPath();ctx.rect(r.x+1,r.y+1,r.w-2,r.h-2);ctx.clip();
   ctx.fillStyle='#263444';ctx.fillRect(r.x,r.y,r.w,r.h);
   ctx.strokeStyle='#edbb61';ctx.lineWidth=3;ctx.beginPath();
   for(let d=-r.h;d<r.w;d+=13){ctx.moveTo(r.x+d,r.y+r.h);ctx.lineTo(r.x+d+r.h,r.y);}
   ctx.stroke();ctx.restore();
  }
  if(b[4]==='wall'){ctx.fillRect(r.x,r.y,Math.min(5,r.w),r.h);ctx.fillRect(r.x+r.w-4,r.y,4,r.h);}
  if(r.w>25&&r.h>16){ctx.fillStyle='#b7c8c5';ctx.font='10px system-ui';ctx.fillText(String(i+1),r.x+6,r.y+15);}
 }
 for(const entry of courseMarkers(course)){
  const p=screen(entry.x,entry.y),active=marker?.kind===entry.marker.kind&&marker?.index===entry.marker.index,colour=entry.marker.kind==='start'?'#76f5d6':entry.marker.kind==='puzzle'?'#ffc957':'#bc76ff';
  if(isProp(entry.marker)){drawProp(entry.marker,active);continue;}
  ctx.fillStyle=colour;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-6,p.y-10);ctx.lineTo(p.x+6,p.y-10);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.arc(p.x,p.y-11,active?8:5,0,Math.PI*2);ctx.fill();if(active){ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();}
  ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.fillText(entry.label,p.x,p.y-20);ctx.textAlign='start';
 }
 if(marker?.kind==='enemy'){
  const points=patrolHandles(course,marker.index);
  const left=points.left,right=points.right,y=screen(0,course.enemies[marker.index].y).y-38;
  ctx.save();
  ctx.strokeStyle='#adf44e';ctx.lineWidth=2;ctx.setLineDash([4,3]);
  ctx.beginPath();ctx.moveTo(left.x,y);ctx.lineTo(right.x,y);ctx.stroke();
  ctx.setLineDash([]);
  for(const side of patrolSides){
   const pt=points[side];
   ctx.beginPath();ctx.moveTo(pt.x,y+7);ctx.lineTo(pt.x,y+15);ctx.stroke();
   ctx.fillStyle='#adf44e';ctx.fillRect(pt.x-5,pt.y-5,10,10);
   ctx.strokeStyle='#102631';ctx.strokeRect(pt.x-5,pt.y-5,10,10);
   ctx.strokeStyle='#adf44e';
  }
  ctx.restore();
 }
 if(selected!==null){
  ctx.fillStyle='#76f5d6';ctx.strokeStyle='#122b38';ctx.lineWidth=1;
  for(const [x,y] of Object.values(handlePoints(course.platforms[selected]))){ctx.fillRect(x-4,y-4,8,8);ctx.strokeRect(x-4,y-4,8,8);}
 }
}
function history(before:Course){undo.push(before);if(undo.length>80)undo.shift();redo=[];}
function mutate(next:Course){history(cloneCourse(course));course=next;sync();}
function pointer(e:PointerEvent){const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
canvas.addEventListener('pointerdown',e=>{
 if(e.button!==0&&e.button!==1)return;e.preventDefault();const at=pointer(e),p=world(at.x,at.y);
 const before=cloneCourse(course);
 const start=(type:Drag['type'],handle?:Handle)=>{drag={pointer:e.pointerId,type,before,x:at.x,y:at.y,viewX:ox,viewY:oy,handle,changed:false};canvas.setPointerCapture(e.pointerId);};
 if(space||e.button===1){start('pan');return;}
 if(marker?.kind==='enemy'){
  const points=patrolHandles(course,marker.index);
  const side=patrolSides.find(side=>Math.hypot(points[side].x-at.x,points[side].y-at.y)<7);
  if(side){
   start('patrol');
   if(drag)drag.side=side;
   return;
  }
 }
 if(selected!==null){const near=handles.find(h=>{const pt=handlePoints(course.platforms[selected!])[h];return Math.hypot(pt[0]-at.x,pt[1]-at.y)<10;});if(near){start('resize',near);return;}}
 const entries=courseMarkers(course);
 const m=entries.find(({marker})=>{
  if(!isProp(marker))return false;
  const bounds=objectRect(marker);
  return at.x>=bounds.x&&at.x<=bounds.x+bounds.w&&at.y>=bounds.y&&at.y<=bounds.y+bounds.h;
 })??entries.find(m=>{const q=screen(m.x,m.y);return !isProp(m.marker)&&Math.hypot(q.x-at.x,q.y-11-at.y)<11;});
 if(m){marker=m.marker;selected=null;start('marker');sync();return;}
 const hit=course.platforms.reduce((last,b,i)=>!(i===0&&course.ghostFloor)&&p.x>=b[0]&&p.x<=b[0]+b[2]&&p.y<=b[1]&&p.y>=b[1]-b[3]?i:last,-1);
 selected=hit>=0?hit:null;marker=null;if(selected!==null)start('move');sync();
});
canvas.addEventListener('pointermove',e=>{
 if(e.pointerId!==drag?.pointer)return;
 const at=pointer(e),dx=(at.x-drag.x)/scale,dy=(drag.y-at.y)/scale;
 if(drag.type==='pan'){ox=drag.viewX+at.x-drag.x;oy=drag.viewY+at.y-drag.y;draw();return;}
 if(Math.hypot(at.x-drag.x,at.y-drag.y)<3&&!drag.changed)return;
 drag.changed=true;
 if(drag.type==='patrol'&&drag.side&&marker?.kind==='enemy'){
  const margin=patrolMargin(drag.before,marker.index);
  const from=patrolEndpoints(drag.before,marker.index,margin)[drag.side];
  course=movePatrolEnd(drag.before,marker.index,drag.side,snapped(from+dx),margin);
  sync();return;
 }
 if(drag.type==='marker'&&marker){
  const from=courseMarkers(drag.before).find(entry=>entry.marker.kind===marker!.kind&&entry.marker.index===marker!.index)!;
  course=moveMarker(drag.before,marker,snapped(from.x+dx),from.y+dy);
  sync();return;
 }
 if(selected===null)return;
 const old=drag.before.platforms[selected],next=[...old] as Platform;
 if(drag.type==='move'){next[0]=snapped(old[0]+dx);next[1]=snapped(old[1]+dy);}
 else if(drag.handle){
  let l=old[0],r=l+old[2],t=old[1],b=t-old[3];
  if(drag.handle.includes('w'))l=Math.min(r-.8,snapped(l+dx));
  if(drag.handle.includes('e'))r=Math.max(l+.8,snapped(r+dx));
  if(drag.handle.includes('n'))t=Math.max(b+.4,snapped(t+dy));
  if(drag.handle.includes('s'))b=Math.min(t-.4,snapped(b+dy));
  next[0]=round(l);next[1]=round(t);next[2]=round(r-l);next[3]=round(t-b);
 }
 if(next[2]<=150&&next[3]<=100)course=changePlatform(drag.before,selected,next);sync();
});
function endDrag(e:PointerEvent){if(drag?.pointer!==e.pointerId)return;const before=drag.before,changed=drag.changed;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);drag=null;if(changed)history(before);sync();}
canvas.addEventListener('pointerup',endDrag);canvas.addEventListener('pointercancel',endDrag);
function addProp(kind:Prop['kind'],at?:{x:number;y:number}){
 if(kind==='egg'&&(course.eggs?.length??0)>=60)return;
 if(kind==='gate'&&course.gate)return;
 if(kind==='crate'&&(course.crates?.length??0)>=60)return;
 const ledge=selected===null?null:course.platforms[selected];
 const target=at??(ledge?{x:ledge[0]+ledge[2]/2,y:ledge[1]}:world(width/2,height/2));
 const next=cloneCourse(course);
 const prop:Prop={kind,index:0};
 if(kind==='crate'){
  next.crates??=[];
  prop.index=next.crates.push({x:target.x,y:target.y})-1;
 }else if(kind==='egg'){
  next.eggs??=[];prop.index=next.eggs.push({x:target.x,y:target.y})-1;
 }else next.gate={x:target.x,y:target.y,height:3.2};
 let placed=moveMarker(next,prop,snapped(target.x),target.y);
 // For a button click, prefer a free spot near the selected ledge's center.
 if(!at){
  const deck=propBounds(placed,prop).y;
  const span=kind==='egg' ? .72:kind==='gate'?gateWidth:crateSize;
  for(let i=0;i<130;i++){
   const shift=Math.ceil(i/2)*(i%2?1:-1)*.8;
   const attempt=moveMarker(next,prop,snapped(target.x+shift),deck);
   const r=propBounds(attempt,prop);
   if(r.y!==deck||Math.abs(r.x+span/2-target.x-shift)>.45)continue;
   if(courseMarkers(course).some(e=>Math.abs(e.y-deck)<.001&&Math.abs(e.x-r.x-span/2)<1.2))continue;
   if(course.platforms.some(([x,top,w,h])=>x<r.x+span&&x+w>r.x&&top>deck+.001&&top-h<deck+r.height-.001))continue;
   placed=attempt;break;
  }
 }
 marker=prop;selected=null;mutate(placed);
 message(kind==='egg'?'Drag the golden egg onto a ledge.':kind==='gate'?'Drag the door into place and choose its key crate.':'Drag the crate along a ledge or onto another platform.');
}
for(const [id,kind] of [['add-egg','egg'],['add-crate','crate'],['add-gate','gate']] as const){
 $(id).onclick=()=>addProp(kind);
 $(id).ondragstart=e=>e.dataTransfer?.setData(propDragType,kind);
}
function placeEnemy(kind:EnemyKind,at?:{x:number;y:number}){
 const deck=selected===null?undefined:course.platforms[selected];
 const target=at??(deck?{x:deck[0]+deck[2]/2,y:deck[1]}:world(width/2,height/2));
 const next=addEnemy(course,kind,snapped(target.x),target.y);
 if(next===course)return;
 marker={kind:'enemy',index:next.enemies.length-1};
 selected=null;
 mutate(next);
 message(enemyStats[kind].name+' added to the draft.');
}
enemyButton.onclick=()=>placeEnemy(enemyKind.value as EnemyKind);
enemyButton.ondragstart=e=>e.dataTransfer?.setData(enemyDragType,enemyKind.value);
canvas.ondragover=e=>{
 if(e.dataTransfer?.types.some(type=>type===propDragType||type===enemyDragType))e.preventDefault();
};
canvas.ondrop=e=>{
 e.preventDefault();
 const kind=e.dataTransfer?.getData(propDragType);
 const enemy=e.dataTransfer?.getData(enemyDragType);
 const bounds=canvas.getBoundingClientRect();
 const at=world(e.clientX-bounds.left,e.clientY-bounds.top);
 if(kind==='egg'||kind==='crate'||kind==='gate')addProp(kind,at);
 else if(enemy&&Object.hasOwn(enemyStats,enemy))placeEnemy(enemy as EnemyKind,at);
};
$('remove-enemy').onclick=()=>{
 if(marker?.kind!=='enemy')return;
 const index=marker.index;
 const clearsGuard=course.puzzles.some(puzzle=>puzzle.guard===index);
 marker=null;
 mutate(removeEnemy(course,index));
 message(clearsGuard?'Enemy removed and its guard requirement cleared.':'Enemy removed from the draft.');
};
keyBox.onchange=()=>{
 if(marker?.kind!=='crate')return;
 mutate(chooseKey(course,keyBox.checked?marker.index:null));
 message(course.gate&&!keyBox.checked?'Pick another crate to hold the door key.':'Key assignment updated.');
};
keySource.onchange=()=>mutate(chooseKey(course,keySource.value===''?null:Number(keySource.value)));
gateHeight.onchange=()=>{
 if(!course.gate)return;
 const next=cloneCourse(course);
 if(Number.isFinite(gateHeight.valueAsNumber))next.gate!.height=round(clamp(gateHeight.valueAsNumber,1.2,100));
 gateHeight.value=String(next.gate!.height);
 mutate(next);
};
$('remove-prop').onclick=()=>{
 if(!marker||!isProp(marker))return;
 const next=removeProp(course,marker);
 marker=null;mutate(next);
 if(course.gate&&!course.crates?.some(c=>c.key))message('Choose another key crate for the door.');
};
function zoom(factor:number,x=width/2,y=height/2){if(use3d&&course.square){view3d?.zoom(factor);return;}const p=world(x,y);scale=clamp(scale*factor,3,120);ox=x-p.x*scale;oy=y+p.y*scale;draw();}
canvas.addEventListener('wheel',e=>{e.preventDefault();const r=canvas.getBoundingClientRect();zoom(Math.exp(-e.deltaY*.001),e.clientX-r.left,e.clientY-r.top);},{passive:false});
selector.onchange=()=>{saved[index]=cloneCourse(course);index=Number(selector.value);course=cloneCourse(saved[index]);selected=null;marker=null;layerFilter.value='all';undo=[];redo=[];use3d=!!course.square;fit();sync();};
for(const input of inputs)input.addEventListener('change',()=>{
 if(selected===null)return;const values=inputs.map(i=>i.valueAsNumber);
 if(values.some(v=>!Number.isFinite(v))){sync();return;}
 const [x,y,w,h]=values,b=course.platforms[selected];mutate(changePlatform(course,selected,[round(x),round(y),clamp(w,.8,150),clamp(h,.4,100),b[4]]));
});
for(const side of patrolSides)patrolInputs[side].onchange=()=>{
 if(marker?.kind!=='enemy')return;
 const input=patrolInputs[side];
 const margin=patrolMargin(course,marker.index);
 if(Number.isFinite(input.valueAsNumber))mutate(movePatrolEnd(course,marker.index,side,round(input.valueAsNumber),margin));
 input.value=String(round(patrolEndpoints(course,marker.index,margin)[side]));
};
viewButton.onclick=()=>{use3d=!use3d;sync();if(use3d)view3d?.fit(course);};
function movePlatformDepth(before:Course,next:Course,index:number,z:number){
 const start=before.start;
 if(start.z!==undefined&&squareDeckAt(before,start.x,start.y,start.z)===index){
  next.start.z=start.z+z-squarePlatform(before,index).z;
 }
 next.platforms[index][6]=z;
}
for(const [input,field] of [[positionZ,6],[sizeZ,7]] as const)input.onchange=()=>{
 if(selected===null||!course.square)return;
 if(!Number.isFinite(input.valueAsNumber)){sync();return;}
 const next=cloneCourse(course);
 const value=round(clamp(input.valueAsNumber,Number(input.min),Number(input.max)));
 if(field===6)movePlatformDepth(course,next,selected,value);
 else {
  next.platforms[selected][field]=value;
  const start=course.start;
  if(start.z!==undefined&&squareDeckAt(course,start.x,start.y,start.z)===selected){
   const {z,depth}=squarePlatform(next,selected);
   next.start.z=clamp(start.z,z-depth/2+.18,z+depth/2-.18);
  }
 }
 mutate(next);
};
coat.onchange=()=>{
 if(selected===null)return;
 const next=cloneCourse(course);
 next.platforms[selected][4]=(coat.value||null) as Platform[4];
 mutate(cloneCourse(next));
};
function editWallAppearance(field:'texture'|'color',value:string){
 if(selected===null)return;
 const next=cloneCourse(course),platform=next.platforms[selected];
 const appearance={...platform[8]};
 if(field==='texture')appearance.texture=(value||undefined) as keyof typeof wallTextures|undefined;
 else appearance.color=value||undefined;
 if(!appearance.texture)delete appearance.texture;
 if(!appearance.color)delete appearance.color;
 platform[8]=Object.keys(appearance).length?appearance:null;
 mutate(cloneCourse(next));
}
projectionMode.onchange=()=>{
 if(selected===null||!course.square)return;
 const next=cloneCourse(course),platform=next.platforms[selected];
 const appearance={...platform[8]};
 delete appearance.faceProjection;
 delete appearance.layer;
 if(projectionMode.value==='background'||projectionMode.value==='foreground')appearance.layer=projectionMode.value;
 if(projectionMode.value==='fixed')appearance.fixedDepth=true;
 else delete appearance.fixedDepth;
 platform[8]=Object.keys(appearance).length?appearance:null;
 layerFilter.value='all';
 mutate(cloneCourse(next));
};
textureInput.onchange=()=>editWallAppearance('texture',textureInput.value);
tintInput.onchange=()=>editWallAppearance('color',tintInput.value);
defaultTint.onclick=()=>editWallAppearance('color','');

$('inset-ledge').onclick=()=>{
 if(!pickedFace||course.platforms.length>=120)return;
 const {index,face,point}=pickedFace;
 const next=cloneCourse(course);
 const host=next.platforms[index];
 if(!host[8]?.layer){
  const appearance={...host[8],layer:'background' as const};
  delete appearance.fixedDepth;
  delete appearance.faceProjection;
  host[8]=appearance;
 }
 next.platforms.push(insetLedge(course,index,face,point));
 selected=next.platforms.length-1;
 layerFilter.value='all';
 mutate(next);
 message('Inset ledge added. Choose Midground under Show to edit it without scenery.');
};
function placeAgainstFace(block:Platform,base:ReturnType<typeof squarePlatform>){
 const face=pickedFace?.face??'top';
 const w=block[2],h=block[3],depth=block[7]??w;
 const point=pickedFace?.point??base;
 const center=(value:number,origin:number,span:number,size:number)=>{
  const limit=Math.max(0,(span-size)/2);
  return origin+clamp(Math.round(value-origin),-limit,limit);
 };
 const x=face==='left'?base.x-(base.width+w)/2:face==='right'?base.x+(base.width+w)/2:center(point.x,base.x,base.width,w);
 const z=face==='front'?base.z+(base.depth+depth)/2:face==='back'?base.z-(base.depth+depth)/2:center(point.z,base.z,base.depth,depth);
 const y=face==='top'?base.y+base.height/2+h:face==='bottom'?base.y-base.height/2:center(point.y,base.y,base.height,h)+h/2;
 block[0]=round(x-w/2);
 block[1]=round(y);
 block[6]=round(z);
 block[7]=depth;
}
function addPlatform(w:number,h:number,surface:Platform[4],topOffset=0){
 const at=world(width/2,height/2),next=cloneCourse(course);
 if(course.square){
  layerFilter.value='all';
  const deck=squarePlatform(course,0);
  const base=selected!==null?squarePlatform(course,selected):deck;
  const top=selected!==null?base.y+base.height/2:course.start.y;
  const block:Platform=[round(base.x-w/2),round(top+h),w,h,surface,null,base.z,w];
  if(pickedFace)placeAgainstFace(block,base);
  next.platforms.push(block);
 }else next.platforms.push([snapped(at.x-w/2),snapped(at.y+topOffset),w,h,surface]);
 selected=next.platforms.length-1;
 marker=null;
 mutate(next);
}
$('add').onclick=()=>addPlatform(squareGridSize,course.square?squareGridSize:1,'friendly');
$('add-wall').onclick=()=>addPlatform(1.2,4.8,'sealed',2.4);
$('add-invisible').onclick=()=>addPlatform(squareGridSize,.6,'invisible');
$('add-glass').onclick=()=>addPlatform(3,2.5,'glass');
$('duplicate').onclick=()=>{
 if(selected===null||course.platforms.length>=120)return;
 const next=cloneCourse(course),b=[...next.platforms[selected]] as Platform;
 if(course.square){
  const base=squarePlatform(course,selected);
  b[7]=base.depth;
  placeAgainstFace(b,base);
 }else{
  b[0]=snapped(b[0]+1.5);
  b[1]=snapped(b[1]+2);
 }
 next.platforms.push(b);
 selected=next.platforms.length-1;
 mutate(next);
};
$('delete').onclick=()=>{if(selected===null)return;const next=removePlatform(course,selected);if(!next){
 if(course.square&&selected===0){ghostFloor.checked=true;changeFloor();return;}
 message('Select an attached object to move or delete it first.');return;
 }selected=null;mutate(next);};
function undoEdit(){if(!undo.length)return;redo.push(cloneCourse(course));course=undo.pop()!;selected=null;marker=null;sync();}
function redoEdit(){if(!redo.length)return;undo.push(cloneCourse(course));course=redo.pop()!;selected=null;marker=null;sync();}
$('undo').onclick=undoEdit;$('redo').onclick=redoEdit;
$('grid').onclick=()=>{grid=!grid;$('grid').textContent=grid?'Grid on':'Grid off';$('grid').setAttribute('aria-pressed',String(grid));draw();};
$('snap').onclick=()=>{snap=!snap;$('snap').textContent=snap?'Snap on':'Snap off';$('snap').setAttribute('aria-pressed',String(snap));draw();};
$('fit').onclick=fit;$('zoom-in').onclick=()=>zoom(1.2);$('zoom-out').onclick=()=>zoom(1/1.2);
function checkDraft(){
 const problem=courseProblem(course);
 if(problem)message(problem);
 return !problem;
}
async function save(){
 if(!published||publishing||!checkDraft())return;
 const which=index,snapshot=cloneCourse(course);
 publishing=true;
 sync();message('Saving to world…');
 try{
  await publishCourse(which,snapshot,lastSaved[which]);
  published[which]=snapshot;
  lastSaved[which]=JSON.stringify(snapshot);
  message('Published '+snapshot.name+'. Players will see the changes when they load the game.');
 }catch(error){message((error as Error).message);}
 finally{publishing=false;sync();}
}
$('save').onclick=save;
$('play').onclick=()=>{
 if(!checkDraft())return;
 const preview=window.open(previewCourse(index,course),'_blank');
 message(preview?'Playtesting this draft. The shared world is unchanged.':'Allow pop-ups to open the playtest.');
};
$('browser-draft').onclick=()=>{
 selected=null;marker=null;
 mutate(cloneCourse(legacy[index]));fit();
 message('Old browser draft loaded. Review it, then save to publish.');
};
window.addEventListener('beforeunload',event=>{
 if(saved.some((draft,i)=>JSON.stringify(i===index?course:draft)!==lastSaved[i])){
  event.preventDefault();event.returnValue=true;
 }
});
$('restore').onclick=()=>{selected=null;marker=null;mutate(cloneCourse(courses[index]));fit();message('Original layout loaded as a draft. Save to World to publish it.');};
$('export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(course,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='splatformer-course-'+(index+1)+'.json';a.click();URL.revokeObjectURL(url);};
$<HTMLInputElement>('import').onchange=async e=>{const input=e.target as HTMLInputElement,file=input.files?.[0];if(!file)return;try{const data=JSON.parse(await file.text());if(!validCourse(data))throw new Error('Invalid level JSON.');selected=null;marker=null;mutate(cloneCourse(data));fit();message('Imported as a draft. Save to World to publish it.');}catch(error){message((error as Error).message);}input.value='';};
window.addEventListener('keydown',e=>{
 if(e.target instanceof HTMLElement&&e.target.closest('input,select,textarea,[contenteditable]'))return;
 if(e.code==='Space'){space=true;e.preventDefault();}
 if((e.metaKey||e.ctrlKey)&&e.code==='KeyZ'){e.preventDefault();if(e.shiftKey)redoEdit();else undoEdit();}
 if(e.code!=='Delete'&&e.code!=='Backspace')return;
 const button=marker?.kind==='enemy'?'remove-enemy':marker&&isProp(marker)?'remove-prop':course.square&&marker?.kind==='puzzle'?'remove-marker':selected!==null?'delete':null;
 if(button){e.preventDefault();$(button).click();}
});
window.addEventListener('keyup',e=>{if(e.code==='Space')space=false;});
window.addEventListener('blur',()=>{space=false;});
new ResizeObserver(resize).observe(canvas);
new ResizeObserver(()=>view3d?.resize()).observe(canvas3d);resize();sync();
message(!published?'World offline. Publishing is disabled until you reload.':legacy[index]?'A previous browser draft is available under Level Data.':'Editing the shared world. Playtest before publishing.');
