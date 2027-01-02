/** The mouse and the keyboard. */
import * as T from 'three';
import {type Spot,spotKey,separateSurfaces} from '../corner-blocks.ts';
import {ed,deselect,pieceAt,$,MARKERS,redo,undo,TOOL_KEYS} from './state.ts';
import {canvas,cursor,aim,ray,up,cellAt,look,tiltTo,heading,target,zoomBy,leaveFlat} from './view.ts';
import {refresh,remember,update,change,step} from './draft.ts';
import {MOVES,turnFlat,held,setFlat} from './camera.ts';
import {gizmo,selectFace,deleteSelected,handles,sliding,grabSurface,slideSurface,dropSurface,overSelected} from './surfaces.ts';
import {monsterAt,objectAt,removeMonster,dropObjectAway,grabMonster,grabObject,showMonsters,showObjects,hauling,haulMonster,
 carrying,carryObject,dropMonster,dropObject,markerAt,grabMarker,shiftMarker,dropMarker,removeMarker,shifting} from './placed.ts';
import {cellBox} from './build.ts';
import {pick,onto,apply,outline} from './brush.ts';
import {copySelected,paste} from './clipboard.ts';

/** Remove the monster, object or marker under the pointer, if there is one. */
function removeAt(x:number,y:number){
 const monster=monsterAt(x,y),object=monster?undefined:objectAt(x,y);
 if(monster)removeMonster(monster.index);
 else if(object)dropObjectAway(object);
 const marker=monster||object?undefined:markerAt(x,y);
 if(marker)removeMarker(marker);
 return !!(monster||object||marker);
}
function grabAt(x:number,y:number){
 const monster=monsterAt(x,y),object=monster?undefined:objectAt(x,y);
 if(monster)grabMonster(monster);
 else if(object)grabObject(object);
 const marker=monster||object?undefined:markerAt(x,y);
 if(marker)grabMarker(marker);
 return !!(monster||object||marker);
}

let drag:{button:number;x:number;y:number;moved:boolean;erase:boolean;box:boolean;select?:boolean;from?:Spot;to?:Spot;
 plane?:T.Plane;done:Set<string>}|
 undefined;
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{
 if(gizmo.dragging)return;
 canvas.setPointerCapture(e.pointerId);
 if(ed.tool==='select'&&e.button===0){
  cursor.visible=false;
  // Monsters and objects are picked and dragged like anything else. Shift only adds surfaces.
  if(!e.shiftKey&&!ed.textureSource&&grabAt(e.clientX,e.clientY)){
   if(ed.selected.length){ed.selected=[];refresh();}
   return;
  }
  // Only what is selected can be dragged, so that dragging anywhere else still slides the view.
  if(!e.shiftKey&&!ed.textureSource&&grabSurface(e.clientX,e.clientY,e.altKey))return;
  drag={button:0,x:e.clientX,y:e.clientY,moved:false,erase:false,box:e.shiftKey,select:true,done:new Set()};
  return;
 }
 if(e.button===0&&!e.altKey&&!e.shiftKey){
  if(ed.tool==='erase'?removeAt(e.clientX,e.clientY):grabAt(e.clientX,e.clientY))return;
  if(ed.chosen>=0||ed.picked||ed.marker){deselect();refresh();}
 }
 const erase=e.button===2||ed.tool==='erase';
 drag={button:e.button,x:e.clientX,y:e.clientY,moved:false,erase,box:e.shiftKey,done:new Set()};
 if(e.button!==0)return;
 const found=pick(e.clientX,e.clientY,onto(erase));
 if(!found){drag=undefined;return;}
 if(e.altKey){
  const on=ed.drawing.cells[spotKey(found.spot)];
  const type=on??(ed.flat?undefined:ed.drawing.cells[spotKey(pick(e.clientX,e.clientY,true)!.spot)]);
  if(type){ed.tool='block';ed.type=type;}
  drag=undefined;refresh();return;
 }
 if(ed.surfaces&&!erase&&ed.tool==='block'){
  drag=undefined;
  const key=spotKey(found.spot);
  if(ed.drawing.cells[key]||pieceAt(found.spot)>=0){
   $('status').textContent='Choose an empty grid cell.';
   return;
  }
  const before=JSON.stringify(ed.drawing);
  apply(found.spot,false);
  if(!ed.drawing.cells[key])return;
  ed.selected=separateSurfaces(ed.drawing,[cellBox(found.spot,ed.type)]);
  remember(before);
  ed.tool='select';
  ed.side='top';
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
 else if(shifting)shiftMarker(e.clientX,e.clientY);
 else if(sliding)slideSurface(e.clientX,e.clientY);
 else if(!drag)hover(e.clientX,e.clientY);
 else if(drag.button===0&&!drag.select)paint(e.clientX,e.clientY);
 else moveView(e.clientX,e.clientY);
});
canvas.addEventListener('pointerleave',()=>{$('depth').textContent='';});
function hover(x:number,y:number){
 const monster=monsterAt(x,y),object=!monster&&(objectAt(x,y)??markerAt(x,y));
 canvas.style.cursor=monster?.side?'ew-resize':monster||object?'grab':'';
 cursor.visible=false;
 aim(x,y);
 const hit=ray.intersectObjects(ed.picks,false)[0];
 const point=hit?.point??ray.ray.intersectPlane(new T.Plane(up,0),new T.Vector3());
 const depth=ed.flat?ed.slice:point?.z;
 $('depth').textContent=depth===undefined?'':'Depth '+depth.toFixed(2)+' m';
 if(ed.tool==='select'){if(!monster&&!object)canvas.style.cursor=overSelected(x,y)?'grab':hit?'pointer':'';return;}
 if(monster||object)return;
 const found=pick(x,y,onto(ed.tool==='erase'));
 if(found)outline(found.spot);
}
function paint(x:number,y:number){
 if(MARKERS.includes(ed.tool)||!drag?.from)return;
 let spot:Spot|undefined;
 if(ed.flat)spot=pick(x,y,false)?.spot;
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
 if(drag!.button===2&&!ed.flat){look.yaw-=dx*.008;tiltTo(look.pitch+dy*.008);return;}
 const per=(ed.flat?look.zoom:look.distance*.73)/canvas.clientHeight,angle=heading();
 target.x-=Math.cos(angle)*dx*per;target.z+=Math.sin(angle)*dx*per;target.y+=dy*per;
}
canvas.addEventListener('lostpointercapture',()=>{
 if(hauling)dropMonster();
 if(carrying)dropObject();
 if(shifting)dropMarker();
 if(sliding)dropSurface();
 drag=undefined;
});
canvas.addEventListener('pointerup',e=>{
 if(hauling){dropMonster();return;}
 if(carrying){dropObject();return;}
 if(shifting){dropMarker();return;}
 if(sliding){if(!dropSurface())selectFace(e.clientX,e.clientY,false);return;}
 const d=drag;drag=undefined;
 if(!d)return;
 if(d.select){if(!d.moved)selectFace(d.x,d.y,d.box);return;}
 if(d.button===0&&d.box&&d.from&&d.to){
  const [low,high]=[Math.min,Math.max].map(end=>d.from!.map((n,axis)=>end(n,d.to![axis])));
  for(let i=low[0];i<=high[0];i++)
   for(let j=low[1];j<=high[1];j++)
    for(let k=low[2];k<=high[2];k++)apply([i,j,k],d.erase);
  update();
 }else if(d.button===2&&!d.moved&&ed.tool!=='select'){
  if(removeAt(e.clientX,e.clientY))return;
  const found=pick(e.clientX,e.clientY,true);
  if(found&&(ed.drawing.cells[spotKey(found.spot)]||pieceAt(found.spot)>=0))change(()=>apply(found.spot,true));
 }
});
canvas.addEventListener('wheel',e=>{
 e.preventDefault();
 const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);
 zoomBy(Math.exp(T.MathUtils.clamp(pixels*.001,-.12,.12)));
},{passive:false});

// Shift-click must reach the surface even when a handle overlaps it.
addEventListener('keydown',e=>{
 if(e.key==='Shift'&&!gizmo.dragging)gizmo.enabled=false;
 if(gizmo.dragging||e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLInputElement&&e.target.type!=='range')return;
 if((e.ctrlKey||e.metaKey)&&(e.code==='KeyZ'||e.code==='KeyY')){
  e.preventDefault();
  if(e.code==='KeyY'||e.shiftKey)step(redo,undo);else step(undo,redo);
  return;
 }
 if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&(e.code==='KeyC'&&!getSelection()?.toString()&&copySelected()||e.code==='KeyV'&&paste()))e.preventDefault();
 if(e.ctrlKey||e.metaKey)return;
 if(MOVES.includes(e.code)){
  e.preventDefault();
  // Flat views only turn in quarters; in 3D the held key is read every frame.
  if(ed.flat&&(e.code==='KeyA'||e.code==='KeyD')){if(!e.repeat)turnFlat(e.code==='KeyA'?-1:1);}
  else held.add(e.code);
  return;
 }
 const digit=/^Digit([1-9])$/.exec(e.code),remove=e.code==='Delete'||e.code==='Backspace';
 if(digit)ed.tool=TOOL_KEYS[Number(digit[1])-1]??ed.tool;
 else if(remove&&ed.selected.length){e.preventDefault();return deleteSelected();}
 else if(remove&&ed.chosen>=0&&!hauling)return removeMonster(ed.chosen);
 else if(remove&&ed.picked&&!carrying)return dropObjectAway(ed.picked);
 else if(remove&&ed.marker&&!shifting)return removeMarker(ed.marker);
 else if(e.code==='Escape'){deselect();ed.selected=[];ed.textureSource=undefined;}
 else if(e.code==='KeyX')ed.tool='erase';
 else if(e.code==='KeyF'){if(!ed.flat)return setFlat(ed.view);leaveFlat();}
 else if(e.code==='KeyQ'||e.code==='KeyE'){
  const turn=e.code==='KeyQ'?-1:1;
  if(ed.flat)turnFlat(turn);else look.yaw+=turn*Math.PI/2;
  return;
 }
 else if(e.code==='BracketLeft')ed.slice--;
 else if(e.code==='BracketRight')ed.slice++;
 else return;
 refresh();
});
addEventListener('keyup',e=>{
 held.delete(e.code);
 if(e.key==='Shift')gizmo.enabled=handles.visible;
});
addEventListener('blur',()=>{held.clear();gizmo.enabled=handles.visible;});
