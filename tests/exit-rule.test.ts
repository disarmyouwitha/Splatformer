import test from 'node:test';
import assert from 'node:assert/strict';
import {exitOpen} from '../src/exit-rule.ts';
import {BONUS,courses} from '../src/maps.ts';
import {fourCorners} from './four-corners.ts';

const shut={checkpoint:0,gate:'none',targetHit:false} as const;

test('beating a guardian opens the exit even when a checkpoint was missed',()=>{
 for(const course of [courses[0],courses[2]]){
  const goals=course.puzzles,hp=20;
  assert.notEqual(goals.at(-1)!.guard,undefined);
  for(const checkpoint of [0,1,2]){
   assert.equal(exitOpen(goals,{...shut,checkpoint,guardHp:hp}),false);
   assert.equal(exitOpen(goals,{...shut,checkpoint,guardHp:0}),true,course.name+' from checkpoint '+checkpoint);
  }
 }
});

test('every campaign exit is guarded, and stays shut until its guard, door or target is dealt with',()=>{
 for(const course of courses.slice(0,BONUS)){
  const exit=course.puzzles.at(-1)!,gate=course.gate?'locked' as const:'none' as const;
  assert.equal(exitOpen(course.puzzles,{...shut,checkpoint:2,gate,guardHp:5}),false,course.name);
  assert.equal(exitOpen(course.puzzles,{checkpoint:0,gate:gate==='locked'?'open':'none',guardHp:exit.guard===undefined?undefined:0,targetHit:!!exit.ink}),true,course.name);
 }
});

test('an exit with nothing guarding it asks for the checkpoints before it',()=>{
 const goals=fourCorners.puzzles;
 assert.equal(exitOpen(goals,{...shut,checkpoint:1}),false);
 assert.equal(exitOpen(goals,{...shut,checkpoint:2}),true);
 assert.equal(exitOpen([],shut),false);
});
