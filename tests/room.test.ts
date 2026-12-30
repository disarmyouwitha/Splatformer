import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {BONUS,type Course,courses,nextCampaignCourse} from '../src/maps.ts';
import {testRoom} from './test-room.ts';
import {player,step,hitBlock,sample,friendlyWallContact,type Input} from '../src/physics.ts';
import {Room,roomPlatform} from '../src/room.ts';
import {DEFAULT_PHYSICS} from '../src/physics-tuning.ts';
import {quarterTurn} from '../src/quarter-turn.ts';
import {validCourse,courseProblem,cloneCourse} from '../src/level-data.ts';

const course=testRoom;
// An open-floor room with only its spawn ledge, for tests to build on.
const blankRoom:Course={name:'10 · Four Corners 2',square:true,ghostFloor:true,start:{x:0,y:0},
 platforms:[[-12,0,24,1.4],[-1.5,0,3,.6,'invisible',null,0,3]],puzzles:[],enemies:[]};

test('the square deck has four paintable towers and all views keep the same world position',()=>{
 assert.equal(validCourse(course),true);
 assert.equal(courseProblem(course),null);
 const arena=new Room(course);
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

test('all four corner walls accept a squid climb in their own lane with or without projection',()=>{
 for(const projected of [false,true]){
  const arena=new Room(course,false);
  for(const surface of arena.surfaces.slice(1,5)){
   const {z}=surface;
   arena.z=z;
   const {block}=surface;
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
 const arena=new Room(course);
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
  const arena=new Room(course,false);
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
 const arena=new Room(course);
 const near=arena.surfaces[1],far=arena.surfaces[4];
 assert.equal(near.block.x,far.block.x);
 assert.equal(arena.physicalNeighbors(near.block).includes(far.block),false);
 assert.equal(arena.visibleRim(far.block,far.block.x+.1,2),undefined);
 assert.equal(arena.visibleRim(near.block,near.block.x+.1,2),near.z+near.depth/2);
 assert.equal(arena.visibleRim(far.block,far.block.x+.1,9),far.z+far.depth/2);

});

test('depth edits survive a JSON round trip',()=>{
 const edited=cloneCourse(course);
 edited.platforms[5][6]=10;
 edited.platforms[5][7]=2.4;
 const imported=JSON.parse(JSON.stringify(edited));
 assert.ok(validCourse(imported));
 const shape=roomPlatform(cloneCourse(imported),5);
 assert.equal(shape.z,10);
 assert.equal(shape.depth,2.4);
});

test('glass blocks the player and shots only when it crosses their depth',()=>{
 const draft=cloneCourse(course);
 draft.platforms.splice(5);
 const i=draft.platforms.push([-.6,2,1.2,2,'glass',null,9.6,3.4])-1;
 assert.ok(validCourse(draft));
 for(const projected of [false,true])for(const near of [false,true]){
  const arena=new Room(draft);
  const surface=arena.surfaces[i];
  arena.z=surface.z+(near?0:3);
  const p=player(-1.4,0);
  assert.equal(surface.block.paintable,false);
  assert.equal(arena.shotBlocks(arena.z).includes(surface.block),near);
  const input:Input={move:1,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
  for(let frame=0;frame<75;frame++)step(p,input,arena.blocks(projected,p),1/120);
  if(near)assert.equal(p.wall?.b,surface.block);
  else assert.ok(p.x>.6);
 }
});

test('glass only blocks an ink shot or runner in its own lane',()=>{
 const draft=cloneCourse(blankRoom);
 draft.platforms.push([0,6,2,6,'glass',null,0,4],[3,6,2,6,null,null,5,2]);
 const room=new Room(draft),p=player(-2,1);
 const [,,glass,wall]=room.surfaces.map(s=>s.block);
 room.z=4;
 const blocks=room.blocks(true,p);
 assert.equal(hitBlock(room.inkTargets(blocks,4),-2,2,4,2)?.b,wall);
 assert.equal(hitBlock(room.inkTargets(blocks,0),-2,2,4,2)?.b,glass);
 assert.ok(!room.blocks(true,p).includes(glass));
 assert.equal(hitBlock(room.shotBlocks(0),-2,2,4,2)?.b,glass);
});

test('wall settings from the old editor are ignored instead of stopping the level from loading',()=>{
 const old=JSON.parse(JSON.stringify(course)) as {platforms:unknown[][]};
 old.platforms[1][8]={fixedDepth:true,texture:'violet'};
 assert.ok(validCourse(old));
 assert.deepEqual(cloneCourse(old),cloneCourse(course));
});

test('the campaign runs through eight rooms and ends with the Four Corners bonus',()=>{
 for(let level=0;level<BONUS;level++){
  assert.ok(courses[level].square);
  assert.ok(courses[level].name.startsWith(`0${level+1} · `));
  assert.equal(nextCampaignCourse(courses,level),level+1);
 }
 assert.equal(nextCampaignCourse(courses,BONUS),-1);
 assert.equal(courses[BONUS+1].name,'FEZ');
 assert.equal(courseProblem(courses[BONUS+1]),null);
 assert.equal(nextCampaignCourse(courses,BONUS+1),-1);
 const {square:_,...sideScroller}=cloneCourse(courses[1]);
 assert.equal(validCourse(sideScroller),false,'levels of the old game no longer load');
});

test('front-plane ink supports a depth-changing ledge and centers the runner on its track',()=>{
 const arena=new Room(course);
 const original=arena.surfaces[5];
 const p=player(original.block.x+original.block.w/2,original.block.y+original.block.h);
 p.ground=original.block;
 arena.z=original.z;
 arena.rotate(p,1);
 const depth=arena.z;
 const target=arena.surfaces[6];
 arena.splat(target.block,'top',target.block.w/2,depth,1.4,.45,1);
 const input:Input={move:1,up:false,down:false,fluid:true,jump:false,jumpPressed:false,jumpReleased:false};
 for(let i=0;i<180&&(!p.ground||p.ground!==target.block||sample(p.ground,'top',p.x-p.ground.x)!==1);i++){
  step(p,input,arena.blocks(true,p),1/120);
  arena.followSupport(p);
 }
 assert.equal(p.ground,target.block);
 assert.equal(p.fluid,true);
 assert.equal(arena.z,target.z);
 assert.equal(sample(p.ground,'top',p.x-p.ground.x),1);
});

test('front-plane shots stop at projected movement blockers and each side takes its own paint',()=>{
 const draft=cloneCourse(course);
 const added=draft.platforms.push([-1,5,2,5,null,null,-5,2])-1;
 const arena=new Room(draft);
 const p=player(-3,0);
 arena.z=5;
 const far=arena.surfaces[added].block;
 assert.ok(!arena.shotBlocks(arena.z).includes(far));
 const hit=hitBlock(arena.inkTargets(arena.blocks(true,p)),-3,3,3,3)!;
 assert.equal(hit.b,far);
 assert.equal(hit.face,'left');
 arena.splat(hit.b,hit.face,hit.at,arena.z,.65,.5,1);
 assert.equal(sample(far,'left',3),1);
 assert.equal(sample(far,'right',3),0);
 arena.rotate(p,1);arena.syncInk();
 arena.rotate(p,1);arena.syncInk();
 const opposite=arena.surfaces[added].block;
 assert.equal(sample(opposite,'right',3),1);
 const backHit=hitBlock(arena.inkTargets(arena.blocks(true,p)),-3,3,3,3)!;
 assert.equal(backHit.b,opposite);
 assert.equal(backHit.face,'left');
 arena.splat(backHit.b,backHit.face,backHit.at,arena.z,.65,.5,1);
 assert.equal(sample(opposite,'left',3),1);
 assert.equal(arena.splats.length,2);
});

test('front-plane coverage remains stable while physical marks stay on their own faces',()=>{
 const arena=new Room(course);
 const floor=arena.surfaces[0].block;
 arena.z=7;
 arena.splat(floor,'top',12,arena.z,.7,.45,1);
 assert.equal(arena.splats[0].z,7);
 arena.z=-5;
 arena.syncInk();
 assert.equal(sample(floor,'top',12),1);
 const p=player(0,0);
 arena.rotate(p,1);
 const rotated=arena.surfaces[0].block;
 assert.equal(sample(rotated,'top',5),1);
 assert.equal(sample(rotated,'top',12),0);
 arena.rotate(p,-1);
 assert.equal(sample(floor,'top',12),1);
});

test('a projected wall contact survives switching between aligned towers',()=>{
 const draft=cloneCourse(course);
 draft.platforms[1][4]=draft.platforms[4][4]=null;
 const room=new Room(draft);
 const near=room.surfaces[1],far=room.surfaces[4];
 room.z=near.z;
 room.splat(near.block,'right',5,near.z,.7,.5,1);
 room.z=far.z;
 room.syncInk();
 assert.equal(sample(far.block,'right',5),1);
 const p=player(far.block.x+far.block.w+.39,4.7);
 p.fluid=true;
 p.wall={b:far.block,face:'right'};
 step(p,{move:-1,up:true,down:false,fluid:true,jump:false,jumpPressed:false,jumpReleased:false},room.blocks(true,p),1/120);
 assert.ok(p.vy>0);
});

test('a ghost floor frames a free-play layout without taking shots or supporting movement',()=>{
 const draft=cloneCourse(course);
 draft.ghostFloor=true;
 draft.puzzles=[];
 assert.equal(validCourse(draft),false);
 draft.platforms.push([-1.5,0,3,.6,null,null,9.6,3]);
 assert.equal(courseProblem(draft),null);
 const room=new Room(draft);
 const p=player(0,0);
 for(let i=0;i<4;i++){
  const floor=room.surfaces[0].block;
  assert.ok(!room.blocks(true,p).includes(floor));
  assert.ok(!room.shotBlocks(0).includes(floor));
  room.splat(floor,'top',12,0,.7,.5,1);
  assert.equal(room.splats.length,0);
  room.rotate(p,1);
 }
});

test('a blank room starts with an invisible spawn ledge and no goals or visible terrain',()=>{
 const blank=blankRoom;
 assert.equal(courseProblem(blank),null);
 const room=new Room(blank);
 assert.equal(room.puzzles.length,0);
 assert.equal(room.surfaces.filter(s=>!s.invisible&&!s.ghost).length,0);
 for(const projected of [true,false]){
  const blocks=room.blocks(projected);
  assert.equal(blocks.length,1);
  assert.equal(blocks[0].paintable,false);
  assert.equal(blocks[0].y+blocks[0].h,room.start.y);
 }
});

test('an overlapping starter pad keeps the spawn depth but leaves the real deck open to ink in all views',()=>{
 const draft=cloneCourse(blankRoom);
 draft.start.y=10.504;
 draft.platforms[1]=[-1.5,10.504,3,.6,'invisible',null,3.6,3];
 draft.platforms.push([-5,10.5,10,15,null,null,0,10]);
 const room=new Room(draft);
 const p=player(room.start.x,room.start.y);
 room.z=room.start.z;
 assert.equal(room.z,3.6);
 for(let i=0;i<4;i++){
  const deck=room.surfaces[2].block;
  assert.deepEqual(room.blocks(true,p),[deck]);
  assert.deepEqual(room.shotBlocks(room.z),[deck]);
  const hit=hitBlock(room.shotBlocks(room.z),p.x,11,p.x,10);
  assert.equal(hit?.b,deck);
  room.rotate(p,1);
 }
});

test('grounded turns keep the exact spot and keep the player outside a central tower',()=>{
 const draft=cloneCourse(blankRoom);
 draft.platforms.push([-5,0,10,1,null,null,0,10]);
 const room=new Room(draft);
 const p=player(3,0);
 p.ground=room.surfaces[2].block;
 room.z=2;
 room.followSupport(p);
 assert.equal(room.z,2);
 assert.equal(p.x,3);
 room.rotate(p,1);
 assert.deepEqual({x:p.x,z:room.z},quarterTurn(3,2,1));
 draft.platforms.push([-2,8,4,8,null,null,0,4]);
 const blocked=new Room(draft);
 p.ground=blocked.surfaces[2].block;
 p.x=3;
 blocked.rotate(p,-1);
 // The spot itself is inside the tower in this view, so it moves just clear.
 assert.ok(Math.abs(p.x)>=2+.3||Math.abs(blocked.z)>=2+.3,`inside the tower at ${p.x},${blocked.z}`);
});

test('the runner keeps the purple deck underfoot across a projected white ledge',()=>{
 const draft=cloneCourse(blankRoom);
 draft.platforms.push([-6,12,12,16,null,null,0,12],[2,12,4,1,null,null,8,4]);
 const room=new Room(draft);
 room.z=4;
 const p=player(1,12);
 const deck=room.surfaces[2].block,ledge=room.surfaces[3].block;
 p.ground=deck;
 const input:Input={move:1,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
 for(let i=0;i<160&&p.x<5.8;i++){
  step(p,input,room.blocks(true,p),1/120);
  room.followSupport(p);
  assert.equal(p.ground,deck);
  assert.equal(room.z,4);
 }
 assert.ok(p.x>=5.8);
 assert.equal(hitBlock(room.inkTargets(room.blocks(true,p)),4,13,4,11)?.b,deck);
 // A shot still in flight after a jump keeps the lane it left from.
 p.ground=null;
 room.z=8;
 const airborne=room.blocks(true,p);
 const hit=hitBlock(room.inkTargets(airborne,4),4,13,4,11)!;
 assert.equal(hit.b,deck);
 room.splat(hit.b,hit.face,hit.at,4,.23,.2,1);
 assert.equal(room.splats.at(-1)?.z,4);
 assert.equal(hitBlock(room.inkTargets(airborne,8),4,13,4,11)?.b,ledge);
 room.z=4;
 assert.equal(hitBlock(room.shotBlocks(4),4,13,4,11)?.b,deck);
 p.ground=deck;
 // A ledge extending past the deck can still take over at the edge.
 ledge.w=6;
 for(let i=0;i<40&&p.ground===deck;i++){
  step(p,input,room.blocks(true,p),1/120);
  room.followSupport(p);
 }
 assert.equal(p.ground,ledge);
 assert.equal(room.z,8);
});

test('screen-aligned overlap keeps the current lane until the local floor ends',()=>{
 const draft=cloneCourse(blankRoom);
 draft.platforms.push([-5,0,10,1,null,null,0,10],[1,0,5,1,'friendly',null,7,4]);
 const room=new Room(draft);
 room.z=4;
 const p=player(0,0);
 const local=room.surfaces[2].block,projected=room.surfaces[3].block;
 p.ground=local;
 const input:Input={move:1,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
 for(let i=0;i<160&&p.x<4.7;i++){
  step(p,input,room.blocks(true,p),1/120);
  room.followSupport(p);
  assert.equal(p.ground,local);
  assert.equal(room.z,4);
 }
 assert.ok(p.x>=4.7);
 const shot=hitBlock(room.inkTargets(room.blocks(true,p)),3,1,3,-1);
 assert.equal(shot?.b,local);
 for(let i=0;i<40&&p.ground===local;i++){
  step(p,input,room.blocks(true,p),1/120);
  room.followSupport(p);
 }
 assert.equal(p.ground,projected);
 assert.equal(room.z,7);
});

test('collapsed contacts prioritize the visible wall over a nearer lane with the same edge',()=>{
 const room=new Room({name:'Contacts',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
  platforms:[[-5,0,10,1,null,null,0,12],[0,3,2,3,null,null,1.2,2],[0,3,2,3,null,null,4,2]]});
 const p=player(-1,0);
 const [floor,near,front]=room.surfaces.map(s=>s.block);
 p.ground=floor;
 assert.ok(!room.blocks(true,p).includes(near));
 assert.ok(room.blocks(true,p).includes(front));
 assert.equal(room.z,0);
});

test('surfacing in a collapsed gap keeps the floor and respects the ledge collision type at any depth',()=>{
 for(const depth of [-2,0,2])for(const topOnly of [false,true]){
  const room=new Room({name:'Headroom',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-3,0,6,1,'friendly',null,0,1],[-1,1.8,2,1,null,null,depth,1,{topOnly}]]});
  const [floor]=room.surfaces.map(s=>s.block);
  const p=player(0,0);
  p.ground=floor;
  p.fluid=true;
  const input:Input={move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false,
   inStandingLane:b=>room.inStandingLane(b),hasLowCeiling:()=>room.hasLowCeiling(p)};
  const drawnDepth=room.emergeDepth(p);
  if(depth>=0&&!topOnly)assert.ok(drawnDepth!==undefined&&drawnDepth>depth+.5);
  else assert.equal(drawnDepth,undefined);
  for(let frame=0;frame<8;frame++){
   step(p,input,room.blocks(true,p),1/120);
   room.followSupport(p);
   assert.equal(p.fluid,!topOnly);
   assert.equal(p.ground,floor);
   assert.equal(p.y,0);
   assert.equal(room.z,0);
  }
 }
});

test('an off-depth wall that rises from the floor leaves standing room in front of it',()=>{
 const room=new Room({name:'Wall frontage',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
  platforms:[[-3,0,6,1,'friendly',null,0,1],[-1,3,2,3,null,null,-2,1]]});
 const p=player(0,0);
 p.ground=room.surfaces[0].block;
 p.fluid=true;
 const input:Input={move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false,
  inStandingLane:b=>room.inStandingLane(b),hasLowCeiling:()=>room.hasLowCeiling(p)};
 step(p,input,room.blocks(true,p),1/120);
 assert.equal(p.fluid,false);
 assert.equal(room.z,0);
});

test('jumping under an off-depth ceiling stops at the underside unless it is top-only',()=>{
 for(const topOnly of [false,true]){
  const room=new Room({name:'Ceiling',square:true,start:{x:0,y:0,z:0},puzzles:[],enemies:[],
   platforms:[[-4,0,8,1,null,null,0,2],[-1,3.5,2,1,null,null,3,1,{topOnly}]]});
  const p=player(0,0);
  p.ground=room.surfaces[0].block;
  const input:Input={move:0,up:false,down:false,fluid:false,jump:true,jumpPressed:true,jumpReleased:false,
   jumpCeilings:()=>room.jumpCeilings()};
  let peak=0;
  for(let n=0;n<50;n++){
   step(p,input,room.blocks(true,p),1/120);
   input.jumpPressed=false;
   peak=Math.max(peak,p.y);
  }
  assert.ok(topOnly?peak>1:Math.abs(peak-.87)<.001);
 }
});

test('a projected overhead ledge does not block a runner following the floor',()=>{
 const draft=cloneCourse(blankRoom);
 draft.start.y=12;
 draft.platforms.push([-6,12,12,16,null,null,0,12],[6,14.1,4,1,null,null,0,4]);
 const input:Input={move:1,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
 for(const dir of [-1,1] as const){
  const room=new Room(draft);
  const p=player(-4,12);
  room.rotate(p,dir);
  room.z=4;
  p.x=-4;
  p.ground=room.surfaces[2].block;
  for(let i=0;i<150;i++){
   step(p,input,room.blocks(true,p),1/120);
   room.followSupport(p);
   assert.equal(p.wall,null);
  }
  assert.ok(p.x>2);
  assert.equal(room.z,4);
  const ledge=room.surfaces[3].block;
  p.ground=null;
  p.x=0;p.y=ledge.y+ledge.h+.01;p.vy=-3;
  step(p,{...input,move:0},room.blocks(true,p),1/120);
  assert.equal(p.ground,ledge);
 }
});

test('moving an invisible spawn pad slightly into a deck starts the runner on top of that deck',()=>{
 const draft=cloneCourse(blankRoom);
 draft.start={x:4,y:11.6};
 draft.platforms[1]=[2,11.6,4,4,'invisible',null,4,4];
 draft.platforms.push([-6,12,12,16,null,null,0,12]);
 const room=new Room(draft);
 const input:Input={move:-1,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
 const p=player();
 for(let i=0;i<4;i++){
  p.x=room.start.x;p.y=room.start.y+.02;room.z=room.start.z;
  p.vx=p.vy=0;p.ground=null;
  assert.equal(room.start.y,12);
  assert.equal(room.surfaces[1].ghost,true);
  for(let frame=0;frame<140&&p.x>0;frame++){
   step(p,input,room.blocks(true,p),1/120);
   room.followSupport(p);
  }
  if(room.start.x>0){
   assert.ok(p.x<=0);
   assert.equal(p.ground,room.surfaces[2].block);
   assert.equal(p.y,12);
  }
  room.rotate(p,1);
 }
});

test('the spawn keeps its height and depth in a saved level',()=>{
 const draft=cloneCourse(blankRoom);
 draft.platforms.push([-6,12,12,16,null,null,0,12]);
 const placed={...draft,start:{x:4,y:12,z:4}};
 assert.ok(validCourse(JSON.parse(JSON.stringify(placed))));
 const room=new Room(placed);
 assert.deepEqual(room.start,placed.start);
 const invalid=cloneCourse(placed);
 invalid.start.z=9;
 assert.equal(validCourse(invalid),false);
});

test('a projected ledge accepts shots and holds a squid surge charge',()=>{
 const draft=cloneCourse(blankRoom);
 draft.platforms.push([-6,12,12,16,null,null,0,12],[6,14.1,4,1,null,null,0,4]);
 const room=new Room(draft);
 const p=player(-4,12);
 room.rotate(p,-1);
 room.z=4;p.x=-3.2;
 p.ground=room.surfaces[2].block;
 const ledge=room.surfaces[3].block;
 assert.equal(room.blocks(true,p).includes(ledge),false);
 const targets=room.inkTargets(room.blocks(true,p,false));
 const hit=hitBlock(targets,-3.2,12.73,-1.5,13.6);
 assert.equal(hit?.b,ledge);
 room.splat(ledge,hit!.face,hit!.at,room.z,.62,.53,1);
 // It is only pointed out when something nearer hides it.
 assert.equal(room.nearbyProjectedLedge(p),undefined);
 draft.platforms.push([-2,20,4,8,null,null,0,4]);
 const covered=new Room(draft);
 covered.rotate(player(-4,12),-1);covered.z=4;
 assert.equal(covered.nearbyProjectedLedge(p),covered.surfaces[3].block);
 p.x=ledge.x-.39;p.y=ledge.y-.55;p.ground=null;p.fluid=true;
 p.wall={b:ledge,face:'left'};
 const input:Input={move:0,up:false,down:false,fluid:true,jump:true,jumpPressed:false,jumpReleased:false,surgeHeld:true,projectedWall:ledge};
 for(let i=0;i<85;i++)step(p,input,room.blocks(true,p),1/120);
 assert.ok(friendlyWallContact(p));
 assert.equal(p.charge,1);
 step(p,{...input,jump:false,jumpReleased:true,surgeHeld:false,surgeReleased:true},room.blocks(true,p),1/120);
 assert.ok(p.vy>10);
 assert.equal(p.surgeCrest,ledge.y+ledge.h);
});

test('turns without centering keep the same spot in all four views',()=>{
 const room=new Room(course);
 const p=player(2.7,0);
 room.z=3.1;
 p.ground=room.surfaces[0].block;
 for(let i=0;i<4;i++){
  room.rotate(p,1);
  room.followSupport(p);
  assert.deepEqual(quarterTurn(p.x,room.z,-room.view),{x:2.7,z:3.1});
  assert.equal(p.ground,room.surfaces[0].block);
 }
});

test('after a turn, only the strip that was painted counts',()=>{
 const room=new Room({name:'t',square:true,start:{x:0,y:0},puzzles:[],enemies:[],platforms:[[-10,0,20,2,null,null,0,12]]});
 room.splat(room.surfaces[0].block,'top',10,3,.62,.53,1);
 // A quarter turn later, the old depth axis runs across the screen.
 room.rotate(player(0,0),1);
 const {top}=room.surfaces[0].block.ink,inked=top.filter(Boolean).length;
 assert.ok(inked>0&&inked<top.length/4,`${inked} of ${top.length}`);
});

test('the built-in Spiral Test Chamber room is a course the game accepts',()=>{
 const spiral=courses[0];
 assert.equal(validCourse(spiral),true);
 assert.equal(courseProblem(spiral),null);
});

test('a jump from a lower platform behind a tower catches the taller roof on descent',()=>{
 const draft=cloneCourse(blankRoom);
 draft.platforms.push([-3,3,6,3,null,null,-4,4],[-3,4,6,4,null,null,4,4]);
 const room=new Room(draft),p=player(0,3);
 room.z=-4;p.ground=room.surfaces[2].block;
 const input:Input={move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
 for(let frame=0;frame<180;frame++){
  const contacts=room.blocks(true,p);
  step(p,{...input,jumpPressed:frame===0},contacts,1/120,undefined,room.landingRoofs(p,contacts));
  room.followSupport(p);
  if(p.ground)break;
 }
 assert.equal(p.ground,room.surfaces[3].block);
 assert.equal(p.y,4);
 assert.ok(room.z>0);
});

test('sealed faces reject initial ink and projected splats through all four views',()=>{
 const draft=cloneCourse(blankRoom);
 draft.platforms.push([2,3,4,3,'friendly',null,0,4,{uninkableFaces:['east','top']}]);
 const room=new Room(draft),p=player();
 for(let turn=0;turn<4;turn++){
  const b=room.surfaces[2].block;
  assert.equal(sample(b,'top',1),0);
  room.splat(b,'top',1,0,1,1,1);
  assert.equal(sample(b,'top',1),0);
  const side=turn===0?'right':turn===2?'left':undefined;
  if(side){
   room.splat(b,side,1,0,1,1,1);
   assert.equal(sample(b,side,1),0);
  }
  room.rotate(p,1);
 }
 assert.equal(room.splats.length,0);
});

test('down can reach a lower roof in another lane or the floor beneath a ledge',()=>{
 for(const tower of [false,true]){
  const draft=cloneCourse(blankRoom);
  draft.platforms.push([-5,0,10,1,null,null,0,12],[-2,1,4,.5,'friendly',null,4,2],[-2,3,4,3,null,null,-4,2]);
  const room=new Room(draft);
  const p=player(0,tower?3:1);
  p.ground=room.surfaces[tower?4:3].block;
  room.moveTo(tower?-4:4);
  room.followSupport(p);
  if(!tower)assert.equal(room.tryDrop(p,false),false,'standing form cannot fit below the ledge');
  assert.equal(room.tryDrop(p,!tower),true);
  for(let i=0;i<120&&!p.ground;i++){
   const bs=room.blocks(true,p).filter(b=>b!==p.dropFrom);
   step(p,{move:0,fluid:!tower,down:true,up:false,jump:false,jumpPressed:false,jumpReleased:false},
    bs,1/120,undefined,room.landingRoofs(p,bs));
   room.followSupport(p);
  }
  assert.equal(p.ground,room.surfaces[tower?3:2].block);
  assert.equal(p.dropFrom,undefined);
  if(!tower)assert.equal(room.tryDrop(p,true),false);
 }
});

test('grounded turns preserve a supported position even between grid centers',()=>{
 const draft:Course={name:'Grid',square:true,start:{x:0,y:0,z:0},puzzles:[],enemies:[],
  platforms:[[-1,0,8,1,null,null,1,8]]};
 const room=new Room(draft);
 const p=player(-2.2,0);
 p.ground=room.surfaces[0].block;
 room.z=-.25;
 room.rotate(p,1,true);
 assert.deepEqual(quarterTurn(p.x,room.z,-room.view),{x:-2.2,z:-.25});
 room.rotate(p,-1,true);
 assert.deepEqual({x:p.x,z:room.z},{x:-2.2,z:-.25});
 p.ground=null;
 p.x=-2.3;
 room.rotate(p,1,true);
 assert.deepEqual({x:p.x,z:room.z},quarterTurn(-2.3,-.25,1));
});
test('turn centering skips a blocked center and preserves a clear position',()=>{
 const room=new Room({name:'Grid',square:true,start:{x:0,y:0,z:0},puzzles:[],enemies:[],
  platforms:[[-5,0,10,1,null,null,0,10],[1.6,3,1.2,3,null,null,0,2]]});
 const p=player(1.1,0);
 p.ground=room.surfaces[0].block;
 room.z=.1;
 room.rotate(p,1,true);
 assert.deepEqual({x:p.x,z:room.z},quarterTurn(1.1,.1,1));
});

test('a grounded turn keeps an overhanging runner on the same narrow support',()=>{
 for(const dir of [-1,1] as const){
  const room=new Room({name:'Narrow support',square:true,blockSize:1,start:{x:0,y:0,z:0},puzzles:[],enemies:[],
   platforms:[[-3,0,6,1,null,null,0,6],[.2,3,.6,1,null,null,.5,.6]]});
  const p=player(.5,3);
  p.ground=room.surfaces[1].block;
  room.moveTo(1.21);
  room.rotate(p,dir,true);
  const track=room.surfaces[1];
  assert.ok(p.x>=track.block.x&&p.x<=track.block.x+track.block.w);
  assert.ok(Math.abs(room.z-track.z)<=track.depth/2);
  const input:Input={move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
  step(p,input,room.blocks(true,p),1/120);
  assert.equal(p.ground,track.block);
  assert.equal(p.y,3);
 }
});

test('a held charge rests on projected roofs in a collapsed lane',()=>{
 for(const collapsed of [false,true])for(const sameLane of [true,false])for(const short of [true,false]){
  const room=new Room({name:'Wall',square:true,start:{x:0,y:0,z:0},puzzles:[],enemies:[],
   platforms:[[-5,0,10,1,null,null,0,10],[-4,short?3:6,4,short?1:6,null,null,0,2],
    [0,2,4,1,null,null,sameLane?0:4,2,{topOnly:true}]]});
  const wall=room.surfaces[1].block;
  wall.ink.right.fill(1);
  const p=player(.39,2.1);
  p.fluid=true;
  p.wall={b:wall,face:'right'};
  const input:Input={move:0,up:false,down:false,fluid:true,jump:true,jumpPressed:false,jumpReleased:false,
   surgeHeld:true,projectedWall:room.isProjectedLedge(wall)?wall:undefined};
  for(let i=0;i<90;i++){
   const contacts=room.wallSwimContacts(p,input,undefined,collapsed)??room.blocks(true,p);
   step(p,input,contacts,1/120);
   room.followSupport(p);
  }
  assert.equal(p.charge,1);
  assert.equal(p.ground,collapsed||sameLane?room.surfaces[2].block:null);
  assert.ok(collapsed||sameLane?p.y===2:Math.abs(p.y-1.7625)<.001);
 }
});

test('collapsed wall swims collide with projected ledges above and below the grip',()=>{
 for(const collapsed of [false,true])for(const down of [false,true])for(const depth of [-3,.8,3]){
  const room=new Room({name:'Wall lanes',square:true,start:{x:0,y:0,z:0},puzzles:[],enemies:[],
   platforms:[[-5,0,10,1,null,null,0,10],[-4,6,4,6,null,null,0,2],[0,3,3,1,null,null,depth,1]]});
  const [floor,wall,ledge]=room.surfaces.map(s=>s.block);
  wall.ink.right.fill(1);
  const p=player(.39,down?4:1);
  p.fluid=true;
  p.wall={b:wall,face:'right'};
  const input:Input={move:0,up:!down,down,fluid:true,jump:false,jumpPressed:false,jumpReleased:false};
  const blocked=collapsed||depth===.8;
  for(let frame=0;frame<90&&!p.ground&&(down||p.y<3.5);frame++){
   const contacts=room.wallSwimContacts(p,input,undefined,collapsed);
   assert.ok(contacts?.includes(wall));
   assert.equal(contacts.includes(ledge),blocked);
   step(p,input,contacts,1/120);
   if(!p.ground)assert.equal(p.wall?.b,wall);
  }
  if(down)assert.equal(p.ground,blocked?ledge:floor);
  else if(blocked)assert.ok(p.y<2&&p.vy===0);
  else assert.ok(p.y>=3.5);
 }
});

test('an off-lane wall swim stops under an intervening or covering ledge',()=>{
 for(const ledgeDepth of [-3,2,4,6]){
  const room=new Room({name:'Projected grip',square:true,start:{x:0,y:0,z:4},puzzles:[],enemies:[],
   platforms:[[-5,0,10,1,null,null,0,12],[-4,6,4,6,null,null,0,2],
    [0,3,3,1,null,null,ledgeDepth,1]]});
  room.moveTo(4);
  const wall=room.surfaces[1].block;
  wall.ink.right.fill(1);
  const p=player(.39,1);
  p.fluid=true;
  const input:Input={move:0,up:true,down:false,fluid:true,jump:false,jumpPressed:false,jumpReleased:false,
   canGrip:(b,face,height)=>room.canGrip(b,face,p,height)};
  assert.equal(input.canGrip!(wall,'right',.62),true);
  p.wall={b:wall,face:'right'};
  for(let frame=0;frame<80&&p.y<3.5;frame++){
   step(p,input,room.wallSwimContacts(p,input)??room.blocks(true,p),1/120);
  }
  if(ledgeDepth<0)assert.ok(p.y>=3.5);
  else assert.ok(p.y+(p.swimHeight??.62)<=2.025);
  assert.equal(room.z,4);
 }
});

test('upward ink can pass a projected underside but still hit a wall and a ceiling in its own lane',()=>{
 const room=new Room({name:'Ledges',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
  platforms:[[-5,0,10,1,null,null,0,10],[-3,3,6,1,null,null,-2,2], [2,6,2,6,null,null,0,2]]});
 const blocks=room.blocks(true);
 const ledge=room.surfaces[1].block,wall=room.surfaces[2].block;
 const hit=(depth:number)=>hitBlock(blocks,0,1,3,4,b=>room.offDepth(b,depth));
 assert.equal(hitBlock(blocks,0,1,3,4)?.b,ledge);
 assert.equal(hit(0)?.b,wall);
 assert.equal(hit(0)?.face,'left');
 assert.equal(hit(-2)?.b,ledge);
 assert.equal(hitBlock(blocks,-4,2.5,0,2.5,b=>room.offDepth(b,0))?.b,ledge);
 assert.equal(hitBlock(blocks,0,4,0,1,b=>room.offDepth(b,0))?.face,'top');
});

test('turning without centering favors a clear spot in front of a wall on the same deck',()=>{
 for(const width of [4,12]){
  const room=new Room({name:'Track',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-width/2,0,width,1,null,null,0,8],[.5,4,1.5,4,null,null,0,2]]});
  const p=player(-1.6,0);
  p.ground=room.surfaces[0].block;
  room.z=.1;
  room.rotate(p,1);
  assert.equal(p.x,-.1);
  if(width===12)assert.ok(room.z>=2+.39);
  else assert.equal(room.z,-1.6);
 }
});

test('projected paint cannot coat an internal seam but can hit an exposed strip',()=>{
 const room=new Room({name:'Seams',square:true,start:{x:0,y:0,z:4},enemies:[],puzzles:[],
  platforms:[[-5,0,10,1,null,null,0,10],[-4,4,4,4,null,null,-2,2],[0,4,4,4,null,null,-2,2]]});
 const wall=room.surfaces[1].block;
 room.splat(wall,'right',2,4,1,.8,1);
 assert.equal(room.splats.length,0);
 assert.equal(sample(wall,'right',2),0);
 room.splat(wall,'left',2,4,1,.8,1);
 assert.equal(room.splats.length,1);
 assert.equal(sample(wall,'left',2),1);
});

test('a foreground block leaves the tower paintable behind it',()=>{
  const room=new Room({name:'Steps',square:true,start:{x:-2,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-5,0,10,1,null,null,0,10],[-4,2,4,2,null,null,2,2],[0,4,4,4,null,null,0,2]]});
 const tower=room.surfaces[2].block;
 const hit=hitBlock(room.inkTargets(room.blocks(true),0),-2,1,1,1)!;
 assert.equal(hit.b,tower);
 assert.equal(hit.face,'left');
 const mark=room.splat(hit.b,hit.face,hit.at,0,1,.8,1)!;
 assert.equal(mark.z,0);
 assert.equal(room.openWallSpans(mark),undefined);
 assert.equal(sample(tower,'left',1),1);
});

test('wall ink checks coverage at the impact depth',()=>{
 const room=new Room({name:'Seams',square:true,start:{x:0,y:0,z:4},enemies:[],puzzles:[],
  platforms:[[-5,0,10,1,null,null,0,10],[-4,4,4,4,null,null,-2,2],[0,2,4,2,null,null,-2,2]]});
 const wall=room.surfaces[1].block;
 assert.equal(room.splat(wall,'right',1,4,1,.8,1),undefined);
 const mark=room.splat(wall,'right',2.1,4,1,.8,1)!;
 assert.deepEqual(room.openWallSpans(mark),[[2,4]]);
 assert.equal(sample(wall,'right',1.8),0);
 assert.equal(sample(wall,'right',2.2),1);
 room.splat(wall,'right',1,4,1,.8,1,false,false);
 assert.equal(sample(wall,'right',1),1);
});

test('a hidden runner drops behind the wall even with a higher foreground ledge',()=>{
 for(const depth of [2,12]){
  const room=new Room({name:'Drop',square:true,start:{x:0,y:0,z:0},puzzles:[],enemies:[],
   platforms:[[-5,0,10,1,null,null,0,depth],[-2,5,4,1,null,null,0,2],[-2,6,4,6,null,null,3,2],[-2,3,4,1,null,null,6,2]]});
  const p=player(0,5);
  p.ground=room.surfaces[1].block;
  room.moveTo(0);
  room.followSupport(p);
  assert.ok(room.tryDrop(p,false));
  assert.equal(room.z,0);
  for(let i=0;i<120&&!p.ground;i++){
   const bs=room.blocks(true,p).filter(b=>b!==p.dropFrom);
   step(p,{move:0,up:false,down:true,fluid:false,jump:false,jumpPressed:false,jumpReleased:false},
    bs,1/120,undefined,room.landingRoofs(p,bs));
   room.followSupport(p);
   assert.equal(room.z,0);
  }
  assert.equal(p.ground,room.surfaces[0].block);
  assert.equal(p.frontDrop,false);
 }
});

test('front-only drops can land on the exposed roof of a floating platform',()=>{
 const room=new Room({name:'Drop',square:true,start:{x:0,y:0,z:0},puzzles:[],enemies:[],
  platforms:[[-4,0,8,1,null,null,0,2],[-2,5,4,1,null,null,0,2],[-2,3,4,1,null,null,3,2]]});
 const p=player(0,5);
 p.ground=room.surfaces[1].block;
 assert.ok(room.tryDrop(p,false));
 assert.ok(room.z>2&&room.z<4);
});

test('shots continue through the seam of touching blocks to the next exposed wall',()=>{
 const room=new Room({name:'Seams',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
  platforms:[[-5,0,10,1,null,null,0,10],[-4,2,4,2,null,null,0,2],[0,2,2,2,null,null,0,2],[3,4,2,4,null,null,0,2]]});
 const blocks=room.inkTargets(room.blocks(true),0);
 const hit=(covered:boolean)=>room.inkHit(blocks,-2,1,4,1,0,true,covered);
 assert.equal(hit(false)?.b,room.surfaces[2].block);
 assert.equal(hit(true)?.b,room.surfaces[3].block);
 assert.equal(room.inkHit(blocks,-2,1,1,1,0,true,true),null);
});

test('front-plane ink hits exposed tower edges from either side and skips its buried seam',()=>{
 const room=new Room({name:'Ink lanes',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
  platforms:[[-6,0,12,1,null,null,0,10],[-3,4,3,2,null,null,-2,2],
   [0,5,2,5,null,null,-2,2],[4,6,2,6,null,null,0,2],[1,5,2,1,null,null,3,2]]});
 const [,seam,tower,,ledge]=room.surfaces.map(s=>s.block);
 for(const pastLedges of [false,true]){
  const hit=(x:number,y:number,nx:number,ny:number,z=0)=>room.inkHit(room.inkRayTargets(z),x,y,nx,ny,z,pastLedges,true);
  for(const depth of [0,-4]){
   assert.equal(hit(-4,1,3,1,depth)?.b,tower);
   assert.equal(hit(-4,1,3,2.4,depth)?.b,tower);
   assert.equal(hit(3,1,1,1,depth)?.b,tower);
   assert.equal(hit(-1,2.5,1,3,depth),null);
  }
  assert.equal(hit(-1,2.5,1,3,-2),null);
  assert.equal(hit(-1,1,1,1,-2)?.b,tower);
  assert.equal(hit(-4,2.5,-2,2.5,-2)?.b,seam);
  assert.equal(hit(1.5,3,1.5,4.5)?.b,pastLedges?undefined:ledge);
  assert.equal(hit(1.5,3,1.5,4.5,3)?.b,ledge);
 }
});

test('a gun poking into a projected wall fires from the runner side of the edge',()=>{
 const room=new Room({name:'Muzzle',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
  platforms:[[-5,0,10,1,null,null,0,10],[0,3,2,3,null,null,2,1]]});
 const body={x:-.39,y:1},muzzle={x:.2,y:1};
 assert.ok(room.hiddenAt(muzzle.x,muzzle.y,0));
 const shot=room.inkLaunch(room.inkRayTargets(0),body,muzzle,0,true,true);
 assert.equal(shot.stayInLane,false);
 assert.equal(shot.hit?.b,room.surfaces[1].block);
 assert.equal(shot.origin.x,0);
 const hidden=room.inkLaunch(room.inkRayTargets(0),muzzle,{x:2.2,y:1},0,true,true);
 assert.equal(hidden.stayInLane,true);
 assert.equal(hidden.hit,null);
});

test('projected seams pass ink when structures touch in depth and keep exposed edges paintable',()=>{
 for(const gap of [0,.25]){
  const room=new Room({name:'Joint',square:true,start:{x:1,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-6,0,12,1,null,null,0,12],[-2,4,2,4,null,null,-2,2],[0,2,2,2,null,null,gap,2],
    [-5,4,1,4,null,null,3,2]]});
  const [,wall,,next]=room.surfaces.map(s=>s.block);
  const hit=(y:number,covered:boolean)=>room.inkHit(room.inkRayTargets(3),1,y,-4.5,y,3,true,covered);
  assert.equal(hit(1,true)?.b,gap?wall:next);
  assert.equal(hit(1,false)?.b,wall);
  assert.equal(hit(3,true)?.b,wall);
 }
});

test('a projected wall edge that sticks out from a neighboring block still takes ink',()=>{
 const room=new Room({name:'Inset neighbor',square:true,start:{x:1,y:0,z:3},enemies:[],puzzles:[],
  platforms:[[-6,0,12,1,null,null,0,12],[-2,4,2,4,null,null,2.25,1],[0,4,2,4,null,null,.9,2]]});
 const red=room.surfaces[1].block;
 for(const depth of [2.25,3]){
  const hit=room.inkHit(room.inkRayTargets(depth),1,1,-1,1,depth,true,true);
  assert.equal(hit?.b,red);
  assert.equal(hit.face,'right');
  assert.ok(room.splat(red,hit.face,hit.at,depth,.4,.3,1));
 }
});

test('a Down drop clears the departing tower before falling or refuses a hidden path',()=>{
 for(const depth of [2,8]){
  const room=new Room({name:'Drop',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-5,0,10,1,null,null,0,depth],[-2,3,4,3,null,null,0,2,{topOnly:true}]]});
  const p=player(0,3);
  p.ground=room.surfaces[1].block;
  room.followSupport(p);
  assert.equal(room.tryDrop(p,false),depth===8);
  if(depth===8){
   assert.ok(room.z>1);
   const lane=room.z;
   for(let n=0;n<120&&!p.ground;n++){
    const bs=room.blocks(true,p).filter(b=>b!==p.dropFrom);
    step(p,{move:0,up:false,down:true,fluid:false,jump:false,jumpPressed:false,jumpReleased:false},bs,1/120,undefined,room.landingRoofs(p,bs));
    room.followSupport(p);
    assert.equal(room.z,lane);
   }
   assert.equal(p.ground,room.surfaces[0].block);
  }
 }
});

test('solid sides require clearance while top-only sides allow passage',()=>{
 for(const topOnly of [false,true])for(const fluid of [false,true]){
  for(const depth of [0,2]){
   const room=new Room({name:'Side',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
    platforms:[[-6,0,12,1,null,null,0,8],[-1,3,2,3,null,null,0,2,topOnly?{topOnly:true}:undefined]]});
   const p=player(-2,0);
   p.ground=room.surfaces[0].block;
   room.moveTo(depth);
   for(let n=0;n<120;n++){
    step(p,{move:1,up:false,down:false,fluid,jump:false,jumpPressed:false,jumpReleased:false},
     room.blocks(true,p),1/120,undefined,[],wall=>room.passInFront(p,wall));
    room.followSupport(p);
   }
   assert.equal(p.x>0,topOnly||depth===2);
   assert.equal(room.z,depth);
  }
 }
});

test('wall bypass uses a connected camera-side floor and a clear approach',()=>{
 for(const dir of [-1,1] as const)for(const route of ['off','open','missing floor','gap','blocked']){
  const room=new Room({name:'Bypass',square:true,blockSize:1,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-4,0,8,1,null,null,0,1],[dir===1?0:-2,3,2,3,null,null,0,1],
    [route==='missing floor'&&dir===-1?0:-4,0,route==='missing floor'?4:8,1,null,null,route==='gap'?2:1,1],
    ...(route==='blocked'?[[dir===1?-1:0,2,1,2,null,null,1,1] as Course['platforms'][number]]:[])]});
  const wall=room.surfaces[1].block;
  const edge=dir===1?wall.x:wall.x+wall.w;
  const p=player(edge-dir*.9,0);
  p.ground=room.surfaces[0].block;
  const input:Input={move:dir,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false,
   canLand:b=>room.canLand(b,p),
   walkAround:route==='off'?undefined:(x,next,height)=>room.walkAroundWall(p,x,next,height)};
  let enteredAt:number|undefined;
  for(let frame=0;frame<42;frame++){
   const contacts=room.blocks(true,p);
   step(p,input,contacts,1/120,undefined,room.landingRoofs(p,contacts),
    b=>room.passInFront(p,b));
   if(room.z>0)enteredAt??=dir*(p.x-edge);
   room.followSupport(p);
  }
  if(route==='open'){
   assert.ok(dir*(p.x-edge)>.5);
   assert.ok(room.z>=.89-.001&&p.ground);
   assert.ok(enteredAt!==undefined&&enteredAt>=-.89&&enteredAt<-.39,'the lane changes before body contact');
  }else{
   assert.ok(dir*(p.x-edge)<0);
   assert.equal(room.z,0);
  }
 }
});

test('approaching a crate from either side prefers the open camera lane over passing behind it',()=>{
 for(const dir of [-1,1])for(const blocked of [false,true])for(const fluid of [false,true]){
  const room=new Room({name:'Crate',square:true,blockSize:1,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-5,0,10,1,'friendly',null,0,3],[-1,2,2,2,null,null,1,1],
    [-5,0,10,1,'friendly',null,2,1],
    ...(blocked?[[-1,2,2,2,null,null,2,1] as Course['platforms'][number]]:[])]});
  const p=player(-dir*2,0);
  p.ground=room.surfaces[0].block;
  const input:Input={move:dir,up:false,down:false,fluid,jump:false,jumpPressed:false,jumpReleased:false,
   walkAround:(x,next,height)=>room.walkAroundWall(p,x,next,height)};
  for(let frame=0;frame<120&&dir*p.x<1.5;frame++){
   const contacts=room.blocks(true,p);
   step(p,input,contacts,1/120,undefined,room.landingRoofs(p,contacts),b=>room.passInFront(p,b));
   room.followSupport(p);
   if(!blocked&&dir*p.x> -1)assert.ok(room.z>=1.89-.001);
  }
  if(blocked)assert.equal(room.z,0);
  else assert.ok(dir*p.x>=1.5&&p.ground);
 }
});

test('FEZ takes the foreground path around the top-only purple block when walking left',()=>{
 const course=JSON.parse(readFileSync(new URL('../levels/9.json',import.meta.url),'utf8')) as Course;
 const room=new Room(course);
 const [floor,,,,,,purple]=room.surfaces;
 assert.ok(purple.block.topOnly);
 const edge=purple.block.x+purple.block.w;
 const p=player(edge+1.5,0);
 p.ground=floor.block;
 room.moveTo(purple.z-1.5);
 const input:Input={move:-1,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false,
  walkAround:(x,next,height)=>room.walkAroundWall(p,x,next,height)};
 for(let frame=0;frame<220&&p.x>purple.block.x-.5;frame++){
  const contacts=room.blocks(true,p);
  step(p,input,contacts,1/120,undefined,room.landingRoofs(p,contacts),b=>room.passInFront(p,b));
  room.followSupport(p);
  if(p.x<edge)assert.ok(room.z>=purple.z+purple.depth/2+.39-.001);
 }
 assert.ok(p.x<purple.block.x&&p.ground===floor.block);
});

test('both routing policies preserve a visible lane and only differ when a shift is needed',()=>{
 for(const topOnly of [true,false])for(const minimize of [true,false]){
  const room=new Room({name:'Depth',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-5,0,10,1,null,null,0,8],[-1,2,2,2,null,null,0,2,{topOnly}]]});
  const p=player(1.8,0);
  p.ground=room.surfaces[0].block;
  room.moveTo(2);
  assert.equal(room.walkAroundWall(p,1.8,1.75,1.15,undefined,minimize),false);
  assert.equal(room.z,2);
  room.moveTo(0);
  assert.ok(room.walkAroundWall(p,1.8,1.75,1.15,undefined,minimize));
  assert.ok(Math.abs(room.z-(minimize?1.39:3.61))<.001);
 }
});

test('the approach takes the camera-most lane before the corner narrows',()=>{
 for(const dir of [-1,1]){
  const room=new Room({name:'Corner',square:true,blockSize:1,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-5,0,10,1,null,null,0,3],[-1,2,2,2,null,null,1,1],
    [-5,0,10,1,null,null,3,3],[dir===1?-1.5:1,2,.5,2,null,null,2,1]]});
  const p=player(-dir*2.5,0);
  p.ground=room.surfaces[0].block;
  const input:Input={move:dir,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false,
   walkAround:(x,next,height)=>room.walkAroundWall(p,x,next,height)};
  for(let frame=0;frame<100&&dir*p.x<1.5;frame++){
   const contacts=room.blocks(true,p);
   step(p,input,contacts,1/120,undefined,room.landingRoofs(p,contacts),b=>room.passInFront(p,b));
   room.followSupport(p);
  }
  assert.ok(dir*p.x>=1.5&&p.ground);
  assert.ok(Math.abs(room.z-4.11)<.001);
 }
});

test('squid rolls require the climb threshold to catch an off-depth wall in either view',()=>{
 for(const offDepth of [false,true])for(const climbUp of [false,true]){
  const room=new Room({name:'Roll',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-10,0,20,1,'friendly',null,0,8],[2.5,6,2,6,'wall',null,offDepth?2:0,2]]});
  const p=player(0,0);
  p.ground=room.surfaces[0].block;
  p.fluid=true;p.vx=-13;
  const wall=room.surfaces[1].block;
  const input={move:1,up:true,climbUp,down:false,fluid:true,jump:true,jumpPressed:true,jumpReleased:false,
   offDepth:(b:typeof wall)=>room.offDepth(b,room.z)};
  for(let n=0;n<48&&!p.rollWall;n++){
   step(p,input,room.blocks(true,p),1/120);
   input.jump=input.jumpPressed=false;
  }
  assert.equal(p.rollWall,!offDepth||climbUp?wall:null);
  if(offDepth&&!climbUp)assert.equal(p.wall,null);
 }
});

test('solid side entry also keeps the current lane in the air',()=>{
 for(const depth of [-2,0,2]){
  const room=new Room({name:'Side',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-6,0,12,1,null,null,0,8],[-1,3,2,3,null,null,0,2]]});
  const p=player(-1.38,1);
  room.moveTo(depth);
  assert.equal(room.passInFront(p,room.surfaces[1].block),depth===2);
  assert.equal(room.z,depth);
 }
});

test('a Down drop reaches the highest open ledge first and then the ground',()=>{
  const room=new Room({name:'Drop',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-5,0,10,1,null,null,0,6],[-2,5,4,1,null,null,0,2],[-2,3,4,1,null,null,2,2],[-2,0,4,1,null,null,4,2]]});
 const p=player(0,5);
 p.ground=room.surfaces[1].block;
 room.followSupport(p);
 assert.ok(room.tryDrop(p,false));
 assert.ok(room.z>1);
 for(let n=0;n<120&&!p.ground;n++){
  const bs=room.blocks(true,p).filter(b=>b!==p.dropFrom);
  step(p,{move:0,up:false,down:true,fluid:false,jump:false,jumpPressed:false,jumpReleased:false},
   bs,1/120,undefined,room.landingRoofs(p,bs));
  room.followSupport(p);
 }
 assert.equal(p.ground,room.surfaces[2].block);
 assert.ok(room.tryDrop(p,false));
 assert.ok(room.z>3,'the next drop reaches the foreground roof');
 for(let n=0;n<120&&!p.ground;n++){
  const bs=room.blocks(true,p).filter(b=>b!==p.dropFrom);
  step(p,{move:0,up:false,down:true,fluid:false,jump:false,jumpPressed:false,jumpReleased:false},
   bs,1/120,undefined,room.landingRoofs(p,bs));
  room.followSupport(p);
 }
 assert.equal(p.ground,room.surfaces[3].block);
});

test('a silhouette cannot drop through the wall to a nearer ledge until it moves out',()=>{
  const room=new Room({name:'Drop',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-5,0,10,1,null,null,4,2],[-4,3,8,1,null,null,0,2],[-2,5,4,4,null,null,2,2,{topOnly:true}]]});
 const p=player(0,3);
 p.ground=room.surfaces[1].block;
 room.moveTo(-4);
 assert.equal(room.tryDrop(p,false),false);
 assert.equal(room.z,-4);
 p.x=3;
 assert.ok(room.tryDrop(p,false));
 assert.ok(room.z>-.99);
});

test('an upward roll catches a painted projected wall even when starting with the leading edge overlapping',()=>{
 for(const topOnly of [false,true]){
  const room=new Room({name:'Roll',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-6,0,12,1,'friendly',null,0,8],[0,5,2,5,'wall',null,3,2,topOnly?{topOnly:true}:undefined]]});
  const p=player(-.22,0);
  p.fluid=true;p.vx=-13;p.ground=room.surfaces[0].block;
  const wall=room.surfaces[1].block;
  step(p,{move:1,up:true,climbUp:true,fluid:true,down:false,jump:true,jumpPressed:true,jumpReleased:false,
   offDepth:b=>room.offDepth(b,room.z)},room.blocks(true,p),1/120);
  assert.equal(p.rollWall,wall);
 }
});

test('the outside of a splat cannot extend around a covered corner into a neighboring lane',()=>{
 const room=new Room({name:'Corner',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
  platforms:[[-5,0,10,1,null,null,0,10],[-4,4,4,4,null,null,0,4],[0,4,4,2,null,null,1,2]]});
 const wall=room.surfaces[1].block;
 const mark=room.splat(wall,'right',2.1,-.15,1,.85,1)!;
 assert.deepEqual(room.wallBands(mark),[{start:-2,end:0,spans:undefined},{start:0,end:2,spans:[[0,2]]}]);
 assert.equal(room.rimInk()[1].ink.right[6],0);
 assert.equal(room.splat(wall,'right',2.4,0,1,.85,1),undefined);
 assert.ok(room.splat(wall,'right',2.4,0,1,.85,1,false,false));
});

test('ink fired behind a silhouette stays in its lane even after leaving the silhouette',()=>{
 const room=new Room({name:'Cover',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
  platforms:[[-6,0,12,1,null,null,0,12],[-4,3,3,3,null,null,2,2],[0,3,1,3,null,null,4,2],[2,3,1,3,null,null,0,2]]});
 const blocks=room.surfaces.map(s=>s.block);
 const [,cover,projected,local]=blocks;
 const hidden=room.hiddenAt(-2,1,0);
 assert.ok(hidden);
 assert.equal(room.inkHit(blocks,-2,1,3,1,0,true,true)?.b,local);
 assert.equal(room.inkHit(blocks,-.5,1,3,1,0,true,true,hidden)?.b,local);
 assert.equal(room.inkHit(blocks,-.5,1,3,1,0,true,true)?.b,projected);
 assert.equal(room.inkHit(blocks,-5,1,-2,1,2,true,true)?.b,cover);
});

test('an overlapping foreground wall hides a projected climb and a background jump landing',()=>{
  const room=new Room({name:'Cover',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-6,0,12,1,null,null,0,12],[-1,2,4,2,null,null,2,2,{topOnly:true}],[-.5,1,2,1,'friendly',null,-2,2]]});
 const [floor,,hidden]=room.surfaces.map(s=>s.block);
 const p=player(-.89,0);
 assert.equal(room.canGrip(hidden,'left',p,.62),false);
 assert.equal(room.canLand(hidden,p),false);
 p.x=0;p.ground=floor;
 room.followSupport(p);
 for(let n=0;n<120;n++){
  const bs=room.blocks(true,p);
  step(p,{move:0,up:false,down:false,fluid:false,jump:n===0,jumpPressed:n===0,jumpReleased:n===1,
   canLand:b=>room.canLand(b,p)},bs,1/120,undefined,room.landingRoofs(p,bs));
  room.followSupport(p);
 }
 assert.equal(p.ground,floor);
 assert.equal(room.z,0);
 room.z=-2;
 assert.ok(room.canLand(hidden,p));
 assert.ok(room.canGrip(hidden,'left',p,.62));
});

test('swimming cannot latch through a top-only block flush with a painted off-depth wall',()=>{
 for(const side of [-1,1]){
  const room=new Room({name:'Covered climb',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-6,0,12,1,null,null,0,14],[0,5,3,5,null,null,side*5,4],[-3,2,3,2,null,null,side*2,2,{topOnly:true}]]});
  const [floor,wall]=room.surfaces.map(s=>s.block);
  room.splat(wall,'left',.5,side*5,1,.8,1);
  const input:Input={move:1,up:true,climbUp:true,down:false,fluid:true,jump:false,jumpPressed:false,jumpReleased:false};
  const tryClimb=(depth:number)=>{
   room.moveTo(depth);
   room.syncInk();
   const squid=player(-.39,0);
   squid.ground=floor;
   for(let frame=0;frame<12;frame++){
    step(squid,{...input,canGrip:(b,face,height)=>room.canGrip(b,face,squid,height)},room.blocks(true,squid),1/120);
   }
   return squid;
  };
  assert.equal(tryClimb(0).y,0,'the projected climb cannot cross the intervening block');
  assert.ok(tryClimb(side*5).vy>0,'the climb still works from the painted lane');
  room.moveTo(0);
  assert.ok(room.canGrip(wall,'left',player(-.39,2.1),.62),'the projected grip is available above the obstruction');
 }
});

test('walking and swimming off an edge are allowed when the lane clears the wall',()=>{
 for(const direction of [-1,1])for(const depth of [0,2])for(const fluid of [false,true]){
  const approach:Course['platforms'][number]=[direction===1?-4:0,0,4,1,'friendly',null,0,8];
  const wall:Course['platforms'][number]=[direction===1?0:-3,3,3,3,'friendly',null,0,2];
  // The first deck supplies the room origin, even when it is only the approach.
  const room=new Room({name:'Edge',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
   platforms:[approach,wall]});
  const [floor,target]=room.surfaces.map(s=>s.block);
  const edge=direction===1?target.x:target.x+target.w;
  const p=player(edge-direction*.39,0);
  p.ground=floor;
  room.moveTo(depth);
  const input:Input={move:direction,up:false,down:false,fluid,jump:false,jumpPressed:false,jumpReleased:false};
  for(let frame=0;frame<48;frame++){
   step(p,input,room.blocks(true,p),1/120,undefined,[],b=>room.passInFront(p,b));
   room.followSupport(p);
  }
  if(depth===2){
   assert.equal(p.ground,null);
   assert.ok(p.y<0);
  }else{
   assert.equal(p.ground,floor);
   assert.equal(p.y,0);
   assert.ok(Math.abs(p.x-(edge-direction*.39))<.001);
  }
  assert.equal(room.z,depth);
 }
});

test('explicit upward swim catches friendly walls before taking a side passage',()=>{
 for(const topOnly of [false,true]){
  const room=new Room({name:'Climb',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-5,0,10,1,null,null,0,8],[0,4,3,4,null,null,0,2,topOnly?{topOnly:true}:undefined]]});
  const [floor,wall]=room.surfaces.map(s=>s.block);
  room.splat(wall,'left',2,0,2,.8,1);
  const squid=player(-1,0);
  squid.ground=floor;
  const input:Input={move:1,up:true,climbUp:true,down:false,fluid:true,jump:false,jumpPressed:false,jumpReleased:false,
   canGrip:(b,face,height)=>room.canGrip(b,face,squid,height)};
  for(let frame=0;frame<48;frame++){
   step(squid,input,room.blocks(true,squid),1/120,undefined,[],b=>room.passInFront(squid,b));
  }
  assert.equal(squid.wall?.b,wall);
  assert.ok(squid.y>0);
  assert.equal(room.z,0);
 }
});

test('Four Corners can drop from the outer walkway to the floor between it and the tower',()=>{
 const course=JSON.parse(readFileSync(new URL('../levels/8.json',import.meta.url),'utf8')) as Course;
 for(const x of [-5,0]){
  const room=new Room(course);
  room.rotate(player(),1);
  room.rotate(player(),1);
  const [floor,,tower,,walkway]=room.surfaces;
  const p=player(x,6);
  p.ground=walkway.block;
  room.moveTo(walkway.z);
  assert.ok(room.tryDrop(p,false));
  const lane=room.z;
  assert.ok(lane>tower.z+tower.depth/2);
  assert.ok(lane<walkway.z-walkway.depth/2);
  for(let frame=0;frame<120&&!p.ground;frame++){
   const bs=room.blocks(true,p).filter(b=>b!==p.dropFrom);
   step(p,{move:0,up:false,down:true,fluid:false,jump:false,jumpPressed:false,jumpReleased:false},
    bs,1/120,undefined,room.landingRoofs(p,bs));
   room.followSupport(p);
   assert.equal(room.z,lane);
  }
  assert.equal(p.ground,floor.block);
 }
});

test('FEZ drops to the foreground box first and keeps a silhouetted drop behind the wall',()=>{
 const course=JSON.parse(readFileSync(new URL('../levels/9.json',import.meta.url),'utf8')) as Course;
 for(const [start,landing] of [[5,3],[6,0]]){
  const room=new Room(course);
  room.rotate(player(),1);
  room.rotate(player(),1);
  const source=room.surfaces[start];
  const p=player(-2,source.block.y+source.block.h);
  p.ground=source.block;
  room.moveTo(source.z);
  assert.ok(room.tryDrop(p,false));
  const lane=room.z;
  for(let frame=0;frame<120&&!p.ground;frame++){
   const bs=room.blocks(true,p).filter(b=>b!==p.dropFrom);
   step(p,{move:0,up:false,down:true,fluid:false,jump:false,jumpPressed:false,jumpReleased:false},
    bs,1/120,undefined,room.landingRoofs(p,bs));
   room.followSupport(p);
   assert.equal(room.z,lane);
  }
  assert.equal(p.ground,room.surfaces[landing].block);
 }
});

test('cube turns keep a clear supported position beside a projected wall',()=>{
 for(const near of [2,.82]){
  const room=new Room({name:'Cube turn',square:true,blockSize:1,start:{x:.5,y:0,z:.5},puzzles:[],enemies:[],
   platforms:[[0,0,1,1,null,null,.5,1],[near,3,1,3,null,null,.5,1]]});
  const p=player(-.3,0);
  p.ground=room.surfaces[0].block;
  room.moveTo(.24);
  assert.equal(room.rotate(p,1,true),false);
  assert.deepEqual({x:p.x+0,z:room.z+0},quarterTurn(-.3,.24,1));
  assert.equal(p.ground,room.surfaces[0].block);
 }
});

test('FEZ can pass the tower from both lower lanes and hits it from the upper lane',()=>{
 const course=JSON.parse(readFileSync(new URL('../levels/9.json',import.meta.url),'utf8')) as Course;
 for(const start of [0,6,5]){
  const room=new Room(course);
  const [floor,,,,tower]=room.surfaces;
  const source=room.surfaces[start];
  const p=player(tower.block.x-1,source.block.y+source.block.h);
  p.ground=source.block;
  room.moveTo(source.z);
  const input:Input={move:1,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false,
   canLand:b=>room.canLand(b,p),canGrip:(b,face,height)=>room.canGrip(b,face,p,height)};
  for(let frame=0;frame<125;frame++){
   const contacts=room.blocks(true,p);
   step(p,input,contacts,1/120,undefined,room.landingRoofs(p,contacts),
    wall=>room.passInFront(p,wall));
   room.followSupport(p);
   assert.equal(room.z,source.z);
   if(p.x>tower.block.x+.5&&p.ground===floor.block)break;
  }
  if(start===5){
   assert.equal(p.ground,source.block);
   assert.equal(p.wall?.b,tower.block);
   assert.ok(p.x<tower.block.x);
  }else{
   assert.equal(p.ground,floor.block);
   assert.ok(p.x>tower.block.x,JSON.stringify({start,x:p.x,wall:p.wall?.b.x}));
  }
 }
});
