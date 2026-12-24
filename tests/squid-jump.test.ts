import assert from 'node:assert/strict';
import {test} from 'node:test';
import {squidJumpPose} from '../src/squid-jump.ts';

test('stationary and moving squid jumps lift, trail, dive and flatten on contact',()=>{
 for(const vx of [0,9,-9]){
  const pose=(vy:number,landingDistance:number,grounded=false)=>squidJumpPose({vx,vy,grounded,landingDistance});
  const rise=pose(9,0),crest=pose(0,2),dive=pose(-9,1);
  assert.ok(rise.pitch>0&&dive.pitch<0);
  assert.ok(crest.tail>rise.tail&&dive.tail<0);
  assert.ok(Math.abs(pose(-9,.08).pitch)<Math.abs(dive.pitch));
  assert.deepEqual(pose(0,0,true),{pitch:0,tail:0,settle:1});
 }
});
