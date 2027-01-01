import test from 'node:test';
import assert from 'node:assert/strict';
import type {InkStamp} from '../src/ink-stamp.ts';
import type {Course,Platform} from '../src/maps.ts';
import {player} from '../src/physics.ts';
import {Room} from '../src/room.ts';
import {courses} from '../src/maps.ts';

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

test('coverage counts starting ink, counts her own ink once and follows ownership',()=>{
 const r=room([-2,0,4,1,'friendly',null,0,4]);
 const b=r.surfaces[1].block;
 assert.deepEqual(r.surfaceInk.coverage(),{total:48,player:32});
 for(let i=0;i<2;i++)r.splat(b,'top',2,0,1,1,1);
 r.splat(b,'top',3,0,1,1,1);
 assert.equal(r.surfaceInk.coverage().player,32);
 r.splat(b,'top',2,0,.5,.5,3);
 r.splat(b,'right',.5,0,.5,1,1);
 const score={total:48,player:31};
 assert.deepEqual(r.surfaceInk.coverage(),score);
 for(let i=0;i<4;i++){
  r.rotate(player(0,0),1);
  assert.deepEqual(r.surfaceInk.coverage(),score);
 }
});

/** One stripe along the middle of every floor and up every wall that shows from the side in front. */
const stripes=(r:Room,faces:readonly ('top'|'left'|'right')[])=>{
 for(const {block:b,z} of r.surfaces)for(const face of faces)for(let at=.3;at<(face==='top'?b.w:b.h);at+=.5)r.splat(b,face,at,z,.6,.8,1);
};
test('Projected counts floors and walls she can swim in, at any depth',()=>{
 const r=room([-3,0,6,2,null,null,0,6]);
 assert.equal(r.projectedInk(),0);
 stripes(r,['top']);
 // From the front and back, 6 m of floor out of 10 m of edge. From the sides, the stripe is 1.6 m wide.
 const floor=r.projectedInk()!;
 assert.ok(floor>.35&&floor<.42,String(floor));
 for(let turn=0;turn<4;turn++){assert.equal(r.projectedInk(),floor);r.rotate(player(0,0),1);}
 stripes(r,['left','right']);
 r.rotate(player(0,0),1);
 stripes(r,['top','left','right']);
 assert.equal(r.projectedInk(),1);
 // The real area keeps its own count.
 const {total,player:hers}=r.surfaceInk.coverage();
 assert.ok(hers/total<.5);
});

test('enemy ink over hers lowers Projected, and a stripe of hers through it brings it back',()=>{
 const r=room([-3,0,6,1,'friendly',null,0,6]),{block:b}=r.surfaces[1];
 assert.equal(r.projectedInk(),1);
 r.splat(b,'top',3,0,1,3,2);
 const less=r.projectedInk()!;
 assert.ok(less<1);
 r.splat(b,'top',3,0,1,3,1);
 assert.equal(r.projectedInk(),1);
});

test('a stripe along everything from two sides scores nearly 100% in every level',()=>{
 for(const course of courses){
  const r=new Room(course);
  for(let turn=0;turn<2;turn++){stripes(r,['top','left','right']);r.rotate(player(0,0),1);}
  const score=r.projectedInk()!;
  assert.ok(score>.9&&score<=1+1e-9,`${course.name}: ${score}`);
 }
});
