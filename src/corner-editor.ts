// Block editor for Four Corners. It writes the game's own course data, so playtests run the real runner and ink.
import * as T from 'three';
import './corner-editor.css';
import {courses,drainKinds,type Course,BONUS,type DrainSpawn,type EnemyKind,type EnemySpawn} from './maps.ts';
import {cloneCourse,courseProblem,validCourse} from './level-data.ts';
import {previewCourse,publishCourse} from './world.ts';
import {quarterTurn} from './square-course.ts';
import {FRIENDLY_INK,HOSTILE_INK} from './ink-palette.ts';
import {decodePad,preferredGamepad,type PadInput} from './gamepad.ts';
import {drainSpot} from './square-actors.ts';
import {enemyDeck} from './level-data.ts';
import {enemyStats} from './combat-art.ts';
import {monsterDepth,patrolSpan,platformInView,setPatrolEnd,snapHalf,standOn} from './monster-place.ts';
import {addObject,assignTarget,doorHeight,holdKey,moveObject,objectKinds,placedObjects,removeObject,settle,type ObjectKind,type Placed} from './placed-objects.ts';
import {ObjectMarks} from './object-marks.ts';
import {squareDeckAt,squarePlatform} from './square-course.ts';
import {MonsterMarks,patrolMargin,type MonsterHit} from './monster-marks.ts';
import {BLOCKS,CELL_WIDE,LIMIT,fromCourse,keptDrains,keptEnemies,landing,keptProps,spotKey,supported,spotOf,starterDrawing,toCourse,type Block,type Drawing,type Spot} from './corner-blocks.ts';

// Every turnable course can be opened; ?level= picks one.
const LEVELS=courses.map((_,index)=>index);
const asked=Number(new URLSearchParams(location.search).get('level')??LEVELS[0]);
const MAP=LEVELS.includes(asked)?asked:LEVELS[0];
const NAME=courses[MAP].name,TITLE=NAME.split('· ')[1]??NAME;
const DRAFT='splatformer.corner-editor.draft.v1'+(MAP===BONUS?'':'.'+MAP+'.exact');
// The campaign rooms used to come after the bonus level. Bring drafts along to their new numbers.
if(MAP<BONUS)try{
 const old='splatformer.corner-editor.draft.v1.'+(MAP+BONUS+1)+'.exact',text=localStorage.getItem(old);
 if(text&&!localStorage.getItem(DRAFT)){localStorage.setItem(DRAFT,text);localStorage.removeItem(old);}
}catch{/* start from the saved course */}
const SIDES=['South','East','North','West'];
type Tool=Block|'spawn'|'checkpoint'|'monster'|'object'|'drain'|'erase';
const MARKERS:readonly Tool[]=['spawn','checkpoint','monster','object','drain'];
const MOST_MONSTERS=60;
const DRAIN_COLOR='#adf44e',MOST_DRAINS=20;
const TOOLS:Tool[]=[...Object.keys(BLOCKS) as Block[],'spawn','checkpoint','monster','object','drain','erase'];
const $=<E extends HTMLElement>(id:string)=>document.getElementById(id) as E;

let drawing:Drawing=starterDrawing();
let published='';
let tool:Tool='stone',flat=false,view=0,slice=0,cut=99;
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
const grid=new T.GridHelper(160,40,'#5d8b90','#4a7480');scene.add(grid);
const orbit=new T.PerspectiveCamera(40,1,.1,900),ortho=new T.OrthographicCamera(-1,1,1,-1,.1,900);
const target=new T.Vector3(0,4,0);
let yaw=.65,pitch=.6,distance=62,zoom=30;
const cube=new T.BoxGeometry(1,1,1),edgeGeometry=new T.EdgesGeometry(cube);
const edgeLook=new T.LineBasicMaterial({color:'#101820',transparent:true,opacity:.4});
const solid=(color:T.ColorRepresentation,opacity=1)=>new T.MeshStandardMaterial({color,roughness:.9,transparent:opacity<1,opacity,depthWrite:opacity===1});
const looks=Object.fromEntries((Object.keys(BLOCKS) as Block[]).map(t=>[t,solid(BLOCKS[t].color,t==='glass'?.3:t==='ghost'?.25:1)])) as unknown as Record<Block,T.Material>;
const friendly=solid(FRIENDLY_INK.top),hostile=solid(HOSTILE_INK.top);
const cursor=new T.LineSegments(edgeGeometry,new T.LineBasicMaterial({color:'#ffffff',depthTest:false}));
cursor.renderOrder=5;cursor.visible=false;scene.add(cursor);

const size=(t:Block)=>BLOCKS[t].thin||1;
const centre=([i,j,k]:Spot,t:Block)=>new T.Vector3(CELL_WIDE*i,j+1-size(t)/2,CELL_WIDE*k);
let picks:T.Mesh[]=[];
function build(){
 blocks.clear();marks.clear();picks=[];
 for(const [key,type] of Object.entries(drawing.cells)){
  const spot=spotOf(key);
  if(spot[1]>cut&&!flat)continue;
  const mesh=new T.Mesh(cube,looks[type]);mesh.position.copy(centre(spot,type));mesh.scale.set(CELL_WIDE,size(type),CELL_WIDE);
  mesh.userData.spot=spot;mesh.add(new T.LineSegments(edgeGeometry,edgeLook));
  // In a flat view, shrink everything off the depth being edited.
  if(flat&&depthOf(spot)!==slice)mesh.scale.multiply(new T.Vector3(.7,.7,.7));
  blocks.add(mesh);picks.push(mesh);mesh.updateMatrixWorld();
  const [i,j,k]=spot,ink=type==='hostile'?hostile:friendly;
  const strip=(x:number,y:number,z:number,w:number,h:number,d:number)=>{const m=new T.Mesh(cube,ink);m.position.set(x,y,z);m.scale.set(w,h,d);blocks.add(m);};
  if((type==='floor'||type==='hostile'||type==='wall')&&!drawing.cells[spotKey([i,j+1,k])])strip(CELL_WIDE*i,j+1.02,CELL_WIDE*k,CELL_WIDE*.98,.08,CELL_WIDE*.98);
  if(type==='wall'||type==='floor')for(const [di,dk] of[[1,0],[-1,0],[0,1],[0,-1]])
   if(!drawing.cells[spotKey([i+di,j,k+dk])])strip(CELL_WIDE*i+di*1.02,j+.5,CELL_WIDE*k+dk*1.02,di?.08:CELL_WIDE*.9,.98,dk?.08:CELL_WIDE*.9);
 }
 for(const [index,[left,top,width,height,coat,,z,depth]] of (drawing.keep?.fixed??[]).entries()){
  const type=(Object.keys(BLOCKS) as Block[]).find(t=>BLOCKS[t].coat===(coat??null)&&!BLOCKS[t].thin)??'stone';
  const mesh=new T.Mesh(cube,looks[type]);mesh.position.set(left+width/2,top-height/2,z??0);mesh.scale.set(width,height,depth??6);
  mesh.userData.piece=index;mesh.add(new T.LineSegments(edgeGeometry,edgeLook));
  blocks.add(mesh);picks.push(mesh);mesh.updateMatrixWorld();
 }
 const flag=(spot:Spot,color:string,height:number)=>{
  const m=new T.Mesh(new T.ConeGeometry(.55,height,5),new T.MeshBasicMaterial({color}));
  m.position.set(CELL_WIDE*spot[0],spot[1]+1+height/2,CELL_WIDE*spot[2]);marks.add(m);
 };
 if(supported(drawing,drawing.spawn))flag(drawing.spawn,'#62ead3',1.3);
 drawing.checkpoints.forEach((spot,n)=>flag(spot,n===drawing.checkpoints.length-1?'#ff6f91':'#ffce77',1.7));
 // Drains hang where the game puts them, with a line down to the landing spot.
 const course=toCourse(drawing);
 for(const drain of course.drains??[]){
  const {x,y,z}=drain,{mouth}=drainSpot(course,drain),look=new T.MeshBasicMaterial({color:DRAIN_COLOR});
  const pipe=new T.Mesh(new T.CylinderGeometry(.75,.75,1.1,16),look),line=new T.Mesh(cube,look),pad=new T.Mesh(new T.CylinderGeometry(.6,.6,.08,16),look);
  pipe.position.set(x,mouth+.55,z);line.position.set(x,(mouth+y)/2,z);line.scale.set(.07,mouth-y,.07);pad.position.set(x,y+.1,z);
  marks.add(pipe,line,pad);
 }
 showMonsters(course);showObjects(course);
 grid.visible=!flat;
}

// ---- previews: the flattened picture each quarter turn gives the player ----
function previews(){
 const cells=Object.entries(drawing.cells).map(([key,type])=>({spot:spotOf(key),type}));
 const pieces=drawing.keep?.fixed??[];
 const reach=Math.max(8*CELL_WIDE,...cells.flatMap(c=>[Math.abs(c.spot[0]),Math.abs(c.spot[2])].map(n=>n*CELL_WIDE)),...pieces.flatMap(([left,,width])=>[Math.abs(left),Math.abs(left+width)]))+2;
 const low=Math.min(-1,...cells.map(c=>c.spot[1]),...pieces.map(([,top,,h])=>top-h)),high=Math.max(10,...cells.map(c=>c.spot[1]+3),...pieces.map(p=>p[1]+2));
 for(let v=0;v<4;v++){
  const out=$<HTMLCanvasElement>('preview'+v),g=out.getContext('2d')!;
  const scale=Math.min(out.width/(reach*2),out.height/(high-low));
  const sx=(u:number)=>out.width/2+u*scale,sy=(y:number)=>out.height/2-(y-(low+high)/2)*scale;
  g.fillStyle='#243a48';g.fillRect(0,0,out.width,out.height);
  const flatten=([i,,k]:Spot)=>quarterTurn(CELL_WIDE*i,CELL_WIDE*k,v);
  for(const {spot,type} of [...cells].sort((a,b)=>flatten(a.spot).z-flatten(b.spot).z)){
   const [i,j,k]=spot,u=flatten(spot).x,top=sy(j+1),left=sx(u-1),w=CELL_WIDE*scale;
   g.globalAlpha=type==='glass'?.35:type==='ghost'?.45:1;
   g.fillStyle=BLOCKS[type].color;g.fillRect(left,top,w+.5,size(type)*scale+.5);
   g.fillStyle=type==='hostile'?HOSTILE_INK.top:FRIENDLY_INK.top;
   if((type==='floor'||type==='hostile'||type==='wall')&&!drawing.cells[spotKey([i,j+1,k])])g.fillRect(left,top,w,Math.max(2,scale*.2));
   if(type==='wall'||type==='floor'){
    // Only the sides with no block against them.
    const open=(way:number)=>{const step=quarterTurn(way,0,4-v);return !drawing.cells[spotKey([i+step.x,j,k+step.z])];},edge=Math.max(2,scale*.2);
    if(open(-1))g.fillRect(left,top,edge,scale);
    if(open(1))g.fillRect(left+w-edge,top,edge,scale);
   }
   g.globalAlpha=1;
  }
  const dot=(spot:Spot,color:string)=>{g.fillStyle=color;g.beginPath();g.arc(sx(flatten(spot).x),sy(spot[1]+1.8),4,0,7);g.fill();};
 for(const [left,top,width,height,coat] of drawing.keep?.fixed??[]){
   // Exact platforms, seen from the front or behind, or end on from the sides.
   const span=v%2?6:width,centre=quarterTurn(left+width/2,0,v).x;
   g.fillStyle=coat==='hostile'?HOSTILE_INK.top:'#8d99a8';
   g.fillRect(sx(centre-span/2),sy(top),sx(centre+span/2)-sx(centre-span/2),sy(top-height)-sy(top));
  }
  if(supported(drawing,drawing.spawn))dot(drawing.spawn,'#62ead3');
  for(const {at} of keptDrains(drawing))dot(at,DRAIN_COLOR);
  for(const {x,y,z=0} of keptEnemies(drawing)){
   g.fillStyle='#b26cff';g.beginPath();g.arc(sx(quarterTurn(x,z,v).x),sy(y+.8),3,0,7);g.fill();
  }
  drawing.checkpoints.forEach((s,n)=>dot(s,n===drawing.checkpoints.length-1?'#ff6f91':'#ffce77'));
  out.classList.toggle('on',flat&&v===view);
 }
}

// ---- course ----
function problem(course:Course){
 if(!supported(drawing,drawing.spawn))return 'Place the spawn on a block.';
 if(drawing.checkpoints.some(spot=>!supported(drawing,spot)))return 'A checkpoint has lost its block.';
 if(course.platforms.length>LIMIT.platforms)return `Too many separate shapes (${course.platforms.length} of ${LIMIT.platforms}). Join blocks of the same kind.`;
 return courseProblem(course);
}
function lostMarkers(){
 const {keep}=drawing,{eggs=[],crates=[],gate}=keptProps(drawing);
 const monsters=(keep?.enemies.length??0)-keptEnemies(drawing).length;
 const props=(keep?.eggs?.length??0)+(keep?.crates?.length??0)+(keep?.gate?1:0)-eggs.length-crates.length-(gate?1:0);
 const drains=(drawing.drains?.length??0)-keptDrains(drawing).length;
 const lost=[drains&&`${drains} drain${drains>1?'s':''}`,monsters&&`${monsters} monster${monsters>1?'s':''}`,props&&`${props} prop${props>1?'s':''}`].filter(Boolean).join(' and ');
 return lost?` · ${lost} without a block will be removed on save`:'';
}
function refresh(){
 build();previews();
 const course=toCourse(drawing),wrong=problem(course);
 $('report').textContent=wrong??`Ready · ${Object.keys(drawing.cells).length} blocks make ${course.platforms.length} of ${LIMIT.platforms} platforms · ${drawing.checkpoints.length} of 3 checkpoints`+lostMarkers();
 $('report').classList.toggle('bad',!!wrong);
 $<HTMLButtonElement>('play').disabled=$<HTMLButtonElement>('save').disabled=!!wrong;
 $('drain-options').hidden=tool!=='drain';$('monster-options').hidden=tool!=='monster';$('object-options').hidden=tool!=='object';
 $('mode').textContent=flat?`Flat ${SIDES[view]} view · depth ${slice} ([ and ] to move)`:'Free 3D view';
 for(const b of Array.from($('tools').children))b.classList.toggle('on',(b as HTMLElement).dataset.tool===tool);
}
const keep=()=>{try{localStorage.setItem(DRAFT,JSON.stringify(drawing));}catch{/* export still works */}};
function remember(){undo.push(JSON.stringify(drawing));if(undo.length>200)undo.shift();redo.length=0;}
function step(from:string[],to:string[]){
 const text=from.pop();if(!text)return;
 to.push(JSON.stringify(drawing));drawing=JSON.parse(text);keep();refresh();
}

// ---- monsters: drag one to move it, drag its arrows to set how far it patrols ----
let chosen=-1;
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
  return {enemy,held,z:held?monsterDepth(course,enemy):enemy.z??0,span:patrolSpan(course,enemy,patrolMargin(enemy.kind)),chosen:index===chosen};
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
 if(!hit||hit.side||flat)return hit;
 // One behind a wall is out of reach.
 const wall=ray.intersectObjects(picks,false)[0];
 return wall&&wall.distance<hit.distance?undefined:hit;
}
function removeMonster(index:number){
 remember();
 const kept=drawing.keep!;
 kept.enemies=kept.enemies.filter((_,i)=>i!==index);
 // Checkpoints name their guard by number.
 kept.puzzles=kept.puzzles.map(({guard,...goal})=>guard===undefined||guard===index?goal:{...goal,guard:guard>index?guard-1:guard});
 chosen=-1;keep();refresh();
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
 hauling={course,enemy,side:hit.side,grip:hit.side?span[hit.side]-alongPatrol(enemy,monsterDepth(course,enemy)):0,moved:false,before:JSON.stringify(drawing)};
 showMonsters(course);
}
/** The platform the pointer means, and where on it, for something being dragged from a spot. Call aim() first. */
function deckUnder(course:Course,from:{x:number;y:number},depth:number,now:number):{index:number;x:number;z:number}|undefined{
 if(flat){
  const {origin}=ray.ray,u=quarterTurn(origin.x,origin.z,view).x,here=quarterTurn(from.x,depth,view);
  const index=platformInView(course,u,origin.y-.8,view,here.z),at=quarterTurn(snapHalf(u),here.z,(4-view)%4);
  return index<0?undefined:{index,x:at.x,z:at.z};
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
 return index<0||!at?undefined:{index,x:snapHalf(at.x),z:snapHalf(at.z)};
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
 drawing.keep!.enemies=placedMonsters().map((old,i)=>i===chosen?next:old);
 showMonsters(course);
}
function dropMonster(){
 const {moved,before}=hauling!;
 hauling=undefined;
 if(!moved)return;
 undo.push(before);if(undo.length>200)undo.shift();redo.length=0;
 keep();refresh();
}
/** Give the chosen monster a patrol to both ends of its platform, or none. */
function wholePatrol(whole:boolean){
 const course=toCourse(drawing),margin=patrolMargin(placedMonsters()[chosen].kind);
 let enemy=placedMonsters()[chosen];
 for(const side of ['left','right'] as const)enemy=setPatrolEnd(course,enemy,side,whole?(side==='left'?-1e3:1e3):enemy.x,margin);
 remember();
 drawing.keep!.enemies=placedMonsters().map((old,i)=>i===chosen?enemy:old);
 keep();refresh();
}
$('monster-still').onclick=()=>wholePatrol(false);
$('monster-whole').onclick=()=>wholePatrol(true);
$('monster-remove').onclick=()=>removeMonster(chosen);

// ---- objects: crates, eggs, the locked door and bomb targets, dragged like monsters ----
let picked:Placed|undefined,carrying:{course:Course;moved:boolean;before:string}|undefined;
const samePlaced=(a:Placed|undefined,b:Placed)=>a?.kind===b.kind&&a.index===b.index;
const objectDepth=(course:Course,at:{x:number;y:number;z?:number})=>at.z??squarePlatform(course,Math.max(0,squareDeckAt(course,at.x,at.y))).z;
const pickedPlace=()=>placedObjects(drawing.keep).find(o=>samePlaced(picked,o));
function showObjects(course=toCourse(drawing)){
 const list=placedObjects(drawing.keep).filter(o=>o.kind!=='target'||o.index<drawing.checkpoints.length);
 if(!list.some(o=>samePlaced(picked,o)))picked=undefined;
 objects.show(list.map(o=>({...o,z:objectDepth(course,o),held:squareDeckAt(course,o.x,o.y,o.z)>=0,chosen:samePlaced(picked,o)})),drawing.keep);
 $('object-panel').hidden=!picked;
 if(!picked)return;
 const {kind,index}=picked,keep=drawing.keep!;
 $('object-name').textContent=objectKinds[kind];
 $('object-key-row').hidden=kind!=='crate';$('object-height-row').hidden=kind!=='gate';$('object-goal-row').hidden=kind!=='target';
 if(kind==='crate')$<HTMLInputElement>('object-key').checked=!!keep.crates![index].key;
 if(kind==='gate'){$<HTMLInputElement>('object-height').value=String(keep.gate!.height);$('object-height-value').textContent=keep.gate!.height+' m';}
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
function dropObjectAway(which:Placed){remember();removeObject(drawing.keep!,which);picked=undefined;keep();refresh();}
function grabObject(which:Placed){
 picked=which;chosen=-1;carrying={course:toCourse(drawing),moved:false,before:JSON.stringify(drawing)};
 showMonsters(carrying.course);showObjects(carrying.course);
}
function carryObject(x:number,y:number){
 const {course}=carrying!,now=pickedPlace()!;
 aim(x,y);
 const at=deckUnder(course,now,objectDepth(course,now),squareDeckAt(course,now.x,now.y,now.z));
 if(!at)return;
 const next=settle(course,picked!.kind,at.index,at.x,at.z);
 if(next.x===now.x&&next.y===now.y&&next.z===now.z)return;
 carrying!.moved=true;moveObject(drawing.keep!,picked!,next);showObjects(course);
}
function dropObject(){
 const {moved,before}=carrying!;carrying=undefined;
 if(!moved)return;
 undo.push(before);if(undo.length>200)undo.shift();redo.length=0;
 keep();refresh();
}
const change=(edit:()=>void)=>{remember();edit();keep();refresh();};
$<HTMLInputElement>('object-key').onchange=e=>{
 const on=(e.target as HTMLInputElement).checked;
 // The door needs a key somewhere, so it can only move to another crate.
 if(!on&&drawing.keep!.gate){showObjects();$('status').textContent='The locked door needs its key. Tick another crate to move it.';return;}
 change(()=>holdKey(drawing.keep!,on?picked!.index:null));
};
$<HTMLInputElement>('object-height').onchange=e=>change(()=>{drawing.keep!.gate!.height=Number((e.target as HTMLInputElement).value);});
$<HTMLInputElement>('object-height').oninput=e=>{$('object-height-value').textContent=(e.target as HTMLInputElement).value+' m';};
$('object-fit').onclick=()=>change(()=>{drawing.keep!.gate!.height=doorHeight(toCourse(drawing),drawing.keep!.gate!);});
$<HTMLSelectElement>('object-goal').onchange=e=>{const to=Number((e.target as HTMLSelectElement).value);change(()=>{assignTarget(drawing,picked!.index,to);picked={kind:'target',index:to};});};
$('object-remove').onclick=()=>{if(picked)dropObjectAway(picked);};

// ---- editing ----
function depthOf([i,,k]:Spot){return Math.round(quarterTurn(i,k,view).z);}
/** The spot at column u (in cells) of the current depth slice. */
function sliceSpot(u:number,j:number):Spot{
 const p=quarterTurn(u,slice,(4-view)%4);return [p.x+0,j,p.z+0];
}
function apply(spot:Spot,erase:boolean){
 const [i,j,k]=spot,key=spotKey(spot);
 if(Math.abs(i)>LIMIT.side||Math.abs(k)>LIMIT.side||j<LIMIT.low||j>LIMIT.high)return;
 if(erase){
  const piece=drawing.cells[key]?-1:pieceAt(spot);
  if(piece<0)delete drawing.cells[key];else drawing.keep!.fixed!.splice(piece,1);
  return;
 }
 if(tool==='spawn'){if(supported(drawing,spot))drawing.spawn=spot;return;}
 if(tool==='checkpoint'){
  if(!supported(drawing,spot))return;
  const at=drawing.checkpoints.findIndex(s=>spotKey(s)===key);
  if(at>=0)drawing.checkpoints.splice(at,1);
  else{drawing.checkpoints.push(spot);if(drawing.checkpoints.length>3)drawing.checkpoints.shift();}
  return;
 }
 if(tool==='monster'){
  const at=[0,-1,1].map((d):Spot=>[i,j,k+d]).find(s=>landing(drawing,s)),list=monsterList();
  if(!at||list.length>=MOST_MONSTERS)return;
  const course=toCourse(drawing),y=at[1]+1;
  const fresh:EnemySpawn={kind:$<HTMLSelectElement>('monster-kind').value as EnemyKind,x:CELL_WIDE*at[0],y:Math.round(y*1e6)/1e6,z:CELL_WIDE*at[2]};
  const deck=enemyDeck(course,fresh);
  if(deck<0)return;
  list.push(standOn(course,fresh,deck,fresh.x,fresh.z!));chosen=list.length-1;picked=undefined;
  return;
 }
 if(tool==='object'){
  const at=[0,-1,1].map((d):Spot=>[i,j,k+d]).find(s=>landing(drawing,s));
  if(!at)return;
  monsterList();
  const course=toCourse(drawing),kind=$<HTMLSelectElement>('object-kind').value as ObjectKind;
  const y=Math.round((at[1]+1)*1e6)/1e6,deck=squareDeckAt(course,CELL_WIDE*at[0],y,CELL_WIDE*at[2]);
  if(deck<0)return;
  const added=addObject(drawing,course,kind,settle(course,kind,deck,CELL_WIDE*at[0],CELL_WIDE*at[2]));
  if(typeof added==='string')$('status').textContent=added;else{picked=added;chosen=-1;$('status').textContent='';}
  return;
 }
 if(tool==='drain'){
  // Near the edge of an exact platform, use the closest spot that is on it.
  const at=[0,-1,1].map((d):Spot=>[i,j,k+d]).find(s=>landing(drawing,s));
  if(!at)return;
  const kind=$<HTMLSelectElement>('drain-kind').value as DrainSpawn['kind'],count=Number($<HTMLSelectElement>('drain-count').value);
  const drains=drawing.drains??=[],n=drains.findIndex(d=>spotKey(d.at)===spotKey(at));
  if(n<0){if(drains.length<MOST_DRAINS)drains.push({at,kind,count});}
  // Clicking a drain again removes it, unless the choices changed.
  else if(drains[n].kind===kind&&drains[n].count===count)drains.splice(n,1);
  else drains[n]={at,kind,count};
  return;
 }
 if(tool==='erase')return;
 drawing.cells[key]=tool;
 // The first block placed takes the spawn, so an empty drawing is playable at once.
 if(!drawing.cells[spotKey(drawing.spawn)])drawing.spawn=spot;
}

/** The exact platform filling a spot, or -1. */
function pieceAt([i,j,k]:Spot){
 const x=CELL_WIDE*i,y=j+.5,z=CELL_WIDE*k;
 return drawing.keep?.fixed?.findIndex(([left,top,width,height,,,mid,depth])=>
  x>=left&&x<=left+width&&y<=top&&y>=top-height&&Math.abs(z-(mid??0))<=(depth??6)/2)??-1;
}

const ray=new T.Raycaster();
function aim(x:number,y:number){
 const r=canvas.getBoundingClientRect();
 ray.setFromCamera(new T.Vector2((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2),flat?ortho:orbit);
}
type Found={spot:Spot;plane:T.Plane};
function pick(x:number,y:number,onto:boolean):Found|undefined{
 aim(x,y);
 if(flat){
  const o=ray.ray.origin,u=Math.round(quarterTurn(o.x,o.z,view).x/CELL_WIDE);
  return {spot:sliceSpot(u,Math.floor(o.y)),plane:new T.Plane()};
 }
 const hit=ray.intersectObjects(picks,false)[0];
 if(hit&&hit.object.userData.piece!==undefined){
  // An exact platform: markers sit on its top, and new blocks go against the face clicked.
  const n=hit.face!.normal,p=hit.point,top=drawing.keep!.fixed![hit.object.userData.piece][1];
  const spot:Spot=onto?[Math.round(p.x/CELL_WIDE),top-1,Math.round(p.z/CELL_WIDE)]
   :[Math.round((p.x+n.x)/CELL_WIDE),Math.floor(p.y+n.y*.5),Math.round((p.z+n.z)/CELL_WIDE)];
  return {spot,plane:new T.Plane(new T.Vector3(0,1,0),-p.y)};
 }
 if(hit){
  const [i,j,k]=hit.object.userData.spot as Spot,n=hit.face!.normal;
  const spot:Spot=onto?[i,j,k]:[i+n.x,j+n.y,k+n.z];
  // A drag keeps painting on the layer of the face that was clicked.
  const axis=new T.Vector3(Math.abs(n.x),Math.abs(n.y),Math.abs(n.z));
  return {spot,plane:new T.Plane().setFromNormalAndCoplanarPoint(axis,new T.Vector3(CELL_WIDE*spot[0],spot[1]+.5,CELL_WIDE*spot[2]))};
 }
 const at=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3());
 // On bare grid the block sits under it, so its top is the game's ground height.
 if(at&&!onto)return {spot:[Math.round(at.x/CELL_WIDE),-1,Math.round(at.z/CELL_WIDE)],plane:new T.Plane(new T.Vector3(0,1,0),.5)};
}
const onto=(erase:boolean)=>erase||MARKERS.includes(tool);

let drag:{button:number;x:number;y:number;moved:boolean;erase:boolean;box:boolean;from?:Spot;to?:Spot;plane?:T.Plane;done:Set<string>}|undefined;
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{
 canvas.setPointerCapture(e.pointerId);
 if(e.button===0&&!e.altKey&&!e.shiftKey){
  const hit=monsterAt(e.clientX,e.clientY);
  if(hit){if(tool==='erase')removeMonster(hit.index);else grabMonster(hit);return;}
  const object=objectAt(e.clientX,e.clientY);
  if(object){if(tool==='erase')dropObjectAway(object);else grabObject(object);return;}
  if(chosen>=0||picked){chosen=-1;picked=undefined;showMonsters();showObjects();}
 }
 const erase=e.button===2||tool==='erase';
 drag={button:e.button,x:e.clientX,y:e.clientY,moved:false,erase,box:e.shiftKey,done:new Set()};
 if(e.button!==0)return;
 const found=pick(e.clientX,e.clientY,onto(erase));
 if(!found){drag=undefined;return;}
 if(e.altKey){
  const type=drawing.cells[spotKey(found.spot)]??(flat?undefined:drawing.cells[spotKey(pick(e.clientX,e.clientY,true)!.spot)]);
  if(type)tool=type;
  drag=undefined;refresh();return;
 }
 remember();
 drag.from=drag.to=found.spot;drag.plane=found.plane;
 if(!drag.box){apply(found.spot,erase);drag.done.add(spotKey(found.spot));keep();refresh();}
});
canvas.addEventListener('pointermove',e=>{
 if(hauling){haulMonster(e.clientX,e.clientY);return;}
 if(carrying){carryObject(e.clientX,e.clientY);return;}
 if(!drag){
  const over=monsterAt(e.clientX,e.clientY);
  canvas.style.cursor=over?(over.side?'ew-resize':'grab'):'';
  if(!over&&objectAt(e.clientX,e.clientY)){canvas.style.cursor='grab';cursor.visible=false;return;}
  if(over){cursor.visible=false;return;}
  const found=pick(e.clientX,e.clientY,onto(tool==='erase'));
  cursor.visible=!!found;
  if(found){cursor.position.set(CELL_WIDE*found.spot[0],found.spot[1]+.5,CELL_WIDE*found.spot[2]);cursor.scale.set(CELL_WIDE,1,CELL_WIDE);}
  return;
 }
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(drag.button===0){
  if(MARKERS.includes(tool)||!drag.from)return;
  let spot:Spot|undefined;
  if(flat)spot=pick(e.clientX,e.clientY,false)?.spot;
  else{
   aim(e.clientX,e.clientY);
   const at=ray.ray.intersectPlane(drag.plane!,new T.Vector3());
   if(at)spot=[Math.round(at.x/CELL_WIDE),Math.floor(at.y+1e-4),Math.round(at.z/CELL_WIDE)];
  }
  if(!spot)return;
  drag.to=spot;
  if(drag.box){
   const a=drag.from;
   cursor.visible=true;cursor.position.set((a[0]+spot[0])*CELL_WIDE/2,(a[1]+spot[1])/2+.5,(a[2]+spot[2])*CELL_WIDE/2);
   cursor.scale.set((Math.abs(a[0]-spot[0])+1)*CELL_WIDE,Math.abs(a[1]-spot[1])+1,(Math.abs(a[2]-spot[2])+1)*CELL_WIDE);
  }else if(!drag.done.has(spotKey(spot))){drag.done.add(spotKey(spot));apply(spot,drag.erase);keep();refresh();}
  return;
 }
 if(!drag.moved&&Math.hypot(dx,dy)<5)return;
 drag.moved=true;drag.x=e.clientX;drag.y=e.clientY;
 if(drag.button===2&&!flat){yaw-=dx*.008;pitch=Math.max(-.1,Math.min(1.5,pitch+dy*.008));}
 else{
  const per=(flat?zoom:distance*.73)/canvas.clientHeight,angle=flat?view*Math.PI/2:yaw;
  target.x-=Math.cos(angle)*dx*per;target.z+=Math.sin(angle)*dx*per;target.y+=dy*per;
 }
});
canvas.addEventListener('lostpointercapture',()=>{if(hauling)dropMonster();if(carrying)dropObject();});
canvas.addEventListener('pointerup',e=>{
 if(hauling){dropMonster();return;}
 if(carrying){dropObject();return;}
 const d=drag;drag=undefined;
 if(!d)return;
 if(d.button===0&&d.box&&d.from&&d.to){
  const [a,b]=[d.from,d.to];
  for(let i=Math.min(a[0],b[0]);i<=Math.max(a[0],b[0]);i++)
   for(let j=Math.min(a[1],b[1]);j<=Math.max(a[1],b[1]);j++)
    for(let k=Math.min(a[2],b[2]);k<=Math.max(a[2],b[2]);k++)apply([i,j,k],d.erase);
  keep();refresh();
 }else if(d.button===2&&!d.moved){
  const monster=monsterAt(e.clientX,e.clientY);
  if(monster){removeMonster(monster.index);return;}
  const object=objectAt(e.clientX,e.clientY);
  if(object){dropObjectAway(object);return;}
  const found=pick(e.clientX,e.clientY,true);
  if(found&&(drawing.cells[spotKey(found.spot)]||pieceAt(found.spot)>=0)){remember();apply(found.spot,true);keep();refresh();}
 }
});
canvas.addEventListener('wheel',e=>{
 e.preventDefault();
 const f=e.deltaY>0?1.1:1/1.1;
 if(flat)zoom=Math.max(8,Math.min(140,zoom*f));else distance=Math.max(10,Math.min(260,distance*f));
},{passive:false});

function setFlat(v:number){
 flat=true;view=v;
 // Start on the depth that holds the most blocks above the floor.
 const count=new Map<number,number>();
 for(const key of Object.keys(drawing.cells)){const s=spotOf(key);if(s[1]>=0)count.set(depthOf(s),(count.get(depthOf(s))??0)+1);}
 slice=[...count].sort((a,b)=>b[1]-a[1])[0]?.[0]??0;
 refresh();
}

addEventListener('keydown',e=>{
 if(e.target instanceof HTMLInputElement&&e.target.type!=='range')return;
 if((e.ctrlKey||e.metaKey)&&(e.code==='KeyZ'||e.code==='KeyY')){
  e.preventDefault();
  if(e.code==='KeyY'||e.shiftKey)step(redo,undo);else step(undo,redo);
  return;
 }
 if(e.ctrlKey||e.metaKey)return;
 if(MOVES.includes(e.code)){
  e.preventDefault();
  // Flat views only turn in quarters; in 3D the held key is read every frame.
  if(flat&&(e.code==='ArrowLeft'||e.code==='ArrowRight')){if(!e.repeat)setFlat((view+(e.code==='ArrowLeft'?3:1))%4);}
  else held.add(e.code);
  return;
 }
 const digit=/^Digit([1-9])$/.exec(e.code);
 if(digit)tool=TOOLS[Number(digit[1])-1];
 else if((e.code==='Delete'||e.code==='Backspace')&&chosen>=0&&!hauling)return removeMonster(chosen);
 else if((e.code==='Delete'||e.code==='Backspace')&&picked&&!carrying)return dropObjectAway(picked);
 else if(e.code==='Escape'){chosen=-1;picked=undefined;}
 else if(e.code==='KeyX')tool='erase';
 else if(e.code==='KeyF'){if(!flat)return setFlat(view);flat=false;}
 else if(e.code==='KeyQ'||e.code==='KeyE'){const d=e.code==='KeyQ'?-1:1;if(flat)return setFlat((view+d+4)%4);yaw+=d*Math.PI/2;return;}
 else if(e.code==='BracketLeft')slice--;
 else if(e.code==='BracketRight')slice++;
 else return;
 refresh();
});

// ---- camera: arrows or right stick turn, WASD or left stick pan, triggers zoom ----
const MOVES=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
const held=new Set<string>();
addEventListener('keyup',e=>held.delete(e.code));
addEventListener('blur',()=>held.clear());
let lastPad:PadInput|undefined;
function moveCamera(dt:number){
 let pad:PadInput|undefined;
 try{if(document.hasFocus()&&$('playtest').hidden)pad=decodePad(preferredGamepad(navigator.getGamepads?.()??[]));}catch{/* no controller */}
 const key=(code:string)=>held.has(code)?1:0;
 const turn=key('ArrowRight')-key('ArrowLeft')+(pad?.aimX??0),tilt=key('ArrowUp')-key('ArrowDown')+(pad?.aimY??0);
 const right=key('KeyD')-key('KeyA')+(pad?.move??0),up=key('KeyW')-key('KeyS')+(pad?.forward??0);
 if(flat){
  // A right-stick flick steps to the next side.
  const flick=(x:number)=>Math.abs(x)>.6?Math.sign(x):0;
  const now=flick(pad?.aimX??0);
  if(now&&!flick(lastPad?.aimX??0))setFlat((view+now+4)%4);
  const speed=zoom*.8*dt,angle=view*Math.PI/2;
  target.x+=Math.cos(angle)*right*speed;target.z-=Math.sin(angle)*right*speed;target.y+=up*speed;
 }else{
  yaw+=turn*1.8*dt;pitch=Math.max(-.1,Math.min(1.5,pitch+tilt*1.4*dt));
  const speed=distance*.6*dt;
  target.x+=(Math.cos(yaw)*right-Math.sin(yaw)*up)*speed;
  target.z+=(-Math.sin(yaw)*right-Math.cos(yaw)*up)*speed;
 }
 const out=(pad?.fluid?1:0)-(pad?.fire?1:0);
 if(out){const f=Math.pow(2.5,out*dt);if(flat)zoom=Math.max(8,Math.min(140,zoom*f));else distance=Math.max(10,Math.min(260,distance*f));}
 lastPad=pad;
}

// ---- panel ----
for(const [n,t] of TOOLS.entries()){
 const b=document.createElement('button');b.dataset.tool=t;
 const block=t in BLOCKS?BLOCKS[t as Block]:undefined;
 b.textContent=(n<9?n+1+' ':'')+(block?.label??(t==='spawn'?'Spawn':t==='checkpoint'?'Checkpoint':t==='monster'?'Monster':t==='object'?'Object':t==='drain'?'Sewer drain':'Erase'));
 b.title=block?.help??(t==='drain'?'drops monsters here after a turn':'');
 if(t==='object')b.style.setProperty('--swatch','#ffc12e');
 if(t==='monster')b.style.setProperty('--swatch','#b26cff');
 if(t==='drain')b.style.setProperty('--swatch',DRAIN_COLOR);
 if(block)b.style.setProperty('--swatch',block.color);
 b.onclick=()=>{tool=t;refresh();};$('tools').append(b);
}
for(const [kind,{name}] of Object.entries(enemyStats))$<HTMLSelectElement>('monster-kind').add(new Option(name,kind,kind==='smallfry',kind==='smallfry'));
for(const [kind,name] of Object.entries(objectKinds))$<HTMLSelectElement>('object-kind').add(new Option(name,kind));
for(const kind of drainKinds)$<HTMLSelectElement>('drain-kind').add(new Option(kind[0].toUpperCase()+kind.slice(1),kind));
for(let v=0;v<4;v++)$('preview'+v).onclick=()=>setFlat(v);
$('free').onclick=()=>{flat=false;refresh();};
$('undo').onclick=()=>step(undo,redo);
$('redo').onclick=()=>step(redo,undo);
$<HTMLInputElement>('cut').oninput=e=>{const v=Number((e.target as HTMLInputElement).value);cut=v>=16?99:v;build();};
$('clear').onclick=()=>{
 if(!confirm('Remove every block? Undo brings them back until you reload.'))return;
 remember();drawing={cells:{},spawn:[0,-1,0],checkpoints:[],keep:drawing.keep&&{...drawing.keep,fixed:[]}};keep();refresh();
};
$('fresh').onclick=()=>{
 if(!confirm('Replace the drawing with the starter towers? Undo brings it back until you reload.'))return;
 remember();drawing={...starterDrawing(),keep:drawing.keep&&{...drawing.keep,fixed:[]}};keep();refresh();
};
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
  remember();drawing=next;keep();refresh();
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
 const response=await fetch(`/world/${MAP}.json`,{cache:'no-store'});
 const course=await response.json();
 if(!response.ok||!validCourse(course))throw new Error('Could not read the saved '+TITLE+'.');
 return cloneCourse(course);
}
$('save').onclick=async()=>{
 const course=toCourse(drawing,NAME);
 try{
  await publishCourse(MAP,course,published);
  published=JSON.stringify(cloneCourse(course));
  $('status').textContent='Saved. '+TITLE+' in the game now uses this layout.';
 }catch(error){$('status').textContent=(error as Error).message;}
};

const picker=$<HTMLSelectElement>('level');
for(const index of LEVELS)picker.add(new Option(courses[index].name,String(index)));
picker.value=String(MAP);
picker.onchange=()=>{location.search='?level='+picker.value;};
$<HTMLAnchorElement>('open').href='/?map='+MAP;

async function load(){
 let saved:Course|undefined;
 try{saved=await fetchPublished();published=JSON.stringify(saved);}
 catch(error){$('status').textContent=(error as Error).message;}
 let draft:Drawing|undefined;
 try{const text=localStorage.getItem(DRAFT);if(text)draft=JSON.parse(text);}catch{/* start from the saved course */}
 const built=saved&&fromCourse(saved);
 drawing=draft??built??starterDrawing();
 if(drawing.keep)drawing.keep.name=NAME;
 // Step back far enough to see a long level.
 const reach=Math.max(16,...toCourse(drawing).platforms.flatMap(([left,,width])=>[Math.abs(left),Math.abs(left+width)]));
 distance=Math.min(260,Math.max(62,reach*2.4));
 if(draft)$('status').textContent='Restored your unsaved drawing.';
 else if(saved&&!built)$('status').textContent='The old '+TITLE+' is not made of blocks, so this is a block rebuild. The game keeps the old one until you save.';
 refresh();
}

let before=performance.now();
function frame(now:number){
 moveCamera(Math.min(.05,(now-before)/1000));before=now;
 monsters.animate(now/1000,flat?view*Math.PI/2:yaw,flat?zoom/40:distance/60);
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(w&&h){
  if(canvas.width!==Math.floor(w*renderer.getPixelRatio())||canvas.height!==Math.floor(h*renderer.getPixelRatio()))renderer.setSize(w,h,false);
  if(flat){
   const angle=view*Math.PI/2;
   ortho.top=zoom/2;ortho.bottom=-zoom/2;ortho.left=-zoom*w/h/2;ortho.right=zoom*w/h/2;ortho.updateProjectionMatrix();
   ortho.position.set(target.x+Math.sin(angle)*300,target.y,target.z+Math.cos(angle)*300);ortho.lookAt(target);
   renderer.render(scene,ortho);
  }else{
   orbit.aspect=w/h;orbit.updateProjectionMatrix();
   orbit.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(distance).add(target);
   orbit.lookAt(target);renderer.render(scene,orbit);
  }
 }
 requestAnimationFrame(frame);
}
void load();
requestAnimationFrame(frame);
