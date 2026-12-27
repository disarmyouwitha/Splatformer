import test from 'node:test';
import assert from 'node:assert/strict';
import type {Course,Platform} from '../src/maps.ts';
import {player} from '../src/physics.ts';
import {SquareCourse} from '../src/square-course.ts';

const room=(...platforms:Platform[])=>new SquareCourse({name:'t',square:true,ghostFloor:true,start:{x:0,y:0},puzzles:[],enemies:[],
 platforms:[[-20,-9,40,1.4,null,null,0,40],...platforms]} as Course);
const share=(r:SquareCourse,face:'top'|'left'|'right',n=1)=>{const cells=r.surfaces[n].block.ink[face];return cells.filter(o=>o===1).length/cells.length;};

test('a friendly block starts inked on top and both sides from all four views',()=>{
 const r=room([-2,4,4,4,'friendly',null,0,4]);
 for(let turn=0;turn<4;turn++){
  for(const face of ['top','left','right'] as const)assert.equal(share(r,face),1,`${face} after ${turn} turns`);
  r.rotate(player(0,4),1);
 }
});

test('a side with a block against it stays bare, and one beside a block at another depth does not',()=>{
 const covered=room([-2,4,4,4,'friendly',null,0,4],[2,4,4,4,null,null,0,4]);
 assert.equal(share(covered,'right'),0);
 assert.equal(share(covered,'left'),1);
 assert.equal(share(room([-2,4,4,4,'friendly',null,0,4],[2,4,4,4,null,null,-10,4]),'right'),1);
 // A half-height neighbour leaves the upper half open.
 const half=share(room([-2,4,4,4,'friendly',null,0,4],[2,2,4,2,null,null,0,4]),'right');
 assert.ok(half>.3&&half<.7,String(half));
});

test('enemy ink and plain blocks keep their sides bare',()=>{
 for(const coat of ['hostile',null] as const){
  const {ink}=room([-2,4,4,4,coat,null,0,4]).surfaces[1].block;
  assert.ok(!ink.left.some(Boolean)&&!ink.right.some(Boolean));
 }
});
