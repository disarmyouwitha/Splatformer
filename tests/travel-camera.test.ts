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

test('manual camera steps honor easing and the current direction',()=>{
 const camera=new TravelCamera();
 const settings={...DEFAULT_PHYSICS,cameraOrbit:0,directionalCamera:1,cameraFlipDelay:0,cameraEaseTime:.5};
 camera.update(0,settings);
 camera.track(.01,-1,-3,settings);
 settings.cameraOrbit=camera.stepOrbit(45,settings);
 const partial=camera.update(.1,settings);
 assert.ok(partial>0&&partial<Math.PI/4);
 assert.ok(Math.abs(camera.update(2,settings)-Math.PI/4)<.00001);
 camera.track(.01,1,3,settings);
 assert.ok(Math.abs(camera.update(2,settings)+Math.PI/4)<.00001);
});

test('camera steps keep the same turn direction across a full circle both ways',()=>{
 for(const direction of [-1,1]){
  const camera=new TravelCamera();
  const settings={...DEFAULT_PHYSICS,cameraOrbit:0,cameraEaseTime:0};
  camera.update(0,settings);
  for(let i=1;i<=10;i++){
   settings.cameraOrbit=camera.stepOrbit(direction*45,settings);
   assert.ok(Math.abs(camera.update(1/60,settings)-direction*i*Math.PI/4)<.00001);
  }
 }
});

test('shoulder controls follow the view and holding back never flips it',()=>{
 const camera=new TravelCamera();
 const settings={...DEFAULT_PHYSICS,shoulderCamera:1,directionalCamera:0,cameraFlipDelay:.2};
 for(const direction of [1,-1] as const){
  camera.direction=direction;
  assert.equal(camera.movement(0,1,settings).move,direction);
  const back=camera.movement(.1,-.8,settings);
  assert.equal(back.move,-.8*direction);
  camera.track(1,back.trackMove,back.move*5,settings);
  assert.equal(camera.direction,direction);
  const turn=camera.movement(-direction,.1,settings);
  camera.track(.3,turn.trackMove,turn.move*5,settings);
  assert.equal(camera.direction,-direction);
 }
});

test('fixed side view keeps vertical input separate from travel',()=>{
 const camera=new TravelCamera();
 const settings={...DEFAULT_PHYSICS,directionalCamera:0};
 assert.equal(camera.movement(0,1,settings).move,0);
 assert.equal(camera.movement(.4,-1,settings).move,.4);
});

test('directional view tracks stick up and down like right and left after the delay',()=>{
 const camera=new TravelCamera();
 const settings={...DEFAULT_PHYSICS,directionalCamera:1,cameraOrbit:-45,cameraFlipDelay:.2,cameraEaseTime:0};
 assert.equal(camera.update(0,settings),-Math.PI/4);
 for(const forward of [-1,1]){
  const input=camera.movement(.1,forward,settings);
  assert.equal(input.move,forward);
  camera.track(.15,input.trackMove,forward*4,settings);
  assert.equal(camera.direction,-forward);
  camera.track(.05,input.trackMove,forward*4,settings);
  assert.equal(camera.direction,forward);
  assert.equal(camera.update(.1,settings),-forward*Math.PI/4);
 }
});

test('directional shoulder view turns once per sustained backward press',()=>{
 const camera=new TravelCamera();
 const settings={...DEFAULT_PHYSICS,shoulderCamera:1,directionalCamera:1,cameraFlipDelay:.2};
 for(const facing of [1,-1]){
  for(let i=0;i<10;i++){
   const held=camera.movement(0,-.75,settings);
   assert.equal(held.move,-.75*facing);
   camera.track(.1,held.trackMove,held.move*4,settings);
   assert.equal(camera.direction,i===0?facing:-facing);
  }
  camera.movement(0,0,settings);
  assert.equal(camera.movement(0,1,settings).move,-facing);
 }
});
