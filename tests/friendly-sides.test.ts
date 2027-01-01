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
 assert.deepEqual(r.surfaceInk.coverage(),{total:48,player:32,top:16,paintedTop:16});
 for(let i=0;i<2;i++)r.splat(b,'top',2,0,1,1,1);
 r.splat(b,'top',3,0,1,1,1);
 assert.equal(r.surfaceInk.coverage().player,32);
 r.splat(b,'top',2,0,.5,.5,3);
 r.splat(b,'right',.5,0,.5,1,1);
 const score={total:48,player:31,top:16,paintedTop:15};
 assert.deepEqual(r.surfaceInk.coverage(),score);
 for(let i=0;i<4;i++){
  r.rotate(player(0,0),1);
  assert.deepEqual(r.surfaceInk.coverage(),score);
 }
});

test('a higher deck hides the lower roof in the overhead score but both count as surfaces',()=>{
 const r=room([-2,0,4,1,null,null,0,4],[-1,3,2,1,null,null,0,2]);
 r.splat(r.surfaces[1].block,'top',2,0,2,2,1);
 assert.deepEqual(r.surfaceInk.coverage(),{total:64,player:16,top:16,paintedTop:12});
});

test('painting every top scores 100% in every level, and painting walls changes nothing',()=>{
 for(const course of courses){
  const r=new Room(course);
  const paint=(side:'top'|'south')=>{
   for(const {id,size} of r.solids)r.surfaceInk.paint({solid:id,side,u:0,v:0,
    ru:(side==='top'?size.x:size.y)/2,rv:(side==='top'?size.z:size.x)/2,turn:0,owner:1} as InkStamp);
  };
  const before=r.surfaceInk.coverage().paintedTop;
  paint('south');
  assert.equal(r.surfaceInk.coverage().paintedTop,before,course.name);
  paint('top');
  const {top,paintedTop}=r.surfaceInk.coverage();
  assert.ok(top>0&&Math.abs(paintedTop/top-1)<1e-9,`${course.name}: ${paintedTop} of ${top}`);
 }
});
