// Crates, golden eggs, locked doors and bomb targets, as the block editor places and moves them.
import {gateSize,type Course,type GateSpawn} from './maps.ts';
import {resizedSurface,type Drawing,type Kept} from './corner-blocks.ts';
import {deckAt,roomPlatform} from './room-shape.ts';

export const objectKinds={crate:'Crate',egg:'Golden egg',gate:'Locked door',target:'Bomb target'} as const;
export type ObjectKind=keyof typeof objectKinds;
/** Which one: crates, eggs and doors by their place in the list, targets by their checkpoint. */
export type Placed={kind:ObjectKind;index:number};
export type Place={x:number;y:number;z?:number};
const MOST=60;
const tidy=(n:number)=>Math.round(n*1000)/1000+0;

export function placedObjects(keep:Kept|undefined):(Placed&Place)[]{
 if(!keep)return [];
 return [
  ...(keep.crates??[]).map(({x,y,z},index)=>({kind:'crate' as const,index,x,y,z})),
  ...(keep.eggs??[]).map(({x,y,z},index)=>({kind:'egg' as const,index,x,y,z})),
  ...(keep.gates??[]).map(({x,y,z},index)=>({kind:'gate' as const,index,x,y,z})),
  ...(keep.targets??[]).flatMap((at,index)=>at?[{kind:'target' as const,index,...at}]:[])
 ];
}
/** Where an object goes on a platform. */
export const settle=(course:Course,deck:number,x:number,z:number):Place=>({x:tidy(x),y:course.platforms[deck][1],z:tidy(z)});
/** Where a door goes on a platform: with its sides on the grid, as a block has them, and all of it on the platform if it fits. */
export function settleDoor(course:Course,deck:number,gate:GateSpawn,x:number,z:number):Place{
 const {width,depth}=gateSize(gate),[left,,across]=course.platforms[deck],{z:middle,depth:deep}=roomPlatform(course,deck);
 const snap=(at:number,size:number,low:number,span:number)=>{
  if(!Number.isInteger(size))return at;
  const side=Math.round(at-size/2);
  return (size<=span?Math.max(low,Math.min(low+span-size,side)):side)+size/2;
 };
 return settle(course,deck,snap(x,width,left,across),snap(z,depth,middle-deep/2,deep));
}
export function moveObject(keep:Kept,{kind,index}:Placed,{x,y,z}:Place){
 const put=<T extends Place>({z:_,...rest}:T)=>({...rest,x,y,...(z===undefined?{}:{z})});
 if(kind==='crate')keep.crates=keep.crates!.map((old,i)=>i===index?put(old):old);
 else if(kind==='egg')keep.eggs=keep.eggs!.map((old,i)=>i===index?put(old):old);
 else if(kind==='gate')keep.gates=keep.gates!.map((old,i)=>i===index?put(old):old);
 else keep.targets=keep.targets!.map((old,i)=>i===index?put(old!):old);
}
/** A door with one side moved by whole meters. The opposite side stays put, and it keeps standing on its floor. `z` is its depth.
    Returns nothing if that is not possible. */
export function stretchDoor(course:Course,gate:GateSpawn,z:number,axis:0|1|2,face:-1|1,steps:number):GateSpawn|undefined{
 if(axis===1&&face<0)return;
 const {width,depth}=gateSize(gate),{height}=gate;
 const next=resizedSurface([gate.x-width/2,gate.y+height,width,height,null,null,z,depth],axis,face,steps);
 if(!next)return;
 const [left,,w,h,,,mid,d]=next,x=tidy(left+w/2),deep=tidy(mid!);
 if(h<1.2||deckAt(course,x,gate.y,deep)<0)return;
 return {...gate,x,z:deep,width:tidy(w),height:tidy(h),depth:tidy(d!)};
}
/** Adds an object, or says why it cannot be added. */
export function addObject(drawing:Drawing,kind:ObjectKind,at:Place):Placed|string{
 const keep=drawing.keep!;
 if(kind!=='target'){
  const list=(kind==='crate'?keep.crates:kind==='egg'?keep.eggs:keep.gates)??[];
  if(list.length>=MOST)return `A level holds up to ${MOST} of these.`;
  if(kind==='crate')keep.crates=[...list,at];else if(kind==='egg')keep.eggs=[...list,at];
  else keep.gates=[...keep.gates??[],{...at,height:2,width:1,depth:1}];
  return {kind,index:list.length};
 }
 const targets=drawing.checkpoints.map((_,i)=>keep.targets?.[i]??null),index=targets.indexOf(null);
 if(!targets.length)return 'Add a checkpoint first. A bomb target opens a checkpoint.';
 if(index<0)return 'Every checkpoint has its target. Drag one to move it.';
 targets[index]=at;keep.targets=targets;
 return {kind,index};
}
export function removeObject(keep:Kept,{kind,index}:Placed){
 if(kind==='egg')keep.eggs=keep.eggs!.filter((_,i)=>i!==index);
 else if(kind==='gate')keep.gates=keep.gates!.filter((_,i)=>i!==index);
 else if(kind==='target')keep.targets=keep.targets!.map((old,i)=>i===index?null:old);
 else keep.crates=keep.crates!.filter((_,i)=>i!==index);
}
/** Puts a key in a crate, or takes it out. */
export function holdKey(keep:Kept,index:number,on:boolean){
 keep.crates=keep.crates!.map((old,i)=>{
  if(i!==index)return old;
  const {key:_,...crate}=old;
  return on?{...crate,key:true}:crate;
 });
}
/** Give a target to another checkpoint, trading places if that one has a target too. */
export function assignTarget(drawing:Drawing,from:number,to:number){
 const targets=drawing.checkpoints.map((_,i)=>drawing.keep!.targets?.[i]??null);
 [targets[from],targets[to]]=[targets[to],targets[from]];
 drawing.keep!.targets=targets;
}
