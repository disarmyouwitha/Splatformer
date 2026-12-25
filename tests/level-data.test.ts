import {test} from 'node:test';
import assert from 'node:assert/strict';
import {courses,courseBlocks} from '../src/maps.ts';
import {hitBlock,paint} from '../src/physics.ts';
import {paintBlast} from '../src/bomb.ts';
import {cloneCourse,changePlatform,moveMarker,removePlatform,validCourse,movePatrolEnd,patrolEndpoints,addEnemy,removeEnemy} from '../src/level-data.ts';

test('all built-in courses can be opened and saved in the editor',()=>{
 for(const course of courses)assert.ok(validCourse(JSON.parse(JSON.stringify(cloneCourse(course)))));
});
test('resizing a ledge preserves attached enemies, spawn, and ink objective',()=>{
 const original=courses[1];
 const resized=changePlatform(original,5,[75,12,20,2,'hostile']);
 assert.equal(resized.enemies[2].y,12);
 assert.equal(resized.enemies[2].x,91);
 assert.equal(resized.puzzles[2].y,12);
 assert.ok(Math.abs(resized.puzzles[2].ink!.at-20*7/15)<.001);
 assert.ok(validCourse(resized));
 assert.equal(original.platforms[5][0],72);
});
test('unpainted ledges survive serialized round trips, and occupied ledges cannot be removed',()=>{
 const course=changePlatform(courses[0],7,[-6,17,3,1,undefined]);
 assert.ok(validCourse(JSON.parse(JSON.stringify(course))));
 assert.equal(removePlatform(course,0),null);
 const moved=moveMarker(course,{kind:'start',index:0},25,0);
 assert.equal(moved.start.x,25);
 assert.equal(removePlatform(moved,0),null);
 const guard=moved.enemies.findIndex(e=>e.kind==='smallfry');
 assert.ok(removePlatform(moveMarker(moved,{kind:'enemy',index:guard},26,0),0));
});

test('sealed metal survives resizing and JSON, stops shots and rejects ink on all four faces',()=>{
 const edited=cloneCourse(courses[0]);
 edited.platforms.push([50,6,1.2,6,'sealed']);
 const next=changePlatform(edited,edited.platforms.length-1,[51,7,1.6,7,'sealed']);
 const saved=JSON.parse(JSON.stringify(next));
 assert.ok(validCourse(saved));
 const walls=courseBlocks(saved);
 const wall=walls.at(-1)!;
 assert.equal(hitBlock(walls,49,3,54,3)?.b,wall);
 assert.equal(wall.paintable,false);
 for(const face of ['left','top','right','bottom'] as const){
  for(const owner of [1,2])paint(wall,face,1,9,owner,walls);
  assert.ok(wall.ink[face].every(value=>value===0));
 }
 assert.deepEqual(paintBlast([wall],50,3,6),[]);
 assert.ok(courseBlocks(cloneCourse(courses[0]))[2].paintable);
});

import {courseProblem,courseMarkers,chooseKey,removeProp} from '../src/level-data.ts';

test('the editor can move the key and drag a crate and locked door onto different ledges',()=>{
 const lockbox=courses[4];
 const reassigned=chooseKey(lockbox,1);
 assert.deepEqual(reassigned.crates!.map(b=>!!b.key),[false,true,false,false]);
 assert.ok(lockbox.crates![3].key);
 const withCrate=moveMarker(reassigned,{kind:'crate',index:1},20,2);
 assert.deepEqual(withCrate.crates![1],{x:20,y:2,key:true});
 const relocated=moveMarker(withCrate,{kind:'gate',index:0},-4.3,0);
 assert.equal(relocated.gate!.x,-4.3);
 assert.equal(relocated.gate!.height,6.8);
 assert.equal(courseProblem(relocated),null);
 assert.equal(courseMarkers(relocated).filter(e=>e.marker.kind==='crate').length,4);
 const resized=changePlatform(relocated,5,[18,4,7,.5,'friendly']);
 assert.equal(resized.crates![1].y,4);
 assert.equal(resized.crates![1].x,23);
 assert.equal(removePlatform(resized,5),null);
 const noKey=removeProp(relocated,{kind:'crate',index:1});
 assert.match(courseProblem(noKey)!,/key crate/);
 const noGate=removeProp(noKey,{kind:'gate',index:0});
 assert.equal(courseProblem(noGate),null);
});

test('the editor rejects obstructed props and multiple key crates',()=>{
 for(const builtIn of courses)assert.equal(courseProblem(builtIn),null);
 const c=cloneCourse(courses[0]);
 c.crates=[{x:6,y:0,key:true},{x:7.6,y:0,key:true}];
 assert.equal(validCourse(c),false);
 delete c.crates[0].key;
 c.gate={x:6.5,y:0,height:3};
 assert.match(courseProblem(c)!,/overlap/);
 c.gate.x=1;
 assert.match(courseProblem(c)!,/spawn/);
 c.gate.x=10;
 assert.equal(courseProblem(c),null);
});


test('patrol ends edit independently, survive JSON, and stay on the ledge after a resize',()=>{
 const course=courses[0];
 const index=course.enemies.findIndex(e=>e.kind==='chum');
 const spawn=course.enemies[index].x;
 const left=movePatrolEnd(course,index,'left',25);
 const next=movePatrolEnd(left,index,'right',50);
 assert.equal(next.enemies[index].x,spawn);
 assert.deepEqual(patrolEndpoints(next,index),{left:25,right:33});
 const serialized=JSON.parse(JSON.stringify(next));
 assert.ok(validCourse(serialized));
 const resized=changePlatform(serialized,1,[42,3,6,2,'friendly']);
 assert.deepEqual(patrolEndpoints(resized,index),{left:44,right:48});
 assert.deepEqual(patrolEndpoints(course,index),{left:24,right:30});
});


test('adding and deleting enemies preserves the intended guards',()=>{
 const course=courses[0];
 const next=addEnemy(course,'cohock',51,0);
 assert.equal(next.enemies.at(-1)!.kind,'cohock');
 assert.ok(validCourse(next));
 assert.equal(next.puzzles[2].guard,3);
 const shifted=removeEnemy(next,0);
 assert.equal(shifted.puzzles[2].guard,2);
 assert.equal(shifted.enemies[2].kind,'boss');
 const cleared=removeEnemy(shifted,2);
 assert.equal(cleared.puzzles[2].guard,undefined);
 assert.ok(validCourse(cleared));
 assert.equal(course.puzzles[2].guard,3);
});
