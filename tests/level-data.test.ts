import {test} from 'node:test';
import assert from 'node:assert/strict';
import {courses} from '../src/maps.ts';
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
