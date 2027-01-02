import test from 'node:test';
import assert from 'node:assert/strict';
import {courses,gateSize,type Course,type Platform} from '../src/maps.ts';
import {courseProblem,validCourse} from '../src/level-data.ts';
import {copySurfaces,fromCourse,keptProps,toCourse,upgradeDraft} from '../src/corner-blocks.ts';
import {starterDrawing} from './starter-drawing.ts';
import {addObject,assignTarget,holdKey,moveObject,placedObjects,removeObject,settle,settleDoor,stretchDoor} from '../src/placed-objects.ts';
import {Props} from '../src/sim/props.ts';
import {Room} from '../src/room.ts';
import {player} from '../src/physics.ts';

const depot=()=>{const drawing=fromCourse(courses.find(c=>c.name.endsWith('Lockbox Depot'))!)!;return {drawing,course:toCourse(drawing)};};
/** Two decks at one height, one behind the other. */
const twoDecks:Course={name:'Decks',square:true,ghostFloor:true,start:{x:-8,y:0,z:0},
 platforms:[[-12,0,24,1.4],[-10,0,20,2,null,null,0,6],[-10,0,20,2,null,null,-8,6],[-4,6,8,1,null,null,-8,6]],puzzles:[],enemies:[]};

test('objects of a level can be listed, moved and saved',()=>{
 const {drawing,course}=depot(),list=placedObjects(drawing.keep);
 assert.equal(list.filter(o=>o.kind==='crate').length,course.crates!.length);
 assert.equal(list.filter(o=>o.kind==='gate').length,1);
 const crate=list.find(o=>o.kind==='crate')!,deck=course.platforms.findIndex((p,i)=>i>0&&p[1]===crate.y&&crate.x>=p[0]&&crate.x<=p[0]+p[2]);
 moveObject(drawing.keep!,crate,settle(course,deck,crate.x+1,0));
 const saved=toCourse(drawing);
 assert.equal(courseProblem(saved),null);
 assert.equal(saved.crates![crate.index].x,crate.x+1);
 assert.equal(saved.crates![crate.index].key,course.crates![crate.index].key);
});

test('an object goes on the deck it was put on',()=>{
 assert.deepEqual(settle(twoDecks,2,1,-8),{x:1,y:0,z:-8});
 const course:Course={...twoDecks,crates:[{x:1,y:0,z:-8,key:true}],eggs:[{x:-3,y:0,z:-8}],gates:[{x:5,y:0,z:-8,height:3}]};
 assert.equal(validCourse(course),true);
 assert.equal(validCourse({...course,eggs:[{x:-3,y:0,z:-30}]}),false);
 // Seen from the side, each stands where the far deck is, at its own depth.
 const from={view:0},props=new Props(course,from);
 from.view=1;
 for(const at of [1,5]){
  const [body,...others]=props.bodies(at);
  assert.equal(others.length,0);assert.ok(Math.abs(Math.abs(body.x+body.w/2)-8)<1e-9);
 }
 assert.deepEqual(props.bodies(-8),[]);
});

test('a door starts 1 m wide and 2 m tall, and a level can hold as many as it has keys',()=>{
 const drawing=fromCourse(twoDecks)!;drawing.keep??={enemies:[],goals:[]} as never;
 const course=toCourse(drawing),deck=course.platforms.findIndex(p=>p[1]===0&&p[6]===-8),keep=drawing.keep!;
 const at=(x:number)=>settle(course,deck,x,-8),problem=()=>courseProblem(toCourse(drawing));
 // A door can come before its key.
 assert.deepEqual(addObject(drawing,'gate',at(0)),{kind:'gate',index:0});
 assert.deepEqual(gateSize(keep.gates![0]),{width:1,depth:1});assert.equal(keep.gates![0].height,2);
 assert.match(problem()!,/1 locked door, but 0 keys/);
 for(const x of [-5,-7])addObject(drawing,'crate',at(x));
 assert.match(problem()!,/0 keys/,'a plain crate has none');
 holdKey(keep,0,true);assert.equal(problem(),null);
 assert.deepEqual(addObject(drawing,'gate',at(3)),{kind:'gate',index:1});
 assert.match(problem()!,/2 locked doors, but 1 key\./);
 holdKey(keep,1,true);assert.equal(problem(),null);
 const saved=toCourse(fromCourse(toCourse(drawing))!);
 assert.equal(saved.gates!.length,2);assert.equal(saved.crates!.filter(crate=>crate.key).length,2);
 moveObject(keep,{kind:'gate',index:1},at(4));assert.equal(keep.gates![1].x,4);assert.equal(keep.gates![1].height,2);
 removeObject(keep,{kind:'crate',index:0});assert.match(problem()!,/1 key\./);
 removeObject(keep,{kind:'gate',index:0});assert.equal(problem(),null);assert.equal(keep.gates![0].x,4);
});

test('a draft from before there could be several doors keeps the one it has',()=>{
 const door={x:0,y:0,height:3},draft=starterDrawing();
 draft.keep={name:'Old',start:{x:0,y:0},puzzles:[],enemies:[],gate:door} as never;
 const next=upgradeDraft(draft);
 assert.deepEqual(next.keep!.gates,[door]);assert.ok(!('gate' in next.keep!));
});

test('a bomb target opens a checkpoint, moves, and survives a save and reload',()=>{
 const drawing=fromCourse(twoDecks)!;drawing.keep??={enemies:[],goals:[]} as never;
 const course=toCourse(drawing),deck=course.platforms.findIndex(p=>p[1]===0&&p[6]===-8);
 const at=settle(course,deck,3,-8);
 assert.equal(typeof addObject(drawing,'target',at),'string','no checkpoint yet');
 drawing.checkpoints=[[0,-1,0],[2,-1,0]];
 assert.deepEqual(addObject(drawing,'target',at),{kind:'target',index:0});
 assignTarget(drawing,0,1);
 const saved=toCourse(drawing);
 assert.equal(courseProblem(saved),null);
 assert.equal(saved.puzzles[0].ink,undefined);
 const ink=saved.puzzles[1].ink!;
 assert.equal(saved.platforms[ink.block][6],-8,'on the far deck, not the near one');
 assert.equal(saved.platforms[ink.block][0]+ink.at,3);
 const again=toCourse(fromCourse(saved)!);
 assert.deepEqual(again.puzzles.map(p=>p.ink&&again.platforms[p.ink.block][6]),[undefined,-8]);
 const room=new Room(saved);room.rotate(player(0,0),1);
 assert.ok(Number.isFinite(room.puzzles[1].mark!.at));
 removeObject(drawing.keep!,{kind:'target',index:1});
 assert.equal(toCourse(drawing).puzzles[1].ink,undefined);
});

test('a stretched door is as wide, deep and tall as it says from every side, and an old one keeps its size',()=>{
 for(const [gate,size] of [[{x:5,y:0,z:-8,height:3,width:2,depth:4},[2,4]],[{x:5,y:0,z:-8,height:3},[.8,2.8]]] as const){
  const room={view:0},props=new Props({...twoDecks,crates:[{x:1,y:0,z:-8,key:true}],gates:[gate]},room as never);
  const [door]=props.doors.keys();
  for(const view of [0,1,2,3]){
   room.view=view;
   assert.deepEqual([door.w,props.span(door),door.h],[size[view%2],size[1-view%2],3]);
  }
 }
});

test('copied shapes go in the closest free space, keep their settings, and never join or cover anything',()=>{
 const drawing=starterDrawing();
 drawing.cells={};for(let x=0;x<4;x++)drawing.cells[`${x+.5},0,0.5`]='stone';
 const [box]=toCourse(drawing).platforms,before=Object.keys(drawing.cells).length;
 const [first]=copySurfaces(drawing,[box],'Copy')!,[second]=copySurfaces(drawing,[first],'Copy')!;
 assert.equal(Object.keys(drawing.cells).length,before*3);
 const {platforms}=toCourse(drawing);
 assert.equal(platforms.length,3);
 for(const p of platforms)assert.deepEqual([p[2],p[3],p[7]],[box[2],box[3],box[7]]);
 assert.equal(new Set([box,first,second].map(p=>p.slice(0,8).join())).size,3);
 // Off the grid it stays exact.
 const thin:Platform=[20.25,3.3,2,.7,'glass',null,0,1.5];
 drawing.keep!.fixed=[thin];
 const [exact]=copySurfaces(drawing,[thin],'Copy')!;
 assert.deepEqual(exact.slice(0,5),[22.25,3.3,2,.7,'glass']);assert.equal(exact[7],1.5);
});

test('a door fits a gap in a wall of blocks, with blocks beside it and above it',()=>{
 const drawing=starterDrawing();
 drawing.cells={};
 for(let x=-6;x<=6;x++)for(let z=-2;z<=2;z++)drawing.cells[`${x+.5},-1,${z+.5}`]='stone';
 for(const spot of ['-0.5,0,0.5','-0.5,1,0.5','1.5,0,0.5','1.5,1,0.5','-0.5,2,0.5','0.5,2,0.5','1.5,2,0.5'])drawing.cells[spot]='stone';
 drawing.spawn=[-4.5,-1,.5];drawing.checkpoints=[];
 drawing.keep={name:'Gap',start:{x:-4.5,y:0,z:.5},puzzles:[],enemies:[]};
 addObject(drawing,'gate',{x:.5,y:0,z:.5});addObject(drawing,'crate',{x:-2.5,y:0,z:.5});holdKey(drawing.keep!,0,true);
 assert.equal(courseProblem(toCourse(drawing)),null);assert.equal(toCourse(drawing).gates!.length,1);
});

test('an arrow stretches a door by whole meters from the other side, and never lifts it off its floor',()=>{
 const gate={x:0,y:0,z:-8,height:2,width:1,depth:1},pull=(axis:0|1|2,face:-1|1,steps:number,from=gate)=>stretchDoor(twoDecks,from,-8,axis,face,steps);
 assert.deepEqual(pull(0,1,2),{...gate,x:1,width:3});assert.deepEqual(pull(0,-1,2),{...gate,x:-1,width:3});
 assert.deepEqual(pull(2,1,1),{...gate,z:-7.5,depth:2});assert.deepEqual(pull(1,1,3),{...gate,height:5});
 assert.equal(pull(1,-1,1),undefined,'its foot stays on the floor');
 assert.equal(pull(0,1,-1),undefined,'it is already as thin as it goes');assert.equal(pull(1,1,-1),undefined,'and lower is too low to matter');
 assert.deepEqual(pull(0,1,-5,{...gate,x:1,width:3}),gate,'it stops at 1 m');
 // An old door keeps the part of its size that is not whole.
 const old=stretchDoor(twoDecks,{x:0,y:0,height:3},-8,0,1,1)!;assert.deepEqual([old.width,old.depth,old.x],[1.8,2.8,.5]);
});

test('a door that is moved has its sides on the grid, whatever its size, and stays on its platform',()=>{
 const deck=twoDecks.platforms.findIndex(p=>p[1]===0&&p[6]===-8),[left,,across]=twoDecks.platforms[deck];
 for(const width of [1,2,3,4])for(const depth of [1,2])for(const x of [.5,1.5,left+.5,left+across-.5]){
  const at=settleDoor(twoDecks,deck,{x:0,y:0,height:2,width,depth},x,-8.5),where=`${width} x ${depth} at ${x}: ${at.x}, ${at.z}`;
  assert.ok(Number.isInteger(at.x-width/2)&&Number.isInteger(at.z!-depth/2),where);
  assert.ok(at.x-width/2>=left&&at.x+width/2<=left+across,where);assert.ok(Math.abs(at.x-x)<=width/2+.5,where);
 }
 assert.equal(settleDoor(twoDecks,deck,{x:0,y:0,height:3},2.5,-8.5).x,2.5,'an old door keeps to the middle of a square');
});
