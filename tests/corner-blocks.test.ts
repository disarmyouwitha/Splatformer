import {bake,mergeShapes} from '../src/bake.ts';
import test from 'node:test';
import {standOn} from '../src/monster-place.ts';
import {settle} from '../src/placed-objects.ts';
import assert from 'node:assert/strict';
import type {Course} from '../src/maps.ts';
import {testRoom} from './test-room.ts';
import {cloneCourse,courseProblem} from '../src/level-data.ts';
import {Room} from '../src/room.ts';
import {player,step} from '../src/physics.ts';
import {LIMIT,cubeRoofCenter,fromCourse,cloneTexture,extrudeSurface,resizeSurface,snapSurfaceToBlocks,planFusion,fuseSurfaces,separateSurfaces,moveSurface,spotKey,starterDrawing,toCourse} from '../src/corner-blocks.ts';

test('the block rebuild is a course the game accepts',()=>{
 const course=toCourse(starterDrawing());
 assert.equal(courseProblem(course),null);
 assert.ok(course.platforms.length<=LIMIT.platforms);
 assert.deepEqual(course.platforms[0].slice(0,4),[-15,0,30,1]);
 const room=new Room(course);
 assert.equal(room.start.y,0);
 assert.equal(room.puzzles.length,3);
});

test('the runner can swim up the practice wall from the spawn lane',()=>{
 const room=new Room(toCourse(starterDrawing()));
 room.z=room.start.z;
 const runner=player(room.start.x,room.start.y);
 const still={move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
 let highest=0;
 for(const [seconds,input] of [[.5,{}],[2.5,{move:1,fluid:true}],[1.5,{move:1,up:true,fluid:true}]] as const)
  for(let t=0;t<seconds;t+=1/120){
   step(runner,{...still,...input},room.blocks(true,runner),1/120);room.followSupport(runner);
   highest=Math.max(highest,runner.y);
  }
 assert.ok(highest>2.5,`only climbed to ${highest}`);
});

test('landing back on the floor from a tower keeps a lane the floor supports',()=>{
 // A 12 m square floor with a 3 m block over its far corner, as built in the editor.
 const course={name:'t',square:true as const,start:{x:6,y:0,z:0},puzzles:[],enemies:[],
  platforms:[[-3,0,12,1,null,null,-3,12],[-3,3,6,3,null,null,-6,6]] as Course['platforms']};
 const room=new Room(course);
 const [floor,tower]=room.surfaces.map(s=>s.block);
 const runner=player(6,0);
 const stand=(block:typeof floor,x:number)=>{runner.x=x;runner.y=block.y+block.h;runner.ground=block;room.followSupport(runner);};
 room.moveTo(room.start.z);  // depths are measured from the floor's centre; the spawn is 3
 stand(floor,6);assert.equal(room.z,3);
 stand(tower,0);assert.equal(room.z,-3,'centred on the 6 m tower');
 stand(floor,6);assert.equal(room.z,-3,'the floor supports the tower’s lane');
 room.z=-4;stand(floor,6);assert.equal(room.z,-4,'walking the same level keeps the depth');
});

test('a saved block course loads back as the same drawing',()=>{
 const drawing=starterDrawing();
 const loaded=fromCourse(toCourse(drawing))!;
 assert.deepEqual(Object.entries(loaded.cells).sort(),Object.entries(drawing.cells).sort());
 assert.equal(spotKey(loaded.spawn),spotKey(drawing.spawn));
 assert.deepEqual(toCourse(loaded).puzzles,toCourse(drawing).puzzles);
});

test('a hand-made course is left alone rather than squashed into blocks',()=>{
 assert.equal(fromCourse(testRoom),undefined);
});

test('a course with monsters and an open floor survives the editor',()=>{
 const course:Course={name:'10 · Four Corners 2',square:true,ghostFloor:true,start:{x:-13,y:0,z:0},
  platforms:[[-12,0,24,1.4],[-19,0,20,2,null,null,0,6],[5,0,12,2,'hostile',null,0,6]],
  puzzles:[{x:11,y:0,name:'01 / FAR SIDE',tip:'Cross.',guard:1}],
  enemies:[{kind:'smallfry',x:-1.4,y:0},{kind:'chum',x:12,y:0,range:3}]};
 const drawing=fromCourse(course)!;
 const saved=toCourse(drawing);
 assert.equal(courseProblem(saved),null);
 assert.equal(saved.ghostFloor,true);
 assert.deepEqual(saved.platforms[0],course.platforms[0]);
 assert.deepEqual(saved.enemies,course.enemies);
 assert.deepEqual(saved.puzzles,course.puzzles);
 assert.deepEqual(saved.start,course.start);
});

test('platforms off the block grid are kept exactly, with their markers',()=>{
 const course:Course={name:'10 · Four Corners 2',square:true,ghostFloor:true,start:{x:-14,y:0,z:0},
  platforms:[[-12,0,24,1.4],[-19,0,20,2,null,null,0,6],[-22.2,16.8,4,1,null,null,0,6],[-9,13,4.5,4.2,'hostile',null,0,6]],
  puzzles:[{x:-20.5,y:16.8,name:'01',tip:'t'}],enemies:[{kind:'lobber',x:-7,y:13}]};
 const saved=toCourse(fromCourse(course)!);
 assert.equal(courseProblem(saved),null);
 for(const key of ['platforms','puzzles','enemies','start'] as const)assert.deepEqual(saved[key],course[key]);
});

test('baking merges touching boxes and leaves a gap intact, including after reload',()=>{
 const pieces:Course['platforms']=[[0,1,2,1,null,null,0,2],[2,1,2,1,null,null,0,2],[5,1,2,1,null,null,0,2]];
 assert.equal(mergeShapes(pieces).length,2);
 const drawing=starterDrawing();
 const course=toCourse(drawing);
 const [deck]=course.platforms;
 bake(drawing,[deck],{side:'south',inkable:false});
 const saved=toCourse(drawing);
 assert.equal(saved.platforms.length,course.platforms.length);
 assert.deepEqual(saved.platforms[0][8]?.uninkableFaces,['south']);
 assert.deepEqual(toCourse(fromCourse(saved)!),saved);
});

test('swim through the seam between the starter steps and drop under the upper ledge',()=>{
 const room=new Room(toCourse(starterDrawing()));
 const p=player(-3,1);
 room.moveTo(12);
 p.ground=room.surfaces.find(({block:b})=>b.x===-5&&b.y===.5)!.block;
 const overhead=room.surfaces.find(({block:b})=>b.x===-9&&b.y===1.5)!.block;
 overhead.ink.right.fill(1);
 for(let frame=0;frame<240&&p.x>-7;frame++){
  const bs=room.blocks(true,p);
  step(p,{move:-1,fluid:true,up:false,down:false,jump:false,jumpPressed:false,jumpReleased:false},bs,1/120);
  room.followSupport(p);
  assert.notEqual(p.wall?.b,overhead);
 }
 assert.ok(p.x<=-7);
 assert.equal(p.y,0);
});

test('a jump transfers between overlapping starter roofs in both camera modes',()=>{
 for(const single of [false,true])for(const move of [-1,0,1]){
  const room=new Room(toCourse(starterDrawing()));
  room.setSingleView(single);
  const p=player(-12,8);
  room.moveTo(12);
  const low=room.surfaces.find(({block:b})=>b.x===-15&&b.h===8)!.block;
  const high=room.surfaces.find(({block:b})=>b.x===-15&&b.h===9)!.block;
  p.ground=low;
  room.followSupport(p);
  for(let i=0;i<100;i++){
   const bs=room.blocks(true,p);
   step(p,{move,fluid:false,jump:i<10,jumpPressed:i===0,jumpReleased:i===10,up:false,down:false},
    bs,1/120,undefined,room.landingRoofs(p,bs));
   room.followSupport(p);
   if(p.ground)break;
  }
  assert.equal(p.ground,high);
  assert.equal(room.z,-12);
 }
});

test('the squid fits under the painted starter ledge in both directions',()=>{
 for(const single of [false,true])for(const move of [-1,1]){
  const room=new Room(toCourse(starterDrawing()));
  room.setSingleView(single);
  room.moveTo(12);
  const p=player(move<0?-.5:-6,0);
  p.ground=room.surfaces[0].block;
  const ledge=room.surfaces.find(({block:b})=>b.x===-5&&b.y===.5)!.block;
  ledge.ink.left.fill(1);ledge.ink.right.fill(1);
  for(let i=0;i<150;i++){
   const bs=room.blocks(true,p);
   step(p,{move,fluid:true,up:false,down:false,jump:false,jumpPressed:false,jumpReleased:false},bs,1/120);
   room.followSupport(p);
   assert.equal(p.y,0);
   if(move<0?p.x<-5.4:p.x>-1.5)break;
  }
  assert.ok(move<0?p.x<-5.4:p.x>-1.5);
 }
});

test('up swims onto the painted lower step even with the next step overhead',()=>{
 for(const single of [false,true])for(const move of [0,1]){
  const room=new Room(toCourse(starterDrawing()));
  room.setSingleView(single);
  room.moveTo(12);
  const p=player(-5.39,0);
  p.ground=room.surfaces[0].block;
  const ledge=room.surfaces.find(({block:b})=>b.x===-5&&b.y===.5)!.block;
  ledge.ink.left.fill(1);
  for(let i=0;i<120&&p.ground!==ledge;i++){
   const bs=room.blocks(true,p);
   step(p,{move,fluid:true,up:true,down:false,jump:false,jumpPressed:false,jumpReleased:false},
    bs,1/120,undefined,room.landingRoofs(p,bs));
   room.followSupport(p);
  }
  assert.equal(p.ground,ledge);
  assert.equal(p.y,1);
 }
});

test('top-only collision survives baking, face edits, a saved level and all four turns',()=>{
 const drawing=starterDrawing();
 const box=toCourse(drawing).platforms.find(p=>p[1]===8)!;
 const [selected]=bake(drawing,[box],undefined,true);
 bake(drawing,[selected],{side:'east',inkable:false});
 const saved=JSON.parse(JSON.stringify(toCourse(drawing)));
 assert.equal(courseProblem(saved),null);
 const course=toCourse(fromCourse(saved)!);
 const index=course.platforms.findIndex(p=>p[8]?.topOnly);
 assert.ok(index>=0);
 assert.deepEqual(course.platforms[index][8]?.uninkableFaces,['east']);
 const room=new Room(course);
 const p=player();
 for(let turn=0;turn<4;turn++){
  assert.ok(room.surfaces[index].block.topOnly);
  room.rotate(p,1);
 }
});

test('reopening a baked roof allows one block to be removed without losing the other faces',()=>{
 const course:Course={name:'Roof',square:true,start:{x:0,y:0,z:0},puzzles:[],enemies:[],
  platforms:[[-1,0,2,1,null,null,0,2],[1,2,4,2,null,null,-2,2,{baked:true,topOnly:true,uninkableFaces:['east']}]]};
 const drawing=fromCourse(course)!;
 const key=spotKey([1,1,-1]);
 assert.ok(drawing.cells[key]);
 delete drawing.cells[key];
 const saved=toCourse(drawing);
 const roofs=saved.platforms.filter(b=>b[8]?.topOnly);
 assert.equal(roofs.length,2);
 assert.ok(roofs.every(b=>b[8]?.uninkableFaces?.includes('east')));
 const reopened=fromCourse(saved)!;
 assert.deepEqual(reopened.cells,drawing.cells);
 assert.equal(reopened.cells[key],undefined);
});

test('a tall top-only roof leaves normal jump height unchanged',()=>{
 const course:Course={name:'Steps',square:true,start:{x:0,y:0,z:0},puzzles:[],enemies:[],
  platforms:[[-1,0,4,1,null,null,0,2],[-1,2,4,2,null,null,-2,2,{baked:true,topOnly:true}]]};
 for(const up of [false,true]){
  const room=new Room(course);
  const p=player(room.start.x,0);
  const blocks=room.blocks(true,p);
  const input={move:0,up,fluid:false,down:false,jump:false,jumpPressed:false,jumpReleased:false};
  step(p,input,blocks,1/120);
  step(p,{...input,jump:true,jumpPressed:true},blocks,1/120);
  let peak=p.y;
  for(let i=0;i<120;i++){
   step(p,input,blocks,1/120);
   peak=Math.max(peak,p.y);
  }
  assert.ok(Math.abs(peak-1.4)<.05);
  assert.equal(p.y,0);
 }
});

test('moving a surface keeps its shape, face settings and attached markers through a save',()=>{
 const course:Course={name:'Move',square:true,start:{x:0,y:0,z:0},puzzles:[{x:4,y:2,name:'Test',tip:'Jump'}],enemies:[],
  platforms:[[-1,0,2,1,null,null,0,2],[3,2,4,1,null,null,0,2,{topOnly:true,baked:true,uninkableFaces:['west']}]]};
 const drawing=fromCourse(course)!;
 const box=toCourse(drawing).platforms[1];
 moveSurface(drawing,box,1.35,course.name,2,-2);
 const saved=toCourse(drawing);
 assert.equal(courseProblem(saved),null);
 assert.deepEqual(saved.platforms[1],[5,1.35,4,1,null,null,-2,2,box[8]]);
 assert.equal(saved.puzzles[0].y,1.35);
 assert.equal(saved.puzzles[0].x,6);
 const loaded=fromCourse(saved)!;
 assert.deepEqual(toCourse(loaded),saved);
 moveSurface(loaded,loaded.keep!.fixed![0],1,course.name);
 assert.equal(loaded.keep!.fixed!.length,0);
 assert.ok(loaded.cells['3,0,-1']);
});

test('bake history does not split a wall but explicit building boundaries survive reload',()=>{
 const drawing=fromCourse({name:'Wall',square:true,start:{x:0,y:2,z:0},enemies:[],puzzles:[],
  platforms:[[-1,0,4,1,null,null,0,2],[-1,2,4,1,null,null,0,2,{baked:true}],[-1,1,4,1,null,null,0,2]]})!;
 const [merged]=toCourse(drawing).platforms;
 assert.deepEqual(merged.slice(0,4),[-1,2,4,3]);
 const parts=separateSurfaces(drawing,[[-1,2,2,3,null,null,0,2],[1,2,2,3,null,null,0,2]]);
 assert.equal(parts.length,2);
 const restored=fromCourse(cloneCourse(toCourse(drawing)))!;
 const split=toCourse(restored).platforms;
 assert.equal(split.length,2);
 const plan=planFusion(restored,split);
 assert.ok(plan.box&&!plan.fill&&!plan.different);
 fuseSurfaces(restored,split,plan.box);
 assert.equal(toCourse(restored).platforms.length,1);
});

test('extruding in six directions adds editable cells with the original face and collision settings',()=>{
 for(const axis of [0,1,2] as const)for(const steps of [-2,2]){
  const drawing=fromCourse({name:'Wall',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-1,0,2,1,null,null,0,2,{topOnly:true,uninkableFaces:['east']}]]})!;
  const box=toCourse(drawing).platforms[0];
  const next=extrudeSurface(drawing,box,axis,steps)!;
  assert.equal([next[2],next[3],next[7]][axis],axis===1?3:6);
  assert.equal(Object.keys(drawing.cells).length,3);
  const restored=fromCourse(toCourse(drawing))!;
  assert.equal(Object.keys(restored.cells).length,3);
  assert.ok(Object.values(restored.settings!).every(o=>o.topOnly&&o.uninkableFaces?.includes('east')));
  const key=[0,-1,0];
  key[axis]+=steps;
  assert.equal(restored.cells[key.join(',')],'stone');
 }
});

test('pushing any face removes whole cube layers and leaves the opposite face fixed',()=>{
 for(const axis of [0,1,2] as const)for(const face of [-1,1] as const){
  const drawing=fromCourse({name:'Cubes',square:true,blockSize:1,start:{x:1.5,y:3,z:1.5},enemies:[],puzzles:[],
   platforms:[[0,3,3,3,null,null,1.5,3,{building:2,topOnly:true,uninkableFaces:['east']}]]})!;
  const box=toCourse(drawing).platforms[0];
  const next=resizeSurface(drawing,box,axis,face,-1)!;
  const mins=[next[0],next[1]-next[3],next[6]!-next[7]!/2];
  assert.equal(mins[axis],face<0?1:0);
  assert.equal([next[2],next[3],next[7]][axis],2);
  const saved=toCourse(drawing);
  const restored=fromCourse(saved)!;
  assert.equal(Object.keys(restored.cells).length,18);
  assert.equal(saved.platforms.length,1);
  assert.equal(saved.platforms[0][8]?.building,2);
  assert.ok(Object.values(restored.settings!).every(o=>o.topOnly&&o.uninkableFaces?.includes('east')));
  assert.equal(saved.start.y,axis===1&&face===1?2:3);
  const last=resizeSurface(drawing,next,axis,face,-20)!;
  assert.equal([last[2],last[3],last[7]][axis],1);
  assert.equal(resizeSurface(drawing,last,axis,face,-1),undefined);
 }
});

test('a stepped selection fuses into one collision box and preserves editable cells after saving',()=>{
 const drawing=fromCourse({name:'Steps',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
  platforms:[[-1,0,2,1,null,null,0,2],[1,1,2,2,null,null,0,2,{topOnly:true,uninkableFaces:['east']}]]})!;
 const pieces=toCourse(drawing).platforms.reverse();
 const plan=planFusion(drawing,pieces);
 assert.ok(plan.box&&plan.fill&&plan.different);
 fuseSurfaces(drawing,pieces,plan.box);
 const saved=cloneCourse(toCourse(drawing));
 assert.equal(saved.platforms.length,1);
 assert.deepEqual(saved.platforms[0].slice(0,4),[-1,1,4,2]);
 assert.deepEqual(saved.start,{x:0,y:1,z:0});
 assert.deepEqual(saved.platforms[0][8]?.uninkableFaces,['east']);
 assert.equal(saved.platforms[0][8]?.topOnly,true);
 const restored=fromCourse(saved)!;
 assert.equal(Object.keys(restored.cells).length,4);
 assert.equal(new Room(toCourse(restored)).surfaces.length,1);
 assert.ok(extrudeSurface(restored,toCourse(restored).platforms[0],0,1));
 assert.equal(toCourse(restored).platforms[0][2],6);
});

test('fusion cannot absorb unselected geometry',()=>{
 const drawing=fromCourse({name:'Gap',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
  platforms:[[-1,0,2,1,null,null,0,2],[1,0,2,1,'sealed',null,0,2],[3,0,2,1,null,null,0,2]]})!;
 const pieces=toCourse(drawing).platforms;
 assert.ok(planFusion(drawing,[pieces[0],pieces[2]]).error);
 assert.equal(toCourse(drawing).platforms.length,3);
});

test('cloning the panel preserves two platforms and their independent collision and face settings',()=>{
 const drawing=fromCourse({name:'Copy',square:true,start:{x:0,y:0,z:0},enemies:[],puzzles:[],
  platforms:[[-1,0,4,1,null,null,0,2],[3,0,2,1,null,null,0,2,{topOnly:true,uninkableFaces:['west']}]]})!;
 const [source,target]=toCourse(drawing).platforms;
 const copied=cloneTexture(drawing,source,[target],false)!;
 bake(drawing,[copied[1]],{side:'east',inkable:false});
 const saved=cloneCourse(toCourse(drawing));
 assert.equal(saved.platforms.length,2);
 assert.deepEqual(saved.platforms.map(p=>p[8]?.panelIndex),[0,0]);
 assert.deepEqual(saved.platforms[1][8]?.uninkableFaces,['east','west']);
 assert.ok(saved.platforms[1][8]?.topOnly);
 assert.deepEqual(toCourse(fromCourse(saved)!),saved);
});

test('an inset ledge stays separate from its top-only building after save and reload',()=>{
 for(const offset of [-1,-2]){
  const drawing=fromCourse({name:'Inset ledge',square:true,start:{x:-2,y:0,z:0},enemies:[],puzzles:[],
   platforms:[[-3,0,10,1,null,null,0,2],[-1,4,2,4,null,null,0,2,{topOnly:true,building:1}],
    [1,2,4,1,null,null,0,2,{building:2}]]})!;
  const [,building,ledge]=toCourse(drawing).platforms;
  const moved=moveSurface(drawing,ledge,2,'Inset ledge',offset)!;
  assert.equal(moved[0],ledge[0]+offset);
  const restored=fromCourse(cloneCourse(toCourse(drawing)))!;
  const saved=toCourse(restored).platforms;
  assert.deepEqual(saved.find(box=>box[8]?.building===1),building);
  assert.deepEqual(saved.find(box=>box[8]?.building===2),moved);
  assert.equal(saved.length,3);
 }
});

test('a half-offset ledge can extrude in whole blocks and retain its collision and height',()=>{
 const drawing=fromCourse({name:'Ledge',square:true,start:{x:-2,y:0,z:0},enemies:[],puzzles:[],
  platforms:[[-3,0,10,1,null,null,0,2],[-1,4,2,4,null,null,0,2,{topOnly:true,building:1}],
   [1,2,2,1,null,null,0,2,{building:2,uninkableFaces:['west']}],[5,2,2,1,null,null,0,2,{building:3}]]})!;
 const ledge=toCourse(drawing).platforms.find(box=>box[8]?.building===2)!;
 const inset=moveSurface(drawing,ledge,2.5,'Ledge',-1)!;
 const pulled=extrudeSurface(drawing,inset,0,1)!;
 assert.deepEqual(pulled.slice(0,4),[0,2.5,4,1]);
 assert.equal(extrudeSurface(drawing,pulled,0,1),undefined,'another solid blocks the extension');
 const saved=toCourse(drawing);
 assert.deepEqual(toCourse(fromCourse(cloneCourse(saved))!),saved);
 const pushed=resizeSurface(drawing,pulled,0,-1,-1)!;
 assert.deepEqual(pushed.slice(0,4),[2,2.5,2,1]);
 assert.deepEqual(pushed[8]?.uninkableFaces,['west']);
});

test('all-sides surfaces can overlap as separate pieces without erasing cells',()=>{
 const drawing=fromCourse({name:'Overlap',square:true,start:{x:-2,y:0,z:0},enemies:[],puzzles:[],
  platforms:[[-3,0,10,1,null,null,0,2],[-1,4,2,4,null,null,0,2,{building:1}],
   [1,2,4,1,null,null,0,2,{building:2}]]})!;
 const [,tower,ledge]=toCourse(drawing).platforms;
 const inset=moveSurface(drawing,ledge,2,'Overlap',-2);
 const saved=toCourse(drawing);
 assert.equal(inset[0],tower[0]);
 assert.ok(drawing.keep?.fixed?.includes(inset));
 assert.deepEqual(saved.platforms.find(box=>box[8]?.building===1),tower);
 assert.deepEqual(toCourse(fromCourse(cloneCourse(saved))!),saved);
});

test('cube cells subdivide old surfaces without moving geometry, and bake again on save',()=>{
 const original=toCourse(starterDrawing());
 const drawing=fromCourse(cloneCourse(original),1,true)!;
 const cubes=toCourse(drawing);
 assert.equal(cubes.blockSize,1);
 assert.equal(Object.keys(drawing.cells).length,Object.keys(starterDrawing().cells).length*4);
 assert.deepEqual(cubes.start,original.start);
 assert.deepEqual(cubes.platforms,original.platforms);
 assert.equal(courseProblem(cubes),null);
 const loaded=fromCourse(cloneCourse(cubes))!;
 assert.equal(loaded.blockSize,1);
 assert.deepEqual(loaded.cells,drawing.cells);
 const added=extrudeSurface(loaded,toCourse(loaded).platforms[0],0,1)!;
 assert.equal(added[2],cubes.platforms[0][2]+1);
});

test('a single cube placed off the old grid remains individually editable after saving',()=>{
 const drawing={blockSize:1 as const,cells:{'0.5,-1,0.5':'stone' as const},spawn:[.5,-1,.5] as [number,number,number],checkpoints:[]};
 const saved=toCourse(drawing);
 assert.deepEqual(saved.platforms,[[0,0,1,1,null,null,.5,1]]);
 assert.equal(courseProblem(saved),null);
 assert.deepEqual(fromCourse(cloneCourse(saved))!.cells,drawing.cells);
});

test('cube placement snaps to a complete footprint and saves the exact checkpoint lane',()=>{
 const level:Course={name:'Cube markers',square:true,blockSize:1,start:{x:.5,y:0,z:.5},
  platforms:[[0,0,2,1,null,null,1,2],[3.25,0,1,1,null,null,1,2,{baked:true}]],
  enemies:[],puzzles:[{x:1.5,y:0,z:1.5,name:'Exit',tip:'Finish'}]};
 assert.deepEqual(cubeRoofCenter(level,0,1.8,.2),{x:1.5,z:.5});
 assert.equal(cubeRoofCenter(level,1,3.5,.5),undefined);
 const lane=cubeRoofCenter(level,0,.2,1.8)!;
 assert.deepEqual(settle(level,'crate',0,lane.x,lane.z),{x:.5,y:0,z:1.5});
 const monster=standOn(level,{kind:'chum',x:0,y:0},0,lane.x,lane.z);
 assert.equal(monster.x,.5);
 assert.equal(monster.z,1.5);
 const drawing=fromCourse(level)!;
 const saved=toCourse(drawing);
 assert.deepEqual(saved.puzzles,level.puzzles);
 assert.equal(courseProblem(saved),null);
 assert.deepEqual(new Room(saved).puzzles[0],{...level.puzzles[0],x:.5,z:.5});
});

test('an extruded off-grid ledge can snap to editable cubes and bake back into one surface',()=>{
 const course:Course={name:'Snap ledge',square:true,blockSize:1,start:{x:.5,y:0,z:.5},enemies:[],puzzles:[],
  platforms:[[0,0,6,1,null,null,.5,1],[.25,2.5,2,1,null,null,.75,1,{building:5,topOnly:true}]]};
 const drawing=fromCourse(course)!;
 const ledge=drawing.keep!.fixed![0];
 const extruded=extrudeSurface(drawing,ledge,0,1)!;
 assert.equal(extruded[2],3);
 const snapped=snapSurfaceToBlocks(drawing,extruded)!;
 assert.deepEqual(snapped.slice(0,8),[0,3,4,1,null,null,1,2]);
 assert.equal(drawing.keep!.fixed!.length,0);
 const saved=toCourse(drawing);
 const reopened=fromCourse(cloneCourse(saved))!;
 assert.equal(saved.platforms.length,2);
 assert.ok(saved.platforms[1][8]?.topOnly);
 assert.equal(Object.keys(reopened.cells).filter(key=>key.split(',')[1]==='2').length,8);
 assert.deepEqual(toCourse(reopened),saved);
});
