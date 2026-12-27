import test from 'node:test';
import assert from 'node:assert/strict';
import {courses,type Course,type DrainSpawn} from '../src/maps.ts';
import {changePlatform,courseProblem,removePlatform,validCourse} from '../src/level-data.ts';
import {SquareCourse} from '../src/square-course.ts';
import {drainSpot,drainsInSight} from '../src/square-actors.ts';
import {SewerDrain,drainGap,drainWarning} from '../src/sewer-drain.ts';
import {fromCourse,keptDrains,starterDrawing,toCourse} from '../src/corner-blocks.ts';

const drain:DrainSpawn={x:9,y:4,z:4,kind:'smallfry',count:2};
const course:Course={name:'t',square:true,ghostFloor:true,start:{x:-8,y:0},puzzles:[],enemies:[],drains:[drain],
 platforms:[[-12,0,24,1.4],[-9,0,6,1,null,null,0,6],[5,4,8,1,null,null,3,6]]};

test('a drain stays over its platform in all four views',()=>{
 const room=new SquareCourse(course),hung=new SewerDrain(course,drain);
 const player={x:0,y:0,vx:0,ground:null,wall:null} as never;
 for(let turn=0;turn<4;turn++){
  hung.turnTo(room.view);
  const {block,z,depth}=room.surfaces[hung.deck];
  assert.ok(hung.x>=block.x&&hung.x<=block.x+block.w,`view ${room.view}: x ${hung.x}`);
  assert.ok(Math.abs(hung.z-z)<=depth/2,`view ${room.view}: z ${hung.z}`);
  room.rotate(player,1);
 }
});

test('a drain warns first, drops its count and then stays shut',()=>{
 const hung=new SewerDrain(course,drain),drops:number[]=[];
 assert.equal(hung.advance(5),undefined,'nothing falls until a turn opens it');
 hung.start();
 for(let t=0;t<4;t+=1/60)if(hung.advance(1/60)!==undefined)drops.push(t);
 assert.equal(drops.length,2);
 assert.ok(Math.abs(drops[0]-drainWarning)<.05&&Math.abs(drops[1]-drops[0]-drainGap)<.05,String(drops));
 hung.calm();hung.start();
 assert.equal(hung.advance(5),undefined,'a respawn does not refill it');
});

test('a respawn during the warning calls the drain off, ready for the next turn',()=>{
 const hung=new SewerDrain(course,drain);
 hung.start();hung.advance(.3);hung.calm();
 assert.ok(hung.waiting&&!hung.opening);
});

test('only drains on screen open, nearest first',()=>{
 const at=(x:number,y:number,z:number)=>({x,z,spawn:{y}});
 const near=at(3,0,0),deep=at(1,0,20),above=at(0,14,0),far=at(30,0,0);
 assert.deepEqual(drainsInSight([deep,above,far,near],{x:0,y:2,width:16,height:10},{x:0,y:0,z:0}),[near,deep]);
});

test('a low ceiling lowers the drain',()=>{
 assert.equal(drainSpot(course,drain).mouth,9);
 const roofed:Course={...course,platforms:[...course.platforms,[5,8.5,8,1,null,null,3,6]]};
 assert.ok(drainSpot(roofed,drain).mouth<=7.5);
});

test('levels check their drains, and platforms carry them along',()=>{
 assert.ok(validCourse(course));
 for(const bad of [{...drain,x:0},{...drain,z:9},{...drain,count:0},{...drain,kind:'boss'}])assert.ok(!validCourse({...course,drains:[bad]}),JSON.stringify(bad));
 assert.equal(removePlatform(course,2),null);
 const moved=changePlatform(course,2,[7,6,8,1]);
 assert.ok(validCourse(moved));
 assert.deepEqual(moved.drains,[{...drain,x:11,y:6}]);
});

test('drains survive the block editor and leave with their block',()=>{
 const drawing=starterDrawing();
 drawing.drains=[{at:[6,10,-6],kind:'chum',count:1},{at:[-6,3,6],kind:'chum',count:1}];
 const built=toCourse(drawing);
 assert.equal(courseProblem(built),null);
 assert.deepEqual(built.drains,[{x:12,y:11,z:-12,kind:'chum',count:1}],'a buried spot is dropped');
 assert.deepEqual(toCourse(fromCourse(built)!).drains,built.drains);
 delete drawing.cells['6,10,-6'];
 assert.equal(keptDrains(drawing).length,0);
});

test('drains sit on the exact platforms of a copied level',()=>{
 const lockbox=courses.find(c=>c.name.includes('Lockbox Depot (Four'))!,drawing=fromCourse(lockbox)!;
 const [left,top,width]=drawing.keep!.fixed!.at(-1)!;
 drawing.drains=[{at:[Math.round((left+width/2)/2),top-1,0],kind:'smallfry',count:3}];
 const built=toCourse(drawing);
 assert.equal(courseProblem(built),null);
 assert.equal(built.drains?.length,1);
 assert.deepEqual(toCourse(fromCourse(built)!),built);
});

test('no level holds a drain until one is placed',()=>{
 assert.ok(courses.every(c=>!c.drains));
});
