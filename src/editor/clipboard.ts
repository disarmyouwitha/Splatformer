/** Copying and pasting what is selected. */
import {copySurfaces,cubeRoofCenter,toCourse,type Drain,type Spot} from '../corner-blocks.ts';
import {gateSize,type Course,type EnemySpawn,type GateSpawn,type Platform} from '../maps.ts';
import {standOn} from '../monster-place.ts';
import {addObject,placedObjects,settle,settleDoor,type ObjectKind,type Place} from '../placed-objects.ts';
import {deckAt} from '../room-shape.ts';
import {refresh,remember,update} from './draft.ts';
import {NAME} from './level.ts';
import {$,ed,deselect,MOST_DRAINS,MOST_MONSTERS} from './state.ts';

/** A copy of what was selected, so later edits to it don't matter. A paste goes beside the last one. */
type Copied={surfaces:Platform[]}|{object:ObjectKind;at:Place;/** What a crate or a door has of its own. */own?:{key?:boolean;topOnly?:boolean;height?:number;width?:number;depth?:number}}|{monster:EnemySpawn}|{drain:Drain};
let copied:Copied|undefined;
const say=(text:string)=>{$('status').textContent=text;};

function ownOf(kind:ObjectKind,index:number){
 const from=kind==='crate'?ed.drawing.keep!.crates![index]:kind==='gate'?ed.drawing.keep!.gates![index]:undefined;
 if(!from)return;
 const {x:_x,y:_y,z:_z,...own}=from;
 return own;
}
/** Returns whether there was anything to copy. */
export function copySelected(){
 const {keep}=ed.drawing,{marker,picked}=ed;
 const object=picked&&placedObjects(keep).find(o=>o.kind===picked.kind&&o.index===picked.index),monster=keep?.enemies[ed.chosen];
 const fresh:Copied|undefined=ed.selected.length?{surfaces:ed.selected}:object?{object:object.kind,at:{x:object.x,y:object.y,z:object.z},own:ownOf(object.kind,object.index)}:
  monster?{monster}:marker?.kind==='drain'?{drain:ed.drawing.drains![marker.index]}:undefined;
 if(!fresh){
  if(marker)say(marker.kind==='spawn'?'A level has one spawn.':'Add another checkpoint with the Checkpoint tool.');
  return !!marker;
 }
 copied=structuredClone(fresh);say('Copied. Ctrl+V pastes it beside the original.');
 return true;
}
/** The closest free spot on the same platform. */
function spotBeside(course:Course,{x,y,z}:Place,fits=(_deck:number,_x:number,_z:number)=>true):{deck:number;x:number;z:number}|undefined{
 const deck=deckAt(course,x,y,z);
 if(deck<0)return;
 const at=z??course.platforms[deck][6]??0,{keep,spawn,checkpoints,drains=[]}=ed.drawing,spots:Spot[]=[spawn,...checkpoints,...drains.map(d=>d.at)];
 const taken=[...placedObjects(keep),...keep?.enemies??[],...spots.map(([i,j,k])=>({x:i,y:j+1,z:k}))].filter(o=>Math.abs(o.y-y)<.01);
 for(let n=1;n<=40;n++)for(const [dx,dz] of [[n,0],[-n,0],[0,n],[0,-n]]){
  const spot=cubeRoofCenter(course,deck,x+dx,at+dz);
  if(!spot||Math.abs(spot.x-x-dx)>.51||Math.abs(spot.z-at-dz)>.51||Math.hypot(spot.x-x,spot.z-at)<.9)continue;
  const walled=course.platforms.some(([left,top,width,height,,,mid,depth],i)=>i!==deck&&spot.x>left-.49&&spot.x<left+width+.49&&
   Math.abs(spot.z-(mid??0))<(depth??6)/2+.49&&top>y+.01&&top-height<y+1);
  if(!walled&&fits(deck,spot.x,spot.z)&&!taken.some(o=>Math.abs(o.x-spot.x)<.99&&(o.z===undefined||Math.abs(o.z-spot.z)<.99)))return {deck,...spot};
 }
}
/** Pastes the copy, and selects it. Returns whether there was anything to paste. */
export function paste(){
 if(!copied)return false;
 const before=JSON.stringify(ed.drawing),problem=add(copied);
 if(problem){ed.drawing=JSON.parse(before);say(problem);refresh();return true;}
 say('');remember(before);update();
 return true;
}
function add(what:Copied):string|undefined{
 if('surfaces' in what){
  const copies=copySurfaces(ed.drawing,what.surfaces,NAME);
  if(!copies)return 'There is no free space beside it.';
  deselect();ed.selected=copies;what.surfaces=structuredClone(copies);
  return;
 }
 const course=toCourse(ed.drawing,NAME),from='object' in what?what.at:'monster' in what?what.monster:{x:what.drain.at[0],y:what.drain.at[1]+1,z:what.drain.at[2]};
 const door:GateSpawn|undefined='object' in what&&what.object==='gate'?{...what.at,height:2,...what.own}:undefined;
 // A wide door has to clear the one it is a copy of.
 const spot=spotBeside(course,from,door&&((deck,x,z)=>{
  const {width,depth}=gateSize(door),at=settleDoor(course,deck,door,x,z);
  return Math.abs(at.x-door.x)>width-.01||Math.abs(at.z!-(door.z??at.z!))>depth-.01;
 }));
 if(!spot)return 'There is no free spot beside it on that platform.';
 const keep=ed.drawing.keep??={name:course.name,start:course.start,puzzles:course.puzzles,enemies:[]};
 if('object' in what){
  const at=door?settleDoor(course,spot.deck,door,spot.x,spot.z):settle(course,spot.deck,spot.x,spot.z),added=addObject(ed.drawing,what.object,at);
  if(typeof added==='string')return added;
  const list=what.object==='crate'?keep.crates:what.object==='gate'?keep.gates:undefined;
  if(list)Object.assign(list[added.index],what.own);
  ed.selected=[];deselect();ed.picked=added;what.at=at;
 }else if('monster' in what){
  if(keep.enemies.length>=MOST_MONSTERS)return `A level holds up to ${MOST_MONSTERS} monsters.`;
  what.monster=standOn(course,what.monster,spot.deck,spot.x,spot.z);
  keep.enemies=[...keep.enemies,structuredClone(what.monster)];
  ed.selected=[];deselect();ed.chosen=keep.enemies.length-1;
 }else{
  const drains=ed.drawing.drains??=[];
  if(drains.length>=MOST_DRAINS)return `A level holds up to ${MOST_DRAINS} sewer drains.`;
  what.drain.at=[spot.x,what.drain.at[1],spot.z];
  drains.push(structuredClone(what.drain));
  ed.selected=[];deselect();ed.marker={kind:'drain',index:drains.length-1};
 }
}
