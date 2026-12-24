import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {courseBlocks,courses} from '../src/maps.ts';
import {CourseProps} from '../src/course-props.ts';
import {player,step,hitBlock} from '../src/physics.ts';
import {validCourse} from '../src/level-data.ts';

test('Lockbox Depot tunnel stops a runner and admits a swimmer',()=>{
 const course=courses.at(-1)!;
 assert.ok(validCourse(course));
 const blocks=courseBlocks(course);
 const run=(fluid:boolean)=>{
  const p=player(course.start.x,course.start.y);
  for(let i=0;i<240;i++)step(p,{move:1,fluid,up:false,down:false,jump:false,jumpPressed:false,jumpReleased:false},blocks,1/120);
  return p.x;
 };
 assert.ok(run(false)<3);
 assert.ok(run(true)>11);
});

test('crates take damage, expose their key and open the door only on return',()=>{
 const course=courses.at(-1)!;
 const blocks=courseBlocks(course);
 const props=new CourseProps(course,blocks,new Group());
 const crate=course.crates!.find(c=>c.key)!;
 const hit=hitBlock(blocks,crate.x-2,.5,crate.x,.5)!;
 assert.ok(props.isCrate(hit.b));
 assert.equal(props.update(blocks,course.gate!.x+1,0,0),undefined);
 assert.equal(props.gateOpen,false);
 assert.equal(props.damage(blocks,hit.b,2),false);
 assert.equal(props.damage(blocks,hit.b,1),true);
 assert.ok(!blocks.includes(hit.b));
 assert.equal(props.update(blocks,crate.x,0,0),'key');
 assert.ok(props.hasKey);
 assert.equal(props.update(blocks,course.gate!.x+1,0,0),'gate');
 assert.equal(props.gateOpen,true);
 assert.equal(hitBlock(blocks,0,.5,-4,.5),null);
});
