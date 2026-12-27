import test from 'node:test';
import assert from 'node:assert/strict';
import {type Course,courses,nextCampaignCourse} from '../src/maps.ts';
import {player,step,hitBlock,sample,friendlyWallContact,canPaintFace,paint,type Input} from '../src/physics.ts';
import {insetLedge,quarterTurn,SquareCourse,squarePlatform} from '../src/square-course.ts';
import {validCourse,courseProblem,changePlatform,cloneCourse,moveMarker} from '../src/level-data.ts';

const course=courses.find(course=>course.square)!;
// An open-floor room with only its spawn ledge, for tests to build on.
const blankRoom:Course={name:'10 · Four Corners 2',square:true,ghostFloor:true,start:{x:0,y:0},
 platforms:[[-12,0,24,1.4],[-1.5,0,3,.6,'invisible',null,0,3]],puzzles:[],enemies:[]};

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

test('all four corner walls accept a squid climb in their own lane with or without projection',()=>{
 for(const projected of [false,true]){
  const arena=new SquareCourse(course);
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
 assert.equal(arena.visibleRim(far.block,far.block.x+.1,2),undefined);
 assert.equal(arena.visibleRim(near.block,near.block.x+.1,2),near.z+near.depth/2);
 assert.equal(arena.visibleRim(far.block,far.block.x+.1,9),far.z+far.depth/2);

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

test('ink splats on fixed-depth towers stay at impact and only coat intersecting slices',()=>{
 const draft=cloneCourse(course);
 draft.platforms[1][8]={fixedDepth:true};
 const arena=new SquareCourse(draft);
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

test('glass blocks the player and shots only when it crosses their depth',()=>{
 const draft=cloneCourse(course);
 draft.platforms.splice(5);
 const i=draft.platforms.push([-.6,2,1.2,2,'glass',null,9.6,3.4])-1;
 assert.ok(validCourse(draft));
 for(const projected of [false,true])for(const near of [false,true]){
  const arena=new SquareCourse(draft);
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

test('wall textures and tints survive geometry edits and are validated on import',()=>{
 const draft=cloneCourse(course);
 draft.platforms[1][8]={texture:'violet',color:'#aeddff'};
 const edited=changePlatform(draft,1,[-12,8,4.9,8,'wall']);
 assert.deepEqual(edited.platforms[1][8],draft.platforms[1][8]);
 assert.ok(validCourse(JSON.parse(JSON.stringify(edited))));
 edited.platforms[1][8]={color:'transparent'};
 assert.equal(validCourse(edited),false);
});


test('the selectable lab stays out of the campaign launch sequence',()=>{
 const lab=courses.indexOf(course);
 assert.ok(lab>0);
 assert.equal(nextCampaignCourse(courses,lab-2),lab-1);
 assert.equal(nextCampaignCourse(courses,lab-1),-1);
 assert.equal(nextCampaignCourse(courses,lab),-1);
});

test('front-plane ink supports a depth-changing ledge and centers the runner on its track',()=>{
 const arena=new SquareCourse(course);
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
 const arena=new SquareCourse(draft);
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

test('fixed-depth structures stay in the room but only obstruct the lane they occupy',()=>{
 const draft=cloneCourse(course);
 const i=draft.platforms.push([1,7,1,7,'sealed',null,0,1,{fixedDepth:true}])-1;
 assert.ok(validCourse(draft));
 const arena=new SquareCourse(draft);
 const p=player(0,0);
 for(let turn=0;turn<4;turn++){
  const surface=arena.surfaces[i];
  arena.z=surface.z+5;
  assert.ok(!arena.blocks(true,p).includes(surface.block));
  assert.ok(!arena.inkTargets(arena.blocks(true,p)).includes(surface.block));
  arena.z=surface.z;
  assert.ok(arena.blocks(true,p).includes(surface.block));
  arena.rotate(p,1);
 }
});

test('front-plane coverage remains stable while physical marks stay on their own faces',()=>{
 const arena=new SquareCourse(course);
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

test('a projected wall contact survives switching between aligned towers, but fixed walls keep their own lane',()=>{
 const draft=cloneCourse(course);
 draft.platforms[1][4]=draft.platforms[4][4]=null;
 const room=new SquareCourse(draft);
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
 draft.platforms[1][8]={fixedDepth:true};
 const fixed=new SquareCourse(draft);
 const wall=fixed.surfaces[1];
 fixed.z=wall.z;
 fixed.splat(wall.block,'right',5,wall.z,.7,.5,1);
 assert.equal(sample(wall.block,'right',5),1);
 fixed.z+=1;
 fixed.syncInk();
 assert.equal(sample(wall.block,'right',5),0);
 assert.equal(sample(fixed.surfaces[4].block,'right',5),0);
});

test('a ghost floor frames a free-play layout without taking shots or supporting movement',()=>{
 const draft=cloneCourse(course);
 draft.ghostFloor=true;
 draft.puzzles=[];
 assert.equal(validCourse(draft),false);
 draft.platforms.push([-1.5,0,3,.6,null,null,9.6,3]);
 assert.equal(courseProblem(draft),null);
 const room=new SquareCourse(draft);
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
 const room=new SquareCourse(blank);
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
 draft.platforms.push([-5,10.5,10,15,null,null,0,10,{fixedDepth:true}]);
 const room=new SquareCourse(draft);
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
 const room=new SquareCourse(draft);
 const p=player(3,0);
 p.ground=room.surfaces[2].block;
 room.z=2;
 room.followSupport(p);
 assert.equal(room.z,2);
 assert.equal(p.x,3);
 room.rotate(p,1);
 assert.deepEqual({x:p.x,z:room.z},quarterTurn(3,2,1));
 draft.platforms.push([-2,8,4,8,null,null,0,4,{fixedDepth:true}]);
 const blocked=new SquareCourse(draft);
 p.ground=blocked.surfaces[2].block;
 p.x=3;
 blocked.rotate(p,-1);
 // The spot itself is inside the tower in this view, so it moves just clear.
 assert.ok(Math.abs(p.x)>=2+.3||Math.abs(blocked.z)>=2+.3,`inside the tower at ${p.x},${blocked.z}`);
});

test('level center keeps the purple deck underfoot across a projected white ledge',()=>{
 const draft=cloneCourse(blankRoom);
 draft.platforms.push([-6,12,12,16,null,null,0,12],[2,12,4,1,null,null,8,4]);
 const room=new SquareCourse(draft);
 room.setSingleView(true);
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
 const room=new SquareCourse(draft);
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

test('fixed-depth paint stays visible on its own surface when the swimmer changes lanes',()=>{
 const draft=cloneCourse(course);
 draft.platforms[0][8]={fixedDepth:true};
 const room=new SquareCourse(draft);
 const floor=room.surfaces[0].block;
 room.z=4;
 room.splat(floor,'top',12,4,.7,.5,1);
 room.z=8;
 room.syncInk();
 assert.equal(sample(floor,'top',12),0);
 assert.equal(sample(room.rimInk()[0],'top',12),1);
 const p=player(0,0);
 room.rotate(p,1);
 const rim=room.rimInk()[0];
 assert.equal(sample(rim,'top',8),1);
});

test('a projected overhead ledge does not block a runner following the floor past a fixed-depth tower',()=>{
 const draft=cloneCourse(blankRoom);
 draft.start.y=12;
 draft.platforms.push([-6,12,12,16,null,null,0,12,{fixedDepth:true}],
  [-2,20,4,8,null,null,0,4,{fixedDepth:true}],[6,14.1,4,1,null,null,0,4]);
 const input:Input={move:1,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
 for(const dir of [-1,1] as const){
  const room=new SquareCourse(draft);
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
  const ledge=room.surfaces[4].block;
  p.ground=null;
  p.x=0;p.y=ledge.y+ledge.h+.01;p.vy=-3;
  step(p,{...input,move:0},room.blocks(true,p),1/120);
  assert.equal(p.ground,ledge);
 }
});

test('sealed faces follow the same physical wall through all four turns',()=>{
 const draft=cloneCourse(course);
 draft.platforms[1][8]={uninkableFaces:['left','front','top']};
 assert.ok(validCourse(JSON.parse(JSON.stringify(draft))));
 const room=new SquareCourse(draft);
 const p=player(0,4);
 for(const [left,right] of [[false,true],[false,true],[true,false],[true,false]]){
  const surface=room.surfaces[1];
  room.z=surface.z;
  assert.equal(canPaintFace(surface.block,'left'),left);
  assert.equal(canPaintFace(surface.block,'right'),right);
  assert.equal(sample(surface.block,'top',2),0);
  assert.equal(paint(surface.block,'top',2),false);
  const count=room.splats.length;
  room.splat(surface.block,'left',5,room.z,.65,.55,1);
  room.splat(surface.block,'right',5,room.z,.65,.55,1);
  assert.equal(room.splats.length,count+1);
  room.rotate(p,1);
 }
});

test('moving an invisible spawn pad slightly into a deck starts the runner on top of that deck',()=>{
 const draft=cloneCourse(blankRoom);
 draft.start={x:4,y:11.6};
 draft.platforms[1]=[2,11.6,4,4,'invisible',null,4,4];
 draft.platforms.push([-6,12,12,16,null,null,0,12,{fixedDepth:true}]);
 const room=new SquareCourse(draft);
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

test('placing the spawn records the chosen surface top and the clicked depth in a saved level',()=>{
 const draft=cloneCourse(blankRoom);
 draft.platforms.push([-6,12,12,16,null,null,0,12,{fixedDepth:true}]);
 const placed=moveMarker(draft,{kind:'start',index:0},4,11.9,2,4);
 assert.deepEqual(placed.start,{x:4,y:12,z:4});
 assert.ok(validCourse(JSON.parse(JSON.stringify(placed))));
 const room=new SquareCourse(placed);
 assert.deepEqual(room.start,placed.start);
 const invalid=cloneCourse(placed);
 invalid.start.z=9;
 assert.equal(validCourse(invalid),false);
});

test('a projected ledge behind a fixed tower accepts shots and holds a squid surge charge',()=>{
 const draft=cloneCourse(blankRoom);
 draft.platforms.push([-6,12,12,16,null,null,0,12,{fixedDepth:true}],
  [-2,20,4,8,null,null,0,4,{fixedDepth:true}],[6,14.1,4,1,null,null,0,4]);
 const room=new SquareCourse(draft);
 const p=player(-4,12);
 room.rotate(p,-1);
 room.z=4;p.x=-3.2;
 p.ground=room.surfaces[2].block;
 const ledge=room.surfaces[4].block;
 assert.equal(room.blocks(true,p).includes(ledge),false);
 const targets=room.inkTargets(room.blocks(true,p,false));
 const hit=hitBlock(targets,-3.2,12.73,-1.5,13.6);
 assert.equal(hit?.b,ledge);
 room.splat(ledge,hit!.face,hit!.at,room.z,.62,.53,1);
 assert.equal(room.nearbyProjectedLedge(p),ledge);
 p.x=ledge.x-.39;p.y=ledge.y-.55;p.ground=null;p.fluid=true;
 p.wall={b:ledge,face:'left'};
 const input:Input={move:0,up:false,down:false,fluid:true,jump:true,jumpPressed:false,jumpReleased:false,surgeHeld:true,steadyWall:ledge};
 for(let i=0;i<85;i++)step(p,input,room.blocks(true,p),1/120);
 assert.ok(friendlyWallContact(p));
 assert.equal(p.charge,1);
 step(p,{...input,jump:false,jumpReleased:true,surgeHeld:false,surgeReleased:true},room.blocks(true,p),1/120);
 assert.ok(p.vy>10);
 assert.equal(p.surgeCrest,ledge.y+ledge.h);
});

test('level-center turns keep the same spot in all four views',()=>{
 const room=new SquareCourse(course);
 room.setSingleView(true);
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

test('inset ledges stay solid and paintable inside scenery through all four turns',()=>{
 const draft=cloneCourse(blankRoom);
 draft.platforms.push([-2,8,4,8,null,null,0,4,{layer:'background'}]);
 const ledge=insetLedge(draft,2,'right',{x:2,y:3,z:0});
 assert.deepEqual(ledge,[0,3,2,1,null,null,0,2]);
 draft.platforms.push(ledge,[-2,8,4,8,null,null,0,4,{layer:'foreground'}]);
 assert.equal(validCourse(draft),true);
 for(const singleView of [false,true]){
  const room=new SquareCourse(draft);
  room.setSingleView(singleView);
  const p=player(1,3);
  p.ground=room.surfaces[3].block;
  for(let i=0;i<4;i++){
   const [,,building,stepBlock,front]=room.surfaces;
   const blocks=room.blocks(true,p);
   assert.ok(blocks.includes(stepBlock.block));
   assert.ok(!blocks.includes(building.block)&&!blocks.includes(front.block));
   const x=stepBlock.block.x+stepBlock.block.w/2;
   const hit=hitBlock(room.inkTargets(blocks),x,4,x,2);
   assert.equal(hit?.b,stepBlock.block);
   room.splat(hit!.b,hit!.face,hit!.at,room.z,.6,.5,1);
   assert.equal(sample(stepBlock.block,'top',hit!.at),1);
   assert.ok(room.visibleRim(stepBlock.block,x,2.99)!==undefined);
   room.rotate(p,1);
   assert.equal(p.ground,room.surfaces[3].block);
  }
 }
});

test('level center uses the same solid and paintable faces across lanes and rotates physical overrides',()=>{
 const draft=cloneCourse(blankRoom);
 draft.platforms.push([-2,8,4,8,null,null,0,4,{fixedDepth:true,faceProjection:{front:'aligned',right:'aligned'},uninkableFaces:['right']}]);
 assert.equal(validCourse(draft),true);
 const room=new SquareCourse(draft);
 room.setSingleView(true);
 const p=player(-4,0);
 const tower=room.surfaces.at(-1)!.block;
 for(const lane of [-4,0,4]){
  room.z=lane;
  const targets=room.inkTargets(room.blocks(true,p),lane);
  assert.equal(hitBlock(targets,-4,2,0,2),null);
  assert.equal(hitBlock(targets,4,2,0,2)?.b,tower);
  assert.equal(canPaintFace(tower,'right'),false);
 }
 room.rotate(p,1);
 const turned=room.surfaces.at(-1)!.block;
 assert.equal(hitBlock(room.shotBlocks(-4),-4,2,0,2)?.b,turned);
 assert.equal(canPaintFace(turned,'left'),true);
 room.splat(turned,'left',2,-4,1,.5,1);
 room.z=4;
 room.syncInk();
 assert.equal(sample(turned,'left',2),1);
});

test('fixed targets use the projectile depth even when the runner changes lanes',()=>{
 const draft=cloneCourse(blankRoom);
 draft.platforms.push([0,6,2,6,null,null,0,4,{fixedDepth:true}],[3,6,2,6,null,null,5,2]);
 const room=new SquareCourse(draft);
 const p=player(-2,1);
 const fixed=room.surfaces[2].block,aligned=room.surfaces[3].block;
 room.z=0;
 const local=room.blocks(true,p);
 assert.equal(hitBlock(room.inkTargets(local,4),-2,2,4,2)?.b,aligned);
 assert.equal(hitBlock(room.inkTargets(local,2.1),-2,2,4,2)?.b,aligned);
 room.splat(fixed,'left',2,4,.6,.5,1);
 assert.equal(room.splats.length,0);
 room.z=4;
 const otherLane=room.blocks(true,p);
 const hit=hitBlock(room.inkTargets(otherLane,0),-2,2,4,2);
 assert.equal(hit?.b,fixed);
 room.splat(fixed,'left',2,0,.6,.5,1);
 assert.equal(room.splats.length,1);
 room.syncInk();
 assert.equal(sample(fixed,'left',2),0);
 assert.equal(sample(room.rimInk()[2],'left',2),1);
});

test('painting the whole path inks a platform from edge to edge in depth',()=>{
 const draft={name:'t',square:true as const,start:{x:0,y:0},puzzles:[],enemies:[],
  platforms:[[-10,0,20,2,null,null,0,12]] as Course['platforms']};
 for(const full of [false,true]){
  const room=new SquareCourse(draft);
  room.fullWidthPaint=full;
  room.splat(room.surfaces[0].block,'top',10,3,.62,.53,1);
  // A quarter turn later, the old depth axis runs across the screen.
  room.rotate(player(0,0),1);
  const inked=room.surfaces[0].block.ink.top.filter(Boolean).length;
  const cells=room.surfaces[0].block.ink.top.length;
  if(full)assert.equal(inked,cells);
  else assert.ok(inked>0&&inked<cells/4,`${inked} of ${cells}`);
 }
});

test('the built-in Four Corners 2 is a course the game accepts',()=>{
 const spiral=courses.find(level=>level.name.endsWith('Four Corners 2'))!;
 assert.equal(validCourse(spiral),true);
 assert.equal(courseProblem(spiral),null);
});
