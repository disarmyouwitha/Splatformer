// Crates, golden eggs, the locked door and bomb targets, as the block editor places and moves them.
import {crateSize,gateWidth,type Course} from './maps.ts';
import type {Drawing,Kept} from './corner-blocks.ts';
import {deckAt,roomPlatform} from './room-shape.ts';

export const objectKinds={crate:'Crate',egg:'Golden egg',gate:'Locked door',target:'Bomb target'} as const;
export type ObjectKind=keyof typeof objectKinds;
/** Which one: crates and eggs by their place in the list, targets by their checkpoint. */
export type Placed={kind:ObjectKind;index:number};
export type Place={x:number;y:number;z?:number};
const halfWidth:Record<ObjectKind,number>={crate:crateSize/2,egg:.36,gate:gateWidth/2,target:1};
const MOST=60;
const tidy=(n:number)=>Math.round(n*1000)/1000+0;

export function placedObjects(keep:Kept|undefined):(Placed&Place)[]{
 if(!keep)return [];
 return [
  ...(keep.crates??[]).map(({x,y,z},index)=>({kind:'crate' as const,index,x,y,z})),
  ...(keep.eggs??[]).map(({x,y,z},index)=>({kind:'egg' as const,index,x,y,z})),
  ...(keep.gate?[{kind:'gate' as const,index:0,x:keep.gate.x,y:keep.gate.y,z:keep.gate.z}]:[]),
  ...(keep.targets??[]).flatMap((at,index)=>at?[{kind:'target' as const,index,...at}]:[])
 ];
}
/** Where an object goes on a platform: inside its ends, and as deep as asked where there is room to choose. */
export function settle(course:Course,kind:ObjectKind,deck:number,x:number,z:number):Place{
 const {z:middle,depth}=roomPlatform(course,deck),[left,top,width]=course.platforms[deck],half=Math.min(halfWidth[kind],width/2);
 if(course.blockSize===1)return {x:tidy(x),y:top,z:tidy(z)};
 const at=tidy(Math.max(left+half,Math.min(left+width-half,x)));
 // A target always lies across the middle, and narrow paths are walked down the middle.
 const deep=kind==='target'||depth<=6?middle:Math.max(middle-depth/2+1,Math.min(middle+depth/2-1,z));
 return {x:at,y:top,...(deep!==middle||deckAt(course,at,top)!==deck?{z:tidy(deep)}:{})};
}
export function moveObject(keep:Kept,{kind,index}:Placed,{x,y,z}:Place){
 const put=<T extends Place>({z:_,...rest}:T)=>({...rest,x,y,...(z===undefined?{}:{z})});
 if(kind==='crate')keep.crates=keep.crates!.map((old,i)=>i===index?put(old):old);
 else if(kind==='egg')keep.eggs=keep.eggs!.map((old,i)=>i===index?put(old):old);
 else if(kind==='gate')keep.gate={...put(keep.gate!),height:keep.gate!.height};
 else keep.targets=keep.targets!.map((old,i)=>i===index?put(old!):old);
}
/** How tall a door must be to close the way under whatever is above it. */
export function doorHeight(course:Course,{x,y}:Place){
 const above=course.platforms.flatMap(([left,top,width,height,coat],i)=>
  (i===0&&course.ghostFloor)||coat==='glass'||left+width<=x-gateWidth/2||left>=x+gateWidth/2||top-height<y+1.2?[]:[top-height-y]);
 const gap=Math.min(...above);
 return gap<=12?tidy(gap):3;
}
/** Adds an object, or says why it cannot be added. */
export function addObject(drawing:Drawing,course:Course,kind:ObjectKind,at:Place):Placed|string{
 const keep=drawing.keep!;
 if(kind==='crate'||kind==='egg'){
  const list=(kind==='crate'?keep.crates:keep.eggs)??[];
  if(list.length>=MOST)return `A level holds up to ${MOST} of these.`;
  if(kind==='crate')keep.crates=[...list,at];else keep.eggs=[...list,at];
  return {kind,index:list.length};
 }
 if(kind==='gate'){
  if(keep.gate)return 'A level has one locked door. Drag it to move it.';
  if(!keep.crates?.length)return 'Add a crate first. One crate holds the key to the door.';
  if(!keep.crates.some(crate=>crate.key))holdKey(keep,0);
  keep.gate={...at,height:doorHeight(course,at)};
  return {kind,index:0};
 }
 const targets=drawing.checkpoints.map((_,i)=>keep.targets?.[i]??null),index=targets.indexOf(null);
 if(!targets.length)return 'Add a checkpoint first. A bomb target opens a checkpoint.';
 if(index<0)return 'Every checkpoint has its target. Drag one to move it.';
 targets[index]=at;keep.targets=targets;
 return {kind,index};
}
export function removeObject(keep:Kept,{kind,index}:Placed){
 if(kind==='egg')keep.eggs=keep.eggs!.filter((_,i)=>i!==index);
 else if(kind==='gate')delete keep.gate;
 else if(kind==='target')keep.targets=keep.targets!.map((old,i)=>i===index?null:old);
 else{
  const had=keep.crates![index].key;
  keep.crates=keep.crates!.filter((_,i)=>i!==index);
  // The door still needs its key.
  if(had&&keep.gate&&keep.crates.length)holdKey(keep,0);
 }
}
/** Put the key in one crate, or in none. */
export function holdKey(keep:Kept,index:number|null){
 keep.crates=keep.crates!.map(({key:_,...crate},i)=>i===index?{...crate,key:true}:crate);
}
/** Give a target to another checkpoint, trading places if that one has a target too. */
export function assignTarget(drawing:Drawing,from:number,to:number){
 const targets=drawing.checkpoints.map((_,i)=>drawing.keep!.targets?.[i]??null);
 [targets[from],targets[to]]=[targets[to],targets[from]];
 drawing.keep!.targets=targets;
}
