/** Monsters and objects: drag one to move it. A monster has arrows that set how far it patrols. */
import * as T from 'three';
import {enemyStats} from '../enemy-stats.ts';
import {toCourse,checkpointText,cubeRoofCenter,removeCheckpoint,type Spot} from '../corner-blocks.ts';
import {labelBack,labelLift} from '../label.ts';
import {enemyDeck} from '../level-data.ts';
import {monsterDepth,patrolSpan,snapHalf,platformInView,setPatrolEnd,standOn,type PatrolSide} from '../monster-place.ts';
import {patrolMargin,type MonsterHit} from '../monster-marks.ts';
import {unsupporting,type EnemySpawn,type Course,type GateSpawn} from '../maps.ts';
import {quarterTurn} from '../quarter-turn.ts';
import {type Placed,placedObjects,objectKinds,removeObject,settle,settleDoor,moveObject,holdKey,stretchDoor,assignTarget} from '../placed-objects.ts';
import {roomPlatform,deckAt} from '../room-shape.ts';
import {NAME} from './level.ts';
import {ed,$,type Marker} from './state.ts';
import {monsters,aim,ray,covered,objects,marks} from './view.ts';
import {change,refresh,remember,update} from './draft.ts';
import {gizmo,handles,pivot} from './surfaces.ts';

const placedMonsters=()=>ed.drawing.keep?.enemies??[];
/** A drawing made from scratch gets a place to keep its monsters. */
export function monsterList(){
 if(!ed.drawing.keep){
  const {name,start,puzzles}=toCourse(ed.drawing,NAME);
  ed.drawing.keep={name,start,puzzles,enemies:[]};
 }
 return ed.drawing.keep.enemies;
}
export function showMonsters(course=toCourse(ed.drawing)){
 const list=placedMonsters();
 if(!list[ed.chosen])ed.chosen=-1;
 monsters.show(list.map((enemy,index)=>{
  const held=enemyDeck(course,enemy)>=0;
  return {enemy,held,z:held?monsterDepth(course,enemy):enemy.z??0,span:patrolSpan(course,enemy,patrolMargin(enemy.kind)),
   chosen:index===ed.chosen};
 }),ed.flat?ed.view:undefined);
 const enemy=list[ed.chosen];
 $('monster-panel').hidden=!enemy;
 if(!enemy)return;
 const {left,right,back,front}=patrolSpan(course,enemy,patrolMargin(enemy.kind)),z=monsterDepth(course,enemy),far=(n:number)=>Math.round(n*10)/10+' m';
 $('monster-name').textContent=enemyStats[enemy.kind].name;
 $('monster-range').textContent=enemyDeck(course,enemy)<0?'Nothing to stand on. Drag it to a platform, or it goes when you save.':
  (right-left<.05?'Stands still seen from the front or back.':`Patrols ${far(enemy.x-left)} left and ${far(right-enemy.x)} right.`)+' '+
  (front-back<.05?'Stands still seen from the sides.':`From the sides, patrols ${far(z-back)} back and ${far(front-z)} forward.`)+
  ' Drag the yellow or blue arrows to change that.';
}
export function monsterAt(x:number,y:number):MonsterHit|undefined{
 aim(x,y);
 const hit=monsters.pick(ray);
 // An arrow can be grabbed through a wall, but not the monster.
 return hit&&!hit.side&&covered(hit.distance)?undefined:hit;
}
export function removeMonster(index:number){
 change(()=>{
  const kept=ed.drawing.keep!;
  kept.enemies=kept.enemies.filter((_,i)=>i!==index);
  // Checkpoints name their guard by number.
  kept.puzzles=kept.puzzles.map(({guard,...goal})=>guard===undefined||guard===index?goal:{...goal,guard:guard>index?guard-1:guard});
  ed.chosen=-1;
 });
}
/** Put a changed monster in the place of the chosen one. */
function replaceChosen(next:EnemySpawn){
 ed.drawing.keep!.enemies=placedMonsters().map((old,i)=>i===ed.chosen?next:old);
}
export let hauling:{course:Course;enemy:EnemySpawn;side?:PatrolSide;grip:number;moved:boolean;before:string}|undefined;
/** Where the pointer is along one of the patrols of a monster: across the room, or its depth. */
function alongPatrol(enemy:EnemySpawn,z:number,side:PatrolSide){
 const deep=side==='back'||side==='front';
 if(ed.flat)return deep?ray.ray.origin.z:ray.ray.origin.x;
 const on=new T.Vector3(),end=(way:number)=>deep?new T.Vector3(enemy.x,enemy.y,way*400):new T.Vector3(way*400,enemy.y,z);
 ray.ray.distanceSqToSegment(end(-1),end(1),undefined,on);
 return deep?on.z:on.x;
}
export function grabMonster(hit:MonsterHit){
 ed.chosen=hit.index;ed.picked=ed.marker=undefined;showObjects();showMarker();
 const course=toCourse(ed.drawing),enemy=placedMonsters()[ed.chosen];
 const span=patrolSpan(course,enemy,patrolMargin(enemy.kind));
 hauling={course,enemy,side:hit.side,grip:hit.side?span[hit.side]-alongPatrol(enemy,monsterDepth(course,enemy),hit.side):0,moved:false,
  before:JSON.stringify(ed.drawing)};
 showMonsters(course);
}
function snapOnDeck(course:Course,index:number,x:number,z:number){
 if(index<0)return;
 const at=cubeRoofCenter(course,index,x,z);
 if(at)return {index,...at};
}
/** The platform the pointer means, and where on it, for something being dragged from a spot. Call aim() first. */
function deckUnder(course:Course,from:{x:number;y:number},depth:number,now:number):{index:number;x:number;z:number}|undefined{
 if(ed.flat){
  const {origin}=ray.ray,u=quarterTurn(origin.x,origin.z,ed.view).x,here=quarterTurn(from.x,depth,ed.view);
  const index=platformInView(course,u,origin.y-.8,ed.view,here.z);
  const at=quarterTurn(u,here.z,(4-ed.view)%4);
  return snapOnDeck(course,index,at.x,at.z);
 }
 const hit=ray.intersectObjects(ed.picks,false)[0];
 let index=-1,at:T.Vector3|undefined=hit?.point;
 if(hit){
  // Any side of a platform or tower leads to the top above the pointer.
  const inside=hit.point.clone().addScaledVector(hit.face!.normal,-.05);
  for(const [i,[left,top,width,,coat,,z,depth]] of course.platforms.entries()){
   if((i===0&&course.ghostFloor)||unsupporting(coat)||top<inside.y-.1)continue;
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
export function haulMonster(x:number,y:number){
 const {course,enemy,side,grip}=hauling!;
 aim(x,y);
 let next:EnemySpawn|undefined;
 if(side)next=setPatrolEnd(course,enemy,side,snapHalf(alongPatrol(enemy,monsterDepth(course,enemy),side)+grip),patrolMargin(enemy.kind));
 else{
  const now=placedMonsters()[ed.chosen],at=deckUnder(course,now,monsterDepth(course,now),enemyDeck(course,now));
  if(at)next=standOn(course,enemy,at.index,at.x,at.z);
 }
 if(!next||JSON.stringify(next)===JSON.stringify(placedMonsters()[ed.chosen]))return;
 hauling!.moved=true;
 replaceChosen(next);
 showMonsters(course);
}
export function dropMonster(){
 const {moved,before}=hauling!;
 hauling=undefined;
 if(moved){remember(before);update();}
}
/** Give the chosen monster a patrol to every end of its platform, or none. */
function wholePatrol(whole:boolean){
 const course=toCourse(ed.drawing),margin=patrolMargin(placedMonsters()[ed.chosen].kind);
 let enemy=placedMonsters()[ed.chosen];
 const own={left:enemy.x,right:enemy.x,back:monsterDepth(course,enemy),front:monsterDepth(course,enemy)};
 for(const side of ['left','right','back','front'] as const)enemy=setPatrolEnd(course,enemy,side,whole?(side==='left'||side==='back'?-1e3:1e3):own[side],margin);
 change(()=>replaceChosen(enemy));
}
$('monster-still').onclick=()=>wholePatrol(false);
$('monster-whole').onclick=()=>wholePatrol(true);
$('monster-remove').onclick=()=>removeMonster(ed.chosen);

export let carrying:{course:Course;moved:boolean;before:string}|undefined;
const samePlaced=(a:Placed|undefined,b:Placed)=>a?.kind===b.kind&&a.index===b.index;
const objectDepth=(course:Course,at:{x:number;y:number;z?:number})=>at.z??roomPlatform(course,Math.max(0,deckAt(course,at.x,at.y))).z;
const pickedPlace=()=>placedObjects(ed.drawing.keep).find(o=>samePlaced(ed.picked,o));
export function showObjects(course=toCourse(ed.drawing)){
 const list=placedObjects(ed.drawing.keep).filter(o=>o.kind!=='target'||o.index<ed.drawing.checkpoints.length);
 if(!list.some(o=>samePlaced(ed.picked,o)))ed.picked=undefined;
 objects.show(list.map(o=>({...o,z:objectDepth(course,o),held:deckAt(course,o.x,o.y,o.z)>=0,chosen:samePlaced(ed.picked,o)})),
  ed.drawing.keep);
 showArrows(course);
 $('object-panel').hidden=!ed.picked;
 if(!ed.picked)return;
 const {kind,index}=ed.picked,keep=ed.drawing.keep!;
 $('object-name').textContent=objectKinds[kind];
 $('object-key-row').hidden=$('object-top-row').hidden=kind!=='crate';$('object-door-help').hidden=kind!=='gate';$('object-goal-row').hidden=kind!=='target';
 if(kind==='crate'){
  const {key,topOnly}=keep.crates![index];
  $<HTMLInputElement>('object-key').checked=!!key;$<HTMLInputElement>('object-top-only').checked=!!topOnly;
 }
 if(kind==='target'){
  const goal=$<HTMLSelectElement>('object-goal');
  goal.replaceChildren(...ed.drawing.checkpoints.map((_,i)=>new Option('Checkpoint '+(i+1),String(i))));goal.value=String(index);
 }
}
export function objectAt(x:number,y:number):Placed|undefined{
 aim(x,y);
 const hit=objects.pick(ray);
 if(!hit||ed.flat)return hit?.placed;
 const wall=ray.intersectObjects(ed.picks,false)[0];
 return wall&&wall.distance<hit.distance?undefined:hit.placed;
}
export function dropObjectAway(which:Placed){change(()=>{removeObject(ed.drawing.keep!,which);ed.picked=undefined;});}
export function grabObject(which:Placed){
 ed.picked=which;ed.chosen=-1;ed.marker=undefined;showMarker();carrying={course:toCourse(ed.drawing),moved:false,before:JSON.stringify(ed.drawing)};
 showMonsters(carrying.course);showObjects(carrying.course);
}
export function carryObject(x:number,y:number){
 const {course}=carrying!,now=pickedPlace()!;
 aim(x,y);
 const at=deckUnder(course,now,objectDepth(course,now),deckAt(course,now.x,now.y,now.z));
 if(!at)return;
 const gate=ed.picked!.kind==='gate'?ed.drawing.keep!.gates![ed.picked!.index]:undefined;
 const next=gate?settleDoor(course,at.index,gate,at.x,at.z):settle(course,at.index,at.x,at.z);
 if(next.x===now.x&&next.y===now.y&&next.z===now.z)return;
 carrying!.moved=true;moveObject(ed.drawing.keep!,ed.picked!,next);showObjects(course);
}
export function dropObject(){
 const {moved,before}=carrying!;carrying=undefined;
 if(moved){remember(before);update();}
}
/** Where the label of a checkpoint hangs. In the game it goes up further if a block is in the way, until it has a place of its own. */
export function labelSpot(index:number){
 const [x,j,z]=ed.drawing.checkpoints[index];
 return ed.drawing.keep?.puzzles[index]?.label??{x,y:j+1+labelLift,z:z-labelBack};
}
function moveLabel(index:number,x:number,y:number,z:number){checkpointText(ed.drawing,index).label={x:snapHalf(x),y:snapHalf(y),z:snapHalf(z)};}
/** The spawn, checkpoints and drains: where each stands. */
const markerSpot=({kind,index}:Marker):Spot|undefined=>kind==='spawn'?ed.drawing.spawn:kind==='drain'?ed.drawing.drains?.[index]?.at:ed.drawing.checkpoints[index];
export function markerAt(x:number,y:number):Marker|undefined{
 aim(x,y);
 marks.updateMatrixWorld(true);
 const hit=ray.intersectObjects(marks.children,false)[0];
 return hit&&!covered(hit.distance-.3)?hit.object.userData.marker:undefined;
}
export function showMarker(){
 if(ed.marker&&!markerSpot(ed.marker))ed.marker=undefined;
 $('marker-panel').hidden=!ed.marker;
 showArrows();
 if(!ed.marker)return;
 const {kind,index}=ed.marker,count=ed.drawing.checkpoints.length;
 $('marker-name').textContent=kind==='spawn'?'Spawn':kind==='drain'?'Sewer drain':kind==='label'?`Label of checkpoint ${index+1}`:index===count-1?'Exit':`Checkpoint ${index+1}`;
 $('marker-help').textContent=kind==='label'?ed.flat?'Drag it to move it.':'Drag an arrow to move it. In Flat view, drag the label itself.':
  'Drag it to move it.'+(kind==='checkpoint'?' Players reach checkpoints in order, and the last one is the exit.':'');
 $('marker-remove').hidden=kind==='spawn';
 const goal=kind==='checkpoint'||kind==='label'?toCourse(ed.drawing).puzzles[index]:undefined;
 $('marker-text-row').hidden=$('marker-tip-row').hidden=!goal;
 $('marker-home').hidden=!goal?.label;
 if(goal){$<HTMLInputElement>('marker-text').value=goal.name;$<HTMLTextAreaElement>('marker-tip').value=goal.tip;}
}
/** A level always has a spawn, so that one stays. */
export function removeMarker({kind,index}:Marker){
 if(kind==='spawn')return;
 change(()=>{if(kind==='checkpoint')removeCheckpoint(ed.drawing,index);else if(kind==='label')checkpointText(ed.drawing,index).name='';
  else ed.drawing.drains!.splice(index,1);ed.marker=undefined;});
}
export let shifting:{course:Course;moved:boolean;before:string}|undefined;
export function grabMarker(marker:Marker){
 ed.chosen=-1;ed.picked=undefined;ed.marker=marker;
 shifting={course:toCourse(ed.drawing),moved:false,before:JSON.stringify(ed.drawing)};
 refresh();
}
export function shiftMarker(x:number,y:number){
 const {course}=shifting!,spot=markerSpot(ed.marker!)!,[i,j,k]=spot;
 aim(x,y);
 if(ed.marker!.kind==='label'){
  // Only a flat view says which way is meant. In 3D there are arrows.
  if(!ed.flat)return;
  const {index}=ed.marker!,now=labelSpot(index),{origin}=ray.ray,u=quarterTurn(origin.x,origin.z,ed.view).x;
  const at=quarterTurn(snapHalf(u),quarterTurn(now.x,now.z,ed.view).z,(4-ed.view)%4),y=snapHalf(origin.y);
  if(Math.hypot(at.x-now.x,y-now.y,at.z-now.z)<.3)return;
  shifting!.moved=true;moveLabel(index,at.x,y,at.z);refresh();
  return;
 }
 const at=deckUnder(course,{x:i,y:j+1},k,deckAt(course,i,Math.round((j+1)*1e6)/1e6,k));
 if(!at)return;
 const next:Spot=[at.x,course.platforms[at.index][1]-1,at.z];
 if(next.every((n,axis)=>Math.abs(n-spot[axis])<1e-6))return;
 shifting!.moved=true;
 const {kind,index}=ed.marker!;
 if(kind==='spawn')ed.drawing.spawn=next;
 else if(kind==='checkpoint')ed.drawing.checkpoints[index]=next;
 else ed.drawing.drains![index].at=next;
 refresh();
}
export function dropMarker(){
 const {moved,before}=shifting!;shifting=undefined;
 if(moved){remember(before);update();}
}
$('marker-remove').onclick=()=>{if(ed.marker)removeMarker(ed.marker);};
$('marker-home').onclick=()=>change(()=>{delete checkpointText(ed.drawing,ed.marker!.index).label;});
$<HTMLInputElement>('marker-text').onchange=e=>{
 const {index}=ed.marker!,name=(e.target as HTMLInputElement).value.trim();
 change(()=>{checkpointText(ed.drawing,index).name=name;});
};
$<HTMLTextAreaElement>('marker-tip').onchange=e=>{
 const {index}=ed.marker!,tip=(e.target as HTMLTextAreaElement).value.trim();
 change(()=>{checkpointText(ed.drawing,index).tip=tip;});
};
$<HTMLInputElement>('object-top-only').onchange=e=>{
 const crate=ed.drawing.keep!.crates![ed.picked!.index],on=(e.target as HTMLInputElement).checked;
 change(()=>{if(on)crate.topOnly=true;else delete crate.topOnly;});
};
$<HTMLInputElement>('object-key').onchange=e=>{
 const on=(e.target as HTMLInputElement).checked;
 change(()=>holdKey(ed.drawing.keep!,ed.picked!.index,on));
};
/** The door that is picked. In 3D it has the same arrows as a block. */
const pickedDoor=()=>ed.picked?.kind==='gate'&&!ed.flat?ed.drawing.keep?.gates?.[ed.picked.index]:undefined;
/** The label that is picked. Its arrows move it. */
const pickedLabel=()=>ed.marker?.kind==='label'&&!ed.flat?ed.marker.index:undefined;
function showArrows(course=toCourse(ed.drawing)){
 if(stretching||labelling)return;
 const gate=pickedDoor(),label=pickedLabel();
 if(gate)pivot.position.set(gate.x,gate.y+gate.height/2,objectDepth(course,gate));
 else if(label!==undefined){const {x,y,z}=labelSpot(label);pivot.position.set(x,y,z);}
 const shown=!!gate||label!==undefined;
 if(shown)gizmo.showY=true;
 if(shown||!ed.selected.length)gizmo.enabled=handles.visible=shown;
}
let labelling:string|undefined;
let stretching:{course:Course;gate:GateSpawn;from:T.Vector3;axis:0|1|2;face:-1|1;before:string}|undefined;
gizmo.addEventListener('mouseDown',()=>{
 if(pickedLabel()!==undefined){labelling=JSON.stringify(ed.drawing);return;}
 const gate=pickedDoor(),axis=(['X','Y','Z'] as const).findIndex(name=>name===gizmo.axis);
 if(!gate||axis<0)return;
 // The two arrows of an axis share its name.
 const {pointStart}=gizmo as typeof gizmo&{pointStart:T.Vector3};
 stretching={course:toCourse(ed.drawing),gate,from:pivot.position.clone(),axis:axis as 0|1|2,face:pointStart.getComponent(axis)<0?-1:1,
  before:JSON.stringify(ed.drawing)};
});
gizmo.addEventListener('objectChange',()=>{
 if(labelling!==undefined){const {x,y,z}=pivot.position;moveLabel(ed.marker!.index,x,y,z);refresh();return;}
 if(!stretching)return;
 const {course,gate,from,axis,face}=stretching,steps=Math.round(face*(pivot.position.getComponent(axis)-from.getComponent(axis)));
 const next=steps?stretchDoor(course,gate,from.z,axis,face,steps):gate;
 if(!next)return;
 ed.drawing.keep!.gates=ed.drawing.keep!.gates!.map((old,i)=>i===ed.picked!.index?next:old);
 showObjects(course);
});
gizmo.addEventListener('mouseUp',()=>{
 const before=labelling??stretching?.before;
 labelling=stretching=undefined;
 if(before===undefined)return;
 if(before!==JSON.stringify(ed.drawing)){remember(before);update();}else refresh();
});
$<HTMLSelectElement>('object-goal').onchange=e=>{
 const to=Number((e.target as HTMLSelectElement).value);
 change(()=>{assignTarget(ed.drawing,ed.picked!.index,to);ed.picked={kind:'target',index:to};});
};
$('object-remove').onclick=()=>{if(ed.picked)dropObjectAway(ed.picked);};
