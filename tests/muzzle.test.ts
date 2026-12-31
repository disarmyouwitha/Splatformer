import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spriteMuzzle} from '../src/sprite-frames.ts';
import {motionFrame} from '../src/inkling-motion.ts';

test('the FriendAlias shooting barrel is offset from the body and mirrored with direction',()=>{
 for(const row of ['shoot','walkshoot'] as const){
  const frame=motionFrame(row,2);
  const right=spriteMuzzle(frame,1),left=spriteMuzzle(frame,-1);
  assert.ok(right.x>.65);
  assert.ok(right.y>.7&&right.y<1.2);
  assert.equal(left.x,-right.x);
  assert.equal(left.y,right.y);
 }
});
