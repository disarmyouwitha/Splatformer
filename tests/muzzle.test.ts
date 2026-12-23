import {test} from 'node:test';
import assert from 'node:assert/strict';
import {friendAliasMuzzle} from '../src/muzzle.ts';
import {atlasFrame} from '../src/inkling-motion.ts';

test('the FriendAlias shooting barrel is offset from the body and mirrored with direction',()=>{
 for(const row of ['shoot','walkshoot'] as const){
  const frame=atlasFrame(row,2);
  const right=friendAliasMuzzle(frame,1),left=friendAliasMuzzle(frame,-1);
  assert.ok(right.x>.65);
  assert.ok(right.y>.7&&right.y<1.2);
  assert.equal(left.x,-right.x);
  assert.equal(left.y,right.y);
 }
});
