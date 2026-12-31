import test from 'node:test';
import assert from 'node:assert/strict';
import {cloneCourse,validCourse} from '../src/level-data.ts';
import {courses,type Course} from '../src/maps.ts';
import {publishCourse,saveCamera} from '../src/world.ts';

/** Stands in for the server, with one level on it. */
function serve(course:Course){
 const world={file:JSON.stringify(course)};
 globalThis.fetch=(async(_url:string,options?:RequestInit)=>{
  if(options?.method==='PUT'){world.file=String(options.body);return new Response(null,{status:204});}
  return new Response(world.file);
 }) as typeof fetch;
 return world;
}
const level=cloneCourse(courses[9]),camera={pivot:'level',zoom:120} as const;

test('a level opens with the camera it was saved with, and nothing else in it changes',async()=>{
 const world=serve(level);
 await saveCamera(9,camera);
 assert.deepEqual(JSON.parse(world.file),{...level,camera});
 assert.ok(validCourse(JSON.parse(world.file)));
});

test('saving a layout keeps a camera saved while the editor was open, and still notices a changed layout',async()=>{
 const world=serve(level),opened=JSON.stringify(level),edited={...level,start:{...level.start,x:level.start.x+1}};
 await saveCamera(9,camera);
 const saved=await publishCourse(9,edited,opened);
 assert.deepEqual(saved.camera,camera);
 assert.deepEqual(JSON.parse(world.file),{...edited,camera});
 await assert.rejects(publishCourse(9,level,opened),/changed on the server/);
});

test('a level refuses a camera that makes no sense',()=>{
 for(const bad of [null,{},{pivot:'moon',zoom:100},{pivot:'level'},{pivot:'level',zoom:5},{pivot:'runner',zoom:5000}])
  assert.equal(validCourse({...level,camera:bad}),false,JSON.stringify(bad));
 for(const course of courses)assert.ok(validCourse({...course,camera}));
});
