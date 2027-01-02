/** Tune's "Depth debug": the room from above, her lane, and why other lanes were turned down. It only reads the game. */
import * as T from 'three';
import {StepRecorder} from '../depth-report';
import {HALF,HEIGHT,SWIM_HEIGHT,sample,type Block,type Face} from '../physics';
import type {LaneSearch} from '../runner-step';
import type {Surface} from '../room-shape';
import {depthName} from '../physics-tuning';
import {el,physicsConsole,toast} from './page';
import {scene} from './stage';
import {p} from '../sim/state';
import {course,room} from '../sim/level';
import {bs} from '../sim/contacts';

export const recorder=new StepRecorder();
export const debugging=()=>!!physicsConsole.settings.depthDebug;
/** The last search that found somewhere, and the last one that did not. */
let moved:LaneSearch|undefined,refused:LaneSearch|undefined;
export function hearSearch(search:LaneSearch){
 recorder.heard(search);
 if(search.to===undefined)refused=search;
 else if(Math.abs(search.to-search.from)>.001||search.move==='drop')moved=search;
}

const panel=document.createElement('aside');
panel.id='depth-debug';panel.hidden=true;
const map=document.createElement('canvas');map.width=520;map.height=400;
const text=document.createElement('pre');
const copy=document.createElement('button');copy.type='button';copy.textContent='Copy report';
panel.append(map,text,copy);el('game').append(panel);
const pen=map.getContext('2d')!;

const colors={her:0x35ffd0,drawn:0xffffff,floor:0x5dff6b,touch:0xffc957,chosen:0x5dff6b,refused:0xff5a5a};
const css=(color:number)=>'#'+color.toString(16).padStart(6,'0');
const marks=new T.Group();marks.visible=false;scene.add(marks);
const cube=new T.EdgesGeometry(new T.BoxGeometry(1,1,1)),boxes:T.LineSegments<T.EdgesGeometry,T.LineBasicMaterial>[]=[];
let used=0;
function box(color:number,x:number,y:number,z:number,w:number,h:number,d:number){
 let mark=boxes[used++];
 if(!mark){
  mark=new T.LineSegments(cube,new T.LineBasicMaterial({depthTest:false,transparent:true,toneMapped:false}));
  mark.renderOrder=999;boxes.push(mark);marks.add(mark);
 }
 mark.visible=true;mark.material.color.setHex(color);
 mark.position.set(x,y,z);mark.scale.set(w,h,d);
}
const bodyHeight=()=>p.fluid?p.swimHeight??SWIM_HEIGHT:HEIGHT;
const body=(color:number,z:number)=>box(color,p.x,p.y+bodyHeight()/2,z,HALF*2,bodyHeight(),HALF*2);
const outline=(color:number,{block:b,z,depth}:Surface)=>box(color,b.x+b.w/2,b.y+b.h/2,z,b.w,b.h,depth);

const name=(b?:Block|null)=>{
 if(!b)return 'none';
 const at=room.surfaces.findIndex(s=>s.block===b);
 return at<0?'crate or door':'block '+at;
};
const meters=(n:number)=>n.toFixed(2);
const owners=['none','hers','enemy','Salmonid'];
function inkAt(b:Block,face:Face,at:number){
 return `${name(b)} ${face}\n  through the view: ${owners[sample(b,face,at)]}\n  in her lane:      ${owners[room.inkInLane(b,face,at,p.z)]}`;
}
function story(search:LaneSearch|undefined){
 if(!search)return ' none yet';
 const head=` ${search.move}: ${meters(search.from)} → ${search.to===undefined?'stayed':meters(search.to)}`;
 const lines=[...new Set(search.tried.map(({z,why})=>`  ✕ ${meters(z)} ${why}`))];
 return [head,...lines.slice(0,5),...lines.length>5?[`  … and ${lines.length-5} more`]:[]].join('\n');
}
function summary(){
 const face=p.wall?.face,surface=p.wall?p.wall.b:p.ground;
 return [
  `view ${['South','East','North','West'][room.view]}   x ${meters(p.x)}  y ${meters(p.y)}  lane ${meters(p.z)}`,
  `floor ${name(p.ground)}   wall ${p.wall?name(p.wall.b)+' '+face:'none'}   ${p.fluid?'squid':'kid'}`,
  `depth rules: ${depthName(physicsConsole.settings.fezDepth)}`,
  '','INK',surface?' '+inkAt(surface,face??'top',face?p.y+bodyHeight()/2-surface.y:p.x-surface.x):' in the air',
  '','LAST LANE CHANGE',story(moved),'','LAST REFUSED',story(refused)].join('\n');
}
/** The room seen from above, with the camera at the bottom. */
function drawMap(){
 const shown=room.surfaces.filter(s=>!s.ghost),pad=18;
 const left=Math.min(...shown.map(s=>s.block.x)),right=Math.max(...shown.map(s=>s.block.x+s.block.w));
 const back=Math.min(...shown.map(s=>s.z-s.depth/2)),front=Math.max(...shown.map(s=>s.z+s.depth/2));
 const scale=Math.min((map.width-2*pad)/(right-left),(map.height-2*pad)/(front-back));
 const X=(x:number)=>pad+(x-left)*scale,Z=(z:number)=>pad+(z-back)*scale;
 pen.fillStyle='#101722';pen.fillRect(0,0,map.width,map.height);
 pen.font='bold 17px system-ui';pen.textAlign='center';pen.textBaseline='middle';
 const top=(s:Surface)=>s.block.y+s.block.h;
 for(const s of shown.slice().sort((a,b)=>top(a)-top(b))){
  const {block:b,z,depth}=s,wall=b.y<p.y+bodyHeight()-.015&&top(s)>p.y+.015;
  const spot=[X(b.x),Z(z-depth/2),b.w*scale,depth*scale] as const;
  // Solid at her height, above her, or below her.
  pen.globalAlpha=s.invisible||s.glass?.35:.85;
  pen.fillStyle=b===p.ground?'#2c7a4b':wall?'#a04a3e':b.y>=p.y?'#4a5570':'#2b3850';
  pen.fillRect(...spot);
  pen.globalAlpha=1;
  pen.setLineDash(b.topOnly?[7,5]:[]);pen.lineWidth=2;pen.strokeStyle=bs.includes(b)?css(colors.touch):'#8794aa';pen.strokeRect(...spot);
  pen.fillStyle='#fff';pen.fillText(String(room.surfaces.indexOf(s)),X(b.x+b.w/2),Z(z));
 }
 pen.setLineDash([4,6]);pen.lineWidth=2;pen.strokeStyle=css(colors.her);
 pen.beginPath();pen.moveTo(0,Z(p.z));pen.lineTo(map.width,Z(p.z));pen.stroke();pen.setLineDash([]);
 const dash=(z:number,color:number)=>{pen.fillStyle=css(color);pen.fillRect(X(p.x)-13,Z(z)-2,26,4);};
 for(const {z} of refused?.tried??[])dash(z,colors.refused);
 if(moved?.to!==undefined)dash(moved.to,colors.chosen);
 pen.fillStyle=css(colors.her);pen.beginPath();pen.arc(X(p.x),Z(p.z),7,0,Math.PI*2);pen.fill();
 pen.fillStyle='#aebbd0';pen.fillText('▲ camera',map.width/2,map.height-8);
}
let drawn=0,on=false;
/** Once a frame. `shownAt` is the depth she is drawn at. */
export function updateDepthDebug(now:number,shownAt:number){
 if(debugging()!==on){
  on=!on;panel.hidden=!on;marks.visible=on;
  recorder.clear();moved=refused=undefined;
 }
 if(!on)return;
 used=0;
 for(const surface of room.surfaces)if(surface.block===p.ground)outline(colors.floor,surface);
  else if(bs.includes(surface.block)&&!surface.ghost)outline(colors.touch,surface);
 for(const {z} of refused?.tried.slice(0,5)??[])body(colors.refused,z);
 if(moved?.to!==undefined)body(colors.chosen,moved.to);
 if(Math.abs(shownAt-p.z)>.01)body(colors.drawn,shownAt);
 body(colors.her,p.z);
 for(const spare of boxes.slice(used))spare.visible=false;
 if(now-drawn<100)return;
 drawn=now;text.textContent=summary();drawMap();
}
/** Copies the last two seconds, whether the view is on or not. */
export async function copyReport(){
 const report=recorder.report(course(),physicsConsole.settings,room,p);
 try{
  await navigator.clipboard.writeText('DEPTH REPORT · '+course().name+'\n'+summary()+'\n\n```json\n'+JSON.stringify(report)+'\n```\n');
  toast('DEPTH REPORT COPIED');
 }catch{toast('COULD NOT COPY THE REPORT. CLICK THE GAME ONCE AND TRY AGAIN');}
}
copy.onclick=()=>{copy.blur();void copyReport();};
