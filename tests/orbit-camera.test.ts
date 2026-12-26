import test from 'node:test';
import assert from 'node:assert/strict';
import {OrthographicCamera,Vector3} from 'three';
import {placeOrbitCamera} from '../src/orbit-camera.ts';

test('tilt makes a full turn without flipping the view at either pole',()=>{
 const camera=new OrthographicCamera();
 const up=new Vector3(0,1,0),previous=new Vector3(),current=new Vector3();
 for(let degrees=-180;degrees<=180;degrees++){
  placeOrbitCamera(camera,2,1,20,.4,degrees*Math.PI/180);
  current.copy(up).applyQuaternion(camera.quaternion);
  if(degrees>-180)assert.ok(previous.dot(current)>.99);
  previous.copy(current);
  const focus=new Vector3(2,1,0).project(camera);
  assert.ok(Math.hypot(focus.x,focus.y)<.000001);
 }
});
