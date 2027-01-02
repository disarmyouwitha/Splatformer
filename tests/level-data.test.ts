import {test} from 'node:test';
import assert from 'node:assert/strict';
import {courses,courseBlocks,gatesOf} from '../src/maps.ts';
import {hitBlock,paint} from '../src/physics.ts';
import {cloneCourse,courseProblem,patrolEndpoints,validCourse} from '../src/level-data.ts';

const spiral=courses[0];

test('every built-in level can be opened and saved in the editor',()=>{
 for(const course of courses){
  assert.ok(validCourse(JSON.parse(JSON.stringify(cloneCourse(course)))));
  assert.equal(courseProblem(course),null);
 }
});

test('sealed metal survives JSON, stops shots and rejects ink on all four faces',()=>{
 const edited=cloneCourse(spiral);
 edited.platforms.push([51,7,1.6,7,'sealed']);
 const saved=JSON.parse(JSON.stringify(edited));
 assert.ok(validCourse(saved));
 const walls=courseBlocks(saved),wall=walls.at(-1)!;
 assert.equal(hitBlock(walls,49,3,54,3)?.b,wall);
 assert.equal(wall.paintable,false);
 for(const face of ['left','top','right','bottom'] as const){
  for(const owner of [1,2])paint(wall,face,1,9,owner,walls);
  assert.ok(wall.ink[face].every(value=>value===0));
 }
 assert.ok(courseBlocks(spiral)[2].paintable);
});

test('the editor rejects obstructed props, and more doors than keys',()=>{
 const c=cloneCourse(spiral);
 c.crates=[{x:-9,y:0,key:true},{x:-7.4,y:0,key:true}];
 assert.equal(validCourse(c),true,'a level can have spare keys');
 delete c.crates[0].key;
 const gate={x:-8.5,y:0,height:3};c.gates=[gate];
 assert.match(courseProblem(c)!,/overlap/);
 gate.x=-14;
 assert.match(courseProblem(c)!,/spawn/);
 gate.x=-5;
 assert.equal(courseProblem(c),null);
 c.gates.push({x:-2,y:0,height:2});
 assert.match(courseProblem(c)!,/2 locked doors, but 1 key\./);assert.equal(validCourse(c),false);
 c.crates[0].key=true;assert.equal(courseProblem(c),null);
 // A level from before there could be several.
 c.gates=undefined;c.gate=gate;assert.equal(courseProblem(c),null);assert.deepEqual(gatesOf(c),[gate]);
});

test('uneven patrol ends survive JSON and stop at the ledge',()=>{
 const course=cloneCourse(spiral),index=course.enemies.findIndex(e=>e.kind==='chum');
 const spawn=course.enemies[index].x;
 course.enemies[index].patrol={left:2,right:50};
 const saved=JSON.parse(JSON.stringify(course));
 assert.ok(validCourse(saved));
 assert.deepEqual(patrolEndpoints(saved,index),{left:spawn-2,right:18});
});
