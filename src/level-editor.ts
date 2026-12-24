import {courses,type Course,type Platform} from './maps';
import {cloneCourse,playableCourses,saveCourse,validCourse,courseMarkers,changePlatform,moveMarker,removePlatform,type Marker} from './level-data';
import './level-editor.css';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const canvas=$<HTMLCanvasElement>('editor'),ctx=canvas.getContext('2d')!;
const selector=$<HTMLSelectElement>('course');
const saved=playableCourses();
let index=0,course=cloneCourse(saved[index]),selected:number|null=null,marker:Marker|null=null;
let grid=true,snap=true,scale=24,ox=40,oy=200,width=1,height=1,space=false;
let undo:Course[]=[],redo:Course[]=[];
const gridSize=.4,handles=['nw','n','ne','e','se','s','sw','w'] as const;
type Handle=typeof handles[number];
type Drag={pointer:number;type:'move'|'resize'|'marker'|'pan';before:Course;x:number;y:number;viewX:number;viewY:number;handle?:Handle;changed:boolean};
let drag:Drag|null=null;
const screen=(x:number,y:number)=>({x:ox+x*scale,y:oy-y*scale});
const world=(x:number,y:number)=>({x:(x-ox)/scale,y:(oy-y)/scale});
const round=(n:number)=>Math.round(n*1000)/1000;
const snapped=(n:number)=>round(snap?Math.round(n/gridSize)*gridSize:n);
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
function message(text:string){$('status').textContent=text;}
for(const [i,c] of saved.entries()){const o=document.createElement('option');o.value=String(i);o.textContent=c.name;selector.add(o);}
const inputs=[$<HTMLInputElement>('px'),$<HTMLInputElement>('py'),$<HTMLInputElement>('pw'),$<HTMLInputElement>('ph')];
const coat=$<HTMLSelectElement>('coat');
function sync(){
 $('empty').hidden=selected!==null||marker!==null;
 $('platform-properties').hidden=selected===null;
 $('marker-properties').hidden=marker===null;
 if(selected!==null){
  const b=course.platforms[selected];
  $('selected-title').textContent='Ledge '+(selected+1);
  inputs.forEach((input,i)=>{if(document.activeElement!==input)input.value=String(round(b[i] as number));});
  coat.value=b[4]??'';
 }else if(marker){
  const entry=courseMarkers(course).find(m=>m.marker.kind===marker!.kind&&m.marker.index===marker!.index)!;
  $('marker-title').textContent=entry.label;
  $('marker-position').textContent='X '+round(entry.x)+' · Y '+round(entry.y);
 }
 $<HTMLButtonElement>('undo').disabled=!undo.length;
 $<HTMLButtonElement>('redo').disabled=!redo.length;
 $('play').setAttribute('href','/?map='+index);
 draw();
}
function fit(){
 const left=Math.min(...course.platforms.map(b=>b[0])),right=Math.max(...course.platforms.map(b=>b[0]+b[2]));
 const bottom=Math.min(...course.platforms.map(b=>b[1]-b[3])),top=Math.max(...course.platforms.map(b=>b[1]));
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
function draw(){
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
  const r=rect(b),c=b[4]==='hostile'?'#bc76ff':b[4]==='friendly'||b[4]==='wall'?'#ff9c23':'#a4afb0';
  ctx.fillStyle=i===selected?'#305967':'#203e4c';ctx.fillRect(r.x,r.y,r.w,r.h);
  ctx.strokeStyle=i===selected?'#76f5d6':'#6c8690';ctx.lineWidth=i===selected?2:1;ctx.strokeRect(r.x,r.y,r.w,r.h);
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
  ctx.fillStyle=colour;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-6,p.y-10);ctx.lineTo(p.x+6,p.y-10);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.arc(p.x,p.y-11,active?8:5,0,Math.PI*2);ctx.fill();if(active){ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();}
  ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.fillText(entry.label,p.x,p.y-20);ctx.textAlign='start';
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
 if(selected!==null){const near=handles.find(h=>{const pt=handlePoints(course.platforms[selected!])[h];return Math.hypot(pt[0]-at.x,pt[1]-at.y)<10;});if(near){start('resize',near);return;}}
 const m=courseMarkers(course).find(m=>{const q=screen(m.x,m.y);return Math.hypot(q.x-at.x,q.y-11-at.y)<11;});
 if(m){marker=m.marker;selected=null;start('marker');sync();return;}
 const hit=course.platforms.reduce((last,b,i)=>p.x>=b[0]&&p.x<=b[0]+b[2]&&p.y<=b[1]&&p.y>=b[1]-b[3]?i:last,-1);
 selected=hit>=0?hit:null;marker=null;if(selected!==null)start('move');sync();
});
canvas.addEventListener('pointermove',e=>{
 if(e.pointerId!==drag?.pointer)return;
 const at=pointer(e),dx=(at.x-drag.x)/scale,dy=(drag.y-at.y)/scale;
 if(drag.type==='pan'){ox=drag.viewX+at.x-drag.x;oy=drag.viewY+at.y-drag.y;draw();return;}
 if(Math.hypot(at.x-drag.x,at.y-drag.y)<3&&!drag.changed)return;
 drag.changed=true;
 if(drag.type==='marker'&&marker){const p=world(at.x,at.y);course=moveMarker(drag.before,marker,snapped(p.x),p.y);sync();return;}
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
function zoom(factor:number,x=width/2,y=height/2){const p=world(x,y);scale=clamp(scale*factor,3,120);ox=x-p.x*scale;oy=y+p.y*scale;draw();}
canvas.addEventListener('wheel',e=>{e.preventDefault();const r=canvas.getBoundingClientRect();zoom(Math.exp(-e.deltaY*.001),e.clientX-r.left,e.clientY-r.top);},{passive:false});
selector.onchange=()=>{saved[index]=cloneCourse(course);index=Number(selector.value);course=cloneCourse(saved[index]);selected=null;marker=null;undo=[];redo=[];fit();sync();};
for(const input of inputs)input.addEventListener('change',()=>{
 if(selected===null)return;const values=inputs.map(i=>i.valueAsNumber);
 if(values.some(v=>!Number.isFinite(v))){sync();return;}
 const [x,y,w,h]=values,b=course.platforms[selected];mutate(changePlatform(course,selected,[round(x),round(y),clamp(w,.8,150),clamp(h,.4,100),b[4]]));
});
coat.onchange=()=>{if(selected===null)return;const next=cloneCourse(course);if(coat.value)next.platforms[selected][4]=coat.value as Platform[4];else next.platforms[selected].length=4;mutate(next);};
function addPlatform(w:number,h:number,surface:Platform[4],topOffset=0){
 const at=world(width/2,height/2),next=cloneCourse(course);
 next.platforms.push([snapped(at.x-w/2),snapped(at.y+topOffset),w,h,surface]);
 selected=next.platforms.length-1;
 marker=null;
 mutate(next);
}
$('add').onclick=()=>addPlatform(4,1,'friendly');
$('add-wall').onclick=()=>addPlatform(1.2,4.8,'sealed',2.4);
$('duplicate').onclick=()=>{if(selected===null)return;const next=cloneCourse(course),b=[...next.platforms[selected]] as Platform;b[0]=snapped(b[0]+1.5);b[1]=snapped(b[1]+2);next.platforms.push(b);selected=next.platforms.length-1;mutate(next);};
$('delete').onclick=()=>{if(selected===null)return;const next=removePlatform(course,selected);if(!next){message('Move any spawn, checkpoint, or enemy off this ledge first.');return;}selected=null;mutate(next);};
function undoEdit(){if(!undo.length)return;redo.push(cloneCourse(course));course=undo.pop()!;selected=null;marker=null;sync();}
function redoEdit(){if(!redo.length)return;undo.push(cloneCourse(course));course=redo.pop()!;selected=null;marker=null;sync();}
$('undo').onclick=undoEdit;$('redo').onclick=redoEdit;
$('grid').onclick=()=>{grid=!grid;$('grid').textContent=grid?'Grid on':'Grid off';$('grid').setAttribute('aria-pressed',String(grid));draw();};
$('snap').onclick=()=>{snap=!snap;$('snap').textContent=snap?'Snap on':'Snap off';$('snap').setAttribute('aria-pressed',String(snap));};
$('fit').onclick=fit;$('zoom-in').onclick=()=>zoom(1.2);$('zoom-out').onclick=()=>zoom(1/1.2);
function save(){try{saveCourse(index,course);saved[index]=cloneCourse(course);message('Saved to this browser. Ready to playtest.');return true;}catch(e){message((e as Error).message);return false;}}
$('save').onclick=()=>{save();};$('play').onclick=e=>{if(!save())e.preventDefault();};
$('restore').onclick=()=>{selected=null;marker=null;mutate(cloneCourse(courses[index]));fit();message('Original course restored in the editor. Save to apply.');};
$('export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(course,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='splatformer-course-'+(index+1)+'.json';a.click();URL.revokeObjectURL(url);};
$<HTMLInputElement>('import').onchange=async e=>{const input=e.target as HTMLInputElement,file=input.files?.[0];if(!file)return;try{const data=JSON.parse(await file.text());if(!validCourse(data))throw new Error('Invalid level JSON.');selected=null;marker=null;mutate(cloneCourse(data));fit();message('Imported course. Save to apply.');}catch(error){message((error as Error).message);}input.value='';};
window.addEventListener('keydown',e=>{if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return;if(e.code==='Space'){space=true;e.preventDefault();}if((e.metaKey||e.ctrlKey)&&e.code==='KeyZ'){e.preventDefault();if(e.shiftKey)redoEdit();else undoEdit();}if(e.code==='Delete'||e.code==='Backspace'){e.preventDefault();$('delete').click();}});
window.addEventListener('keyup',e=>{if(e.code==='Space')space=false;});
window.addEventListener('blur',()=>{space=false;});
new ResizeObserver(resize).observe(canvas);resize();sync();
