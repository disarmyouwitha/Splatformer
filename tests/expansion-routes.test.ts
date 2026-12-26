import {test} from 'node:test';
import assert from 'node:assert/strict';
import {courses,courseBlocks} from '../src/maps.ts';
import {player,step,type Block,type Input,type State} from '../src/physics.ts';

const swim:Input={move:1,up:false,down:false,fluid:true,jump:false,jumpPressed:false,jumpReleased:false};
const tick=1/120;

function travel(p:State,blocks:Block[],input:Partial<Input>,reached:()=>unknown){
 for(let frame=0;frame<960;frame++){
  step(p,{...swim,...input},blocks,tick);
  if(reached())return true;
  if(p.dead)break;
 }
 return false;
}

test('Rebound Spire can be climbed with default wall rolls and both service room jumps',()=>{
 const course=courses.find(c=>c.name.endsWith('Rebound Spire'))!;
 const blocks=courseBlocks(course);
 const wallIndexes=[1,3,5,8,10,12,15,17];
 const p=player(course.start.x,course.start.y);
 // Start each climb with a continuous coat, as the player can paint in-game.
 for(const [i,index] of wallIndexes.entries())blocks[index].ink[i%2===0?'right':'left'].fill(1);
 assert.ok(travel(p,blocks,{move:-1,up:true},()=>p.y>3));
 for(let i=0;i<wallIndexes.length-1;i++){
  const wall=blocks[wallIndexes[i]],next=blocks[wallIndexes[i+1]];
  const move=i%2===0?1:-1;
  const room=i===2||i===5;
  if(room){
   const checkpoint=course.puzzles[i===2?0:1];
   assert.ok(travel(p,blocks,{move:-move,up:true},()=>p.ground===wall&&(p.x-checkpoint.x)*move<-.25));
   assert.ok(travel(p,blocks,{move},()=>p.ground===wall&&(move===1?p.x>-.3:p.x<4.9)));
  }else{
   assert.ok(travel(p,blocks,{move:-move,up:true},()=>p.wall?.b===wall&&p.y>=wall.y+wall.h-.8));
  }
  step(p,{...swim,move,jump:true,jumpPressed:true},blocks,tick);
  assert.equal(p.rollTime>0,!room);
  assert.ok(travel(p,blocks,{move,up:true},()=>p.wall?.b===next&&p.y>=next.y+.1),`crossing ${i+1}`);
  if(!room)assert.equal(p.rollWall,next);
 }
 assert.ok(travel(p,blocks,{up:true},()=>p.ground===blocks[18]&&p.x>14.8));
});

test('Spillway Relay clears all five gaps on default swim momentum',()=>{
 const course=courses.find(c=>c.name.endsWith('Spillway Relay'))!;
 const blocks=courseBlocks(course);
 const p=player(course.start.x,course.start.y);
 blocks[3].ink.top.fill(1);
 for(const [edge,next] of [[17,1],[37,3],[58,5],[78,6],[100,7]]){
  assert.ok(travel(p,blocks,{},()=>p.x>edge-.45&&p.ground));
  step(p,{...swim,jump:true,jumpPressed:true},blocks,tick);
  assert.ok(travel(p,blocks,{},()=>p.ground===blocks[next]),`landing past x=${edge}`);
 }
 assert.ok(travel(p,blocks,{fluid:false},()=>p.x>131&&p.ground===blocks[8]));
});

test('Breakwater Battery supports a charged surge and the jump into the guardian arena',()=>{
 const course=courses.find(c=>c.name.endsWith('Breakwater Battery'))!;
 const blocks=courseBlocks(course);
 const p=player(course.start.x,course.start.y);
 blocks[1].ink.top.fill(1);
 blocks[2].ink.left.fill(1);
 assert.ok(travel(p,blocks,{},()=>p.wall?.b===blocks[2]));
 assert.ok(travel(p,blocks,{up:true},()=>p.y>=3));
 assert.ok(travel(p,blocks,{jump:true,up:true},()=>p.charge>=1));
 step(p,{...swim,jumpReleased:true},blocks,tick);
 assert.ok(travel(p,blocks,{},()=>p.ground===blocks[3]&&p.x>46.55));
 step(p,{...swim,jump:true,jumpPressed:true},blocks,tick);
 assert.ok(travel(p,blocks,{},()=>p.ground===blocks[4]));
 assert.ok(travel(p,blocks,{fluid:false},()=>p.x>77&&p.ground===blocks[5]));
});
