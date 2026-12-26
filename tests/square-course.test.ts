import test from 'node:test';
import assert from 'node:assert/strict';
import {courses} from '../src/maps.ts';
import {player,step,type Input} from '../src/physics.ts';
import {quarterTurn,SquareCourse} from '../src/square-course.ts';
import {validCourse,courseProblem} from '../src/level-data.ts';

const course=courses.find(course=>course.square)!;

test('the square deck has four paintable towers and all views keep the same world position',()=>{
 assert.equal(validCourse(course),true);
 assert.equal(courseProblem(course),null);
 const arena=new SquareCourse(course);
 const deck=arena.surfaces[0];
 assert.equal(deck.depth,deck.block.w);
 assert.equal(new Set(arena.surfaces.slice(1).map(({block,z})=>[block.x,z].join(','))).size,4);
 const state=player(4,3);
 arena.z=arena.start.z;
 const world={x:state.x,z:arena.z};
 for(let i=0;i<4;i++){
  arena.rotate(state,1);
  assert.equal(state.y,3);
  assert.deepEqual(quarterTurn(state.x,arena.z,-arena.view),world);
 }
});

test('all four corner walls accept a squid climb from their active slice',()=>{
 const arena=new SquareCourse(course);
 for(const surface of arena.surfaces.slice(1)){
  const {block,z}=surface;
  arena.z=z;
  const fromLeft=block.x>0;
  const face=fromLeft?'left':'right';
  block.ink[face].fill(1);
  const p=player(fromLeft?block.x-1:block.x+block.w+1);
  const blocks=arena.blocks();
  const input:Input={move:fromLeft?1:-1,up:true,down:false,fluid:true,jump:false,jumpPressed:false,jumpReleased:false};
  for(let i=0;i<420&&p.ground!==block;i++)step(p,input,blocks,1/120);
  assert.equal(p.ground,block);
 }
});

test('paint and deck contact survive repeated quarter turns',()=>{
 const arena=new SquareCourse(course);
 const original=arena.surfaces[1];
 const p=player(original.block.x+original.block.w/2,original.block.h);
 p.ground=original.block;
 arena.z=original.z;
 original.block.ink.right[12]=2;
 for(let i=0;i<2;i++)arena.rotate(p,1);
 assert.equal(p.ground,arena.surfaces[1].block);
 assert.equal(p.ground?.ink.left[12],2);
 p.ground!.ink.left[12]=1;
 for(let i=0;i<2;i++)arena.rotate(p,1);
 assert.equal(p.ground,original.block);
 assert.equal(original.block.ink.right[12],1);
});
