import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {courses,type Course} from '../src/maps.ts';
import {courseProblem,validCourse} from '../src/level-data.ts';
import {fromCourse,keptProps,toCourse} from '../src/corner-blocks.ts';
import {addObject,assignTarget,doorHeight,moveObject,placedObjects,removeObject,settle} from '../src/placed-objects.ts';
import {CourseProps} from '../src/course-props.ts';
import {SquareCourse} from '../src/square-course.ts';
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
 moveObject(drawing.keep!,crate,settle(course,'crate',deck,crate.x+1,0));
 const saved=toCourse(drawing);
 assert.equal(courseProblem(saved),null);
 assert.equal(saved.crates![crate.index].x,crate.x+1);
 assert.equal(saved.crates![crate.index].key,course.crates![crate.index].key);
});

test('an object stays inside the ends of its platform and on the deck it was put on',()=>{
 assert.deepEqual(settle(twoDecks,'crate',1,99,0),{x:9.425,y:0});
 assert.deepEqual(settle(twoDecks,'crate',2,1,-8),{x:1,y:0,z:-8});
 const course:Course={...twoDecks,crates:[{x:1,y:0,z:-8,key:true}],eggs:[{x:-3,y:0,z:-8}],gate:{x:5,y:0,z:-8,height:3}};
 assert.equal(validCourse(course),true);
 assert.equal(validCourse({...course,eggs:[{x:-3,y:0,z:-30}]}),false);
 // Seen from the side, each stands where the far deck is, at its own depth.
 const props=new CourseProps(course,[],new Group());
 props.reattach(new Group(),1);
 for(const at of [1,5]){
  const [body,...others]=props.bodies(at);
  assert.equal(others.length,0);assert.ok(Math.abs(Math.abs(body.x+body.w/2)-8)<1e-9);
 }
 assert.deepEqual(props.bodies(-8),[]);
});

test('a door brings its key, reaches the ceiling, and keeps a key when crates go',()=>{
 const drawing=fromCourse(twoDecks)!;drawing.keep??={enemies:[],goals:[]} as never;
 const course=toCourse(drawing),deck=course.platforms.findIndex(p=>p[1]===0&&p[6]===-8);
 const under=settle(course,'gate',deck,0,-8);
 assert.equal(typeof addObject(drawing,course,'gate',under),'string','no crate to hold the key');
 addObject(drawing,course,'crate',settle(course,'crate',deck,-5,-8));
 addObject(drawing,course,'crate',settle(course,'crate',deck,-7,-8));
 assert.deepEqual(addObject(drawing,course,'gate',under),{kind:'gate',index:0});
 assert.equal(drawing.keep!.gate!.height,5);
 assert.equal(doorHeight(course,{x:8,y:0}),3,'open sky');
 assert.equal(drawing.keep!.crates![0].key,true);
 assert.equal(courseProblem(toCourse(drawing)),null);
 removeObject(drawing.keep!,{kind:'crate',index:0});
 assert.equal(drawing.keep!.crates![0].key,true);
 assert.ok(keptProps(drawing).gate);
 assert.equal(typeof addObject(drawing,course,'gate',under),'string','one door only');
});

test('a bomb target opens a checkpoint, moves, and survives a save and reload',()=>{
 const drawing=fromCourse(twoDecks)!;drawing.keep??={enemies:[],goals:[]} as never;
 const course=toCourse(drawing),deck=course.platforms.findIndex(p=>p[1]===0&&p[6]===-8);
 const at=settle(course,'target',deck,3,-8);
 assert.equal(typeof addObject(drawing,course,'target',at),'string','no checkpoint yet');
 drawing.checkpoints=[[0,-1,0],[2,-1,0]];
 assert.deepEqual(addObject(drawing,course,'target',at),{kind:'target',index:0});
 assignTarget(drawing,0,1);
 const saved=toCourse(drawing);
 assert.equal(courseProblem(saved),null);
 assert.equal(saved.puzzles[0].ink,undefined);
 const ink=saved.puzzles[1].ink!;
 assert.equal(saved.platforms[ink.block][6],-8,'on the far deck, not the near one');
 assert.equal(saved.platforms[ink.block][0]+ink.at,3);
 const again=toCourse(fromCourse(saved)!);
 assert.deepEqual(again.puzzles.map(p=>p.ink&&again.platforms[p.ink.block][6]),[undefined,-8]);
 const room=new SquareCourse(saved);room.rotate(player(0,0),1);
 assert.ok(Number.isFinite(room.puzzles[1].mark!.at));
 removeObject(drawing.keep!,{kind:'target',index:1});
 assert.equal(toCourse(drawing).puzzles[1].ink,undefined);
});
