import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {block} from '../src/physics.ts';
import {ShoulderCamera} from '../src/shoulder-camera.ts';

test('after a room turns, the camera starts where it stood and eases in behind the runner',()=>{
 const rig=new ShoulderCamera();
 rig.place(1/60,5,0,1,1.6,.48,[],2);
 const {x,y,z}=rig.camera.position;
 // A quarter turn takes (x,z) to (-z,x).
 rig.turned({x:5,z:2},{x:-2,z:5},1);
 for(const [now,was] of [[rig.camera.position.x,-z],[rig.camera.position.y,y],[rig.camera.position.z,x]])assert.ok(Math.abs(now-was)<1e-9,`${now} is not ${was}`);
 for(let i=0;i<180;i++)rig.place(1/60,-2,0,1,1.6,.48,[],5);
 assert.ok(rig.camera.position.x<-4.5&&Math.abs(rig.camera.position.z-5)<1.2);
});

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
