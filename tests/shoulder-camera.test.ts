import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {block} from '../src/physics.ts';
import {ShoulderCamera} from '../src/shoulder-camera.ts';

test('shoulder camera sits behind either travel direction and retracts against a wall',()=>{
 for(const direction of [-1,1] as const){
  const rig=new ShoulderCamera();
  const camera=rig.place(.1,0,0,direction,1.6,0,[]);
  assert.ok(camera.position.x*direction< -2);
  assert.ok(camera.getWorldDirection(new Vector3()).x*direction>.9);
  const wall=block(direction===1?-1.5:1,-1,.5,5);
  rig.place(.1,0,0,direction,1.6,0,[wall]);
  assert.ok(camera.position.x*direction> -1);
  assert.ok(camera.position.y>1.4);
 }
});
