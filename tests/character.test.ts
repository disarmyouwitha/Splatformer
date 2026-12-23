import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getMotionPose} from '../src/character.ts';
test('locomotion alternates strides without backwards knee flexion in canonical VRM0 space',()=>{
 for(const mode of ['walk','run'] as const)for(let i=0;i<32;i++){
 const p=getMotionPose(mode,i*Math.PI/16,6,0);
 assert.ok(p.leftLowerLeg![0]<=0&&p.rightLowerLeg![0]<=0);
 assert.ok(Math.abs(p.leftUpperLeg![0]+p.rightUpperLeg![0])<1e-8);
 }
});
test('rise, fall and landing use distinct flexion poses',()=>{
 const rise=getMotionPose('rise',0,0,0),fall=getMotionPose('fall',0,0,0),land=getMotionPose('land',0,0,1);
 assert.notDeepEqual(rise,fall);
 assert.ok(land.leftLowerLeg![0]<0&&land.rightLowerLeg![0]<0);
 assert.ok(rise.leftLowerLeg![0]<0&&fall.leftLowerLeg![0]<0);
});
