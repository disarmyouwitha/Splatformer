import {test} from 'node:test';
import assert from 'node:assert/strict';
import {friendAliasMuzzle} from '../src/muzzle.ts';
import {atlasFrame} from '../src/inkling-motion.ts';
import {animeFrame,animeMuzzle} from '../src/anime-atlas.ts';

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
test('anime chooses the firing poses and anchors ink at their visible barrels',()=>{
 assert.equal(animeFrame(15,true,false,true),1);
 assert.ok([8,9].includes(animeFrame(3,true,true,true)));
 for(const index of [0,1,8,9,11,13]){
  const right=animeMuzzle(index,1),left=animeMuzzle(index,-1);
  assert.ok(right.x>.4&&right.y>0);
  assert.equal(left.x,-right.x);
  assert.equal(left.y,right.y);
 }
});
