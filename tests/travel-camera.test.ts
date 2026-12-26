import test from 'node:test';
import assert from 'node:assert/strict';
import {TravelCamera} from '../src/travel-camera.ts';
import {DEFAULT_PHYSICS} from '../src/physics-tuning.ts';

test('orbit waits for sustained movement in the opposite direction',()=>{
 const camera=new TravelCamera();
 const settings={...DEFAULT_PHYSICS,cameraOrbit:-45,directionalCamera:1,cameraFlipDelay:.2,cameraEaseTime:0};
 assert.equal(camera.update(0,settings),-Math.PI/4);
 camera.track(.4,0,-4,settings); // No movement input, even if the player drifts.
 camera.track(.4,-1,2,settings); // Reverse input while still moving right.
 camera.track(.4,-1,0,settings); // Pushing against a wall.
 camera.track(.12,-1,-4,settings);
 camera.track(.02,0,-4,settings); // Release clears the pending reversal.
 camera.track(.12,-1,-4,settings);
 assert.equal(camera.update(.01,settings),-Math.PI/4);
 camera.track(.08,-1,-4,settings);
 assert.equal(camera.update(.01,settings),Math.PI/4);
 camera.track(1,0,0,settings);
 assert.equal(camera.update(.01,settings),Math.PI/4);
});

test('manual camera presets use the requested angle and honor easing',()=>{
 const camera=new TravelCamera();
 const settings={...DEFAULT_PHYSICS,cameraOrbit:0,directionalCamera:1,cameraFlipDelay:0,cameraEaseTime:.5};
 camera.update(0,settings);
 camera.track(.01,-1,-3,settings);
 settings.cameraOrbit=camera.setAngle(45,settings);
 const partial=camera.update(.1,settings);
 assert.ok(partial>0&&partial<Math.PI/4);
 assert.ok(Math.abs(camera.update(2,settings)-Math.PI/4)<.00001);
 camera.track(.01,1,3,settings);
 assert.ok(Math.abs(camera.update(2,settings)+Math.PI/4)<.00001);
});
