import test from 'node:test';
import assert from 'node:assert/strict';
import {courses} from '../src/maps.ts';
import {exitReady,onLaunchPad,setLevel} from '../src/sim/level.ts';
import {respawn} from '../src/sim/respawn.ts';
import {game,p,tuning} from '../src/sim/state.ts';
import {simulate} from '../src/sim/step.ts';
import {turnRoom} from '../src/sim/turn.ts';

test('the pivot tower can be climbed by turning right at each corner, with FEZ depth on or off',()=>{
 for(const fezDepth of [0,1]){
  tuning.fezDepth=fezDepth;
  setLevel(courses.find(course=>course.name==='PIVOT TOWER')!);
  game.enemies=[];game.checkpoint=0;game.elapsed=0;respawn(true);
  // The steps along each side, as that side shows them. The tenth is the roof.
  let step=1,held=false;
  for(let i=0;i<6000&&step<=10;i++){
   const x=step>9?0:[-1,1,3][(step-1)%3],off=x-p.x;
   if(p.ground&&p.y===step&&Math.abs(off)<.3){
    if(step===3||step===6)turnRoom(1);
    step++;held=false;
    continue;
   }
   const jump=held?!p.ground||p.y===step:!!p.ground&&p.y<step&&Math.abs(off)<2.3;
   simulate({stick:null,firing:false,bombHeld:false,bombReleased:false,moves:{move:Math.abs(off)<.2?0:Math.sign(off),up:false,down:false,
    fluid:false,jump,jumpPressed:jump&&!held,jumpReleased:held&&!jump}});
   held=jump;
  }
  assert.equal(p.y,10,`fez ${fezDepth}: she is at ${p.x}, ${p.y} at step ${step}`);
  assert.equal(game.checkpoint,3);assert.ok(exitReady());
 }
 tuning.fezDepth=0;
});
