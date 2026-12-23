import {test} from 'node:test';
import assert from 'node:assert/strict';
import {armPose,upperLength,lowerLength} from '../src/arm-rig.ts';

const gun={width:.69,height:.40,gripX:.26,gripY:.79,muzzleX:.97,muzzleY:.49};
test('the connected arm reaches and grips the weapon at every aim angle',()=>{
 const shoulder={x:.04,y:.8};
 for(let degrees=-180;degrees<=180;degrees+=5){
  const angle=degrees*Math.PI/180;
  const pose=armPose(shoulder,Math.cos(angle),Math.sin(angle),1,gun);
  assert.ok(Math.abs(Math.hypot(pose.elbow.x-shoulder.x,pose.elbow.y-shoulder.y)-upperLength)<1e-9);
  assert.ok(Math.abs(Math.hypot(pose.hand.x-pose.elbow.x,pose.hand.y-pose.elbow.y)-lowerLength)<1e-9);
  const forward=(pose.muzzle.x-pose.hand.x)*Math.cos(angle)+(pose.muzzle.y-pose.hand.y)*Math.sin(angle);
  assert.ok(Math.abs(forward-(gun.muzzleX-gun.gripX)*gun.width)<1e-9);
 }
});
