import {test} from 'node:test';
import assert from 'node:assert/strict';
import {courses,courseBlocks} from '../src/maps.ts';
import {hitBlock,paint} from '../src/physics.ts';
import {paintBlast} from '../src/bomb.ts';
import {cloneCourse,changePlatform,moveMarker,removePlatform,validCourse} from '../src/level-data.ts';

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
 assert.ok(removePlatform(moved,0));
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
