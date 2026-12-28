import test from 'node:test';
import assert from 'node:assert/strict';
import {easeTurn,turnSwing} from '../src/view-turn.ts';

test('a turn starts and ends exactly in place, and softer turns linger at the ends',()=>{
 for(const softness of [1,2.6,5]){
  assert.equal(easeTurn(0,softness),0);
  assert.equal(easeTurn(1,softness),1);
  assert.ok(Math.abs(easeTurn(.5,softness)-.5)<1e-12);
  let last=0;
  for(let t=.05;t<1;t+=.05){const at=easeTurn(t,softness);assert.ok(at>last);last=at;}
 }
 assert.ok(Math.abs(easeTurn(.2,1)-.2)<1e-12);
 assert.ok(easeTurn(.2,4)<easeTurn(.2,2));
 assert.deepEqual([turnSwing(0),turnSwing(.5),turnSwing(1)],[0,1,0]);
});
