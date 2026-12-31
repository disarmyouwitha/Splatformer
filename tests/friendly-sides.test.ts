import test from 'node:test';
import assert from 'node:assert/strict';
import type {Course,Platform} from '../src/maps.ts';
import {player} from '../src/physics.ts';
import {Room} from '../src/room.ts';

const room=(...platforms:Platform[])=>new Room({name:'t',square:true,ghostFloor:true,start:{x:0,y:0},puzzles:[],enemies:[],
 platforms:[[-20,-9,40,1.4,null,null,0,40],...platforms]} as Course);
const share=(r:Room,face:'top'|'left'|'right',n=1)=>{const cells=r.surfaces[n].block.ink[face];return cells.filter(o=>o===1).length/cells.length;};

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

test('a projected tower cannot remove starting hostile ink from the floor when turning',()=>{
 const r=room([-9,0,18,1,'hostile',null,0,6],[9,6,4,8,null,null,0,6]);
 for(let turn=0;turn<4;turn++){
  const floor=r.surfaces[1].block;
  assert.ok(floor.ink.top.every(owner=>owner===2));
  assert.equal(r.inkInLane(floor,'top',floor.w/2,0),2);
  r.rotate(player(0,0),1);
 }
});

test('coverage counts player ink once, excludes starting ink and follows ownership',()=>{
 const r=room([-2,0,4,1,'friendly',null,0,4]);
 const b=r.surfaces[1].block;
 assert.deepEqual(r.surfaceInk.coverage(),{total:48,player:0,top:16,paintedTop:0,projected:32,paintedProjected:0});
 for(let i=0;i<2;i++)r.splat(b,'top',2,0,1,1,1);
 r.splat(b,'top',3,0,1,1,1);
 assert.equal(r.surfaceInk.coverage().player,6);
 r.splat(b,'top',2,0,.5,.5,3);
 r.splat(b,'right',.5,0,.5,1,1);
 const score={total:48,player:7,top:16,paintedTop:5,projected:32,paintedProjected:7};
 assert.deepEqual(r.surfaceInk.coverage(),score);
 for(let i=0;i<4;i++){
  r.rotate(player(0,0),1);
  assert.deepEqual(r.surfaceInk.coverage(),score);
 }
});

test('a higher deck hides the lower roof in the overhead score but both count as surfaces',()=>{
 const r=room([-2,0,4,1,null,null,0,4],[-1,3,2,1,null,null,0,2]);
 r.splat(r.surfaces[1].block,'top',2,0,2,2,1);
 assert.deepEqual(r.surfaceInk.coverage(),{total:64,player:16,top:16,paintedTop:12,projected:40,paintedProjected:12});
});

test('projected coverage hides painted walls behind a nearer face but counts their physical area',()=>{
 const r=room([-2,2,4,2,null,null,0,4],[-2,2,4,2,null,null,5,4]);
 const wall=r.surfaces[1].block;
 r.rotate(player(0,0),1);
 const back=r.surfaces[1].block;
 r.splat(back,'left',1,0,1,2,1);
 assert.equal(r.surfaceInk.coverage().player,8);
 assert.equal(r.surfaceInk.coverage().paintedProjected,0);
 r.rotate(player(0,0),-1);
 r.splat(wall,'left',1,0,1,2,1);
 assert.equal(r.surfaceInk.coverage().paintedProjected,8);
});
