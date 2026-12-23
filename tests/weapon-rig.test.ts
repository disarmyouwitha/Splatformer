import {test} from 'node:test';
import assert from 'node:assert/strict';
import {weaponPose} from '../src/weapon-rig.ts';

test('independent weapon muzzle tracks aim rotation in both art styles',()=>{
 for(const pixel of [true,false]){
  const anchor={x:.2,y:.8};
  const right=weaponPose(anchor,1,0,pixel);
  const up=weaponPose(anchor,0,1,pixel);
  const left=weaponPose({x:-anchor.x,y:anchor.y},-1,0,pixel);
  assert.ok(right.muzzle.x>anchor.x+.5);
  assert.ok(up.muzzle.y>anchor.y+.5);
  assert.ok(Math.abs(left.muzzle.x+right.muzzle.x)<1e-9);
  assert.ok(Math.abs(left.muzzle.y-right.muzzle.y)<1e-9);
 }
});
