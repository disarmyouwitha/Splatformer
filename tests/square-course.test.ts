import test from 'node:test';
import assert from 'node:assert/strict';
import {courses,nextCampaignCourse} from '../src/maps.ts';
import {player,step,type Input} from '../src/physics.ts';
import {quarterTurn,SquareCourse,squarePlatform} from '../src/square-course.ts';
import {validCourse,courseProblem,changePlatform,cloneCourse} from '../src/level-data.ts';

const course=courses.find(course=>course.square)!;

test('the square deck has four paintable towers and all views keep the same world position',()=>{
 assert.equal(validCourse(course),true);
 assert.equal(courseProblem(course),null);
 const arena=new SquareCourse(course);
 const deck=arena.surfaces[0];
 assert.equal(deck.depth,deck.block.w);
 assert.equal(new Set(arena.surfaces.slice(1,5).map(({block,z})=>[block.x,z].join(','))).size,4);
 const state=player(4,3);
 arena.z=arena.start.z;
 const world={x:state.x,z:arena.z};
 for(let i=0;i<4;i++){
  arena.rotate(state,1);
  assert.equal(state.y,3);
  assert.deepEqual(quarterTurn(state.x,arena.z,-arena.view),world);
 }
});

test('all four corner walls accept a squid climb in both collision modes',()=>{
 for(const projected of [false,true]){
  const arena=new SquareCourse(course);
  for(const surface of arena.surfaces.slice(1,5)){
   const {block,z}=surface;
   arena.z=z;
   const fromLeft=block.x>0;
   const face=fromLeft?'left':'right';
   block.ink[face].fill(1);
   const p=player(fromLeft?block.x-1:block.x+block.w+1);
   const input:Input={move:fromLeft?1:-1,up:true,down:false,fluid:true,jump:false,jumpPressed:false,jumpReleased:false};
   for(let i=0;i<420&&p.ground!==block;i++)step(p,input,arena.blocks(projected,p),1/120);
   assert.equal(p.ground,block);
  }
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

test('two screen-aligned ledges at separate depths can be crossed only in projected mode',()=>{
 const input:Input={move:1,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
 for(const projected of [false,true]){
  const arena=new SquareCourse(course);
  const original=arena.surfaces[5];
  const p=player(original.block.x+original.block.w/2,original.block.y+original.block.h);
  p.ground=original.block;
  arena.z=original.z;
  arena.rotate(p,1);
  const target=arena.surfaces[6];
  assert.equal(arena.blocks(projected,p).includes(target.block),projected);
  for(let frame=0;frame<110&&p.ground!==target.block;frame++){
   step(p,input,arena.blocks(projected,p),1/120);
   if(projected)arena.followSupport(p);
  }
  assert.equal(p.ground===target.block,projected);
  assert.equal(arena.z===target.z,projected);
 }
});

test('projected silhouettes do not count as physical neighbors for painting',()=>{
 const arena=new SquareCourse(course);
 const near=arena.surfaces[1],far=arena.surfaces[4];
 assert.equal(near.block.x,far.block.x);
 assert.equal(arena.physicalNeighbors(near.block).includes(far.block),false);
});

test('depth edits survive the existing platform tools and JSON round trip',()=>{
 const edited=cloneCourse(course);
 edited.platforms[5][6]=10;
 edited.platforms[5][7]=2.4;
 const moved=changePlatform(edited,5,[2,1.4,3.6,.8,null]);
 const imported=JSON.parse(JSON.stringify(moved));
 assert.ok(validCourse(imported));
 const shape=squarePlatform(cloneCourse(imported),5);
 assert.equal(shape.z,10);
 assert.equal(shape.depth,2.4);
 assert.equal(shape.height,.8);
});

test('ink splats stay at their world impact and only coat intersecting slices',()=>{
 const arena=new SquareCourse(course);
 const near=arena.surfaces[1],far=arena.surfaces[4];
 arena.z=near.z+.8;
 const p=player(-6,5);
 arena.syncInk();
 arena.splat(near.block,'right',5,arena.z,.66,.48,1);
 const original=structuredClone(arena.splats[0]);
 assert.equal(near.block.ink.right[12],1);
 assert.equal(far.block.ink.right[12],0);
 assert.ok(arena.shotBlocks(arena.z).includes(near.block));
 assert.ok(!arena.shotBlocks(arena.z).includes(far.block));
 arena.z=near.z-.8;
 arena.syncInk();
 assert.equal(near.block.ink.right[12],0);
 arena.z=original.z;
 arena.syncInk();
 const opposite=quarterTurn(original.x,original.z,2);
 arena.rotate(p,1);arena.syncInk();
 arena.rotate(p,1);arena.syncInk();
 assert.deepEqual(arena.splats[0],original);
 assert.deepEqual(quarterTurn(original.x,original.z,arena.view),opposite);
 assert.equal(arena.surfaces[1].block.ink.left[12],1);
});

test('walk-through glass remains visible in the layout and is excluded from shots and both collision modes',()=>{
 const draft=cloneCourse(course);
 const i=draft.platforms.push([-.6,2,1.2,2,'glass',null,9.6,3.4])-1;
 assert.ok(validCourse(draft));
 const arena=new SquareCourse(draft);
 const p=player(-1,0);
 for(const direction of [1,1,1,1] as const){
  arena.z=arena.surfaces[i].z;
  const glass=arena.surfaces[i];
  assert.equal(glass.glass,true);
  assert.equal(glass.block.paintable,false);
  assert.ok(!arena.shotBlocks(arena.z).includes(glass.block));
  assert.ok(!arena.blocks(true,p).includes(glass.block));
  assert.ok(!arena.blocks(false,p).includes(glass.block));
  arena.rotate(p,direction);
 }
});

test('the selectable lab stays out of the campaign launch sequence',()=>{
 const lab=courses.indexOf(course);
 assert.ok(lab>0);
 assert.equal(nextCampaignCourse(courses,lab-2),lab-1);
 assert.equal(nextCampaignCourse(courses,lab-1),-1);
 assert.equal(nextCampaignCourse(courses,lab),-1);
});
