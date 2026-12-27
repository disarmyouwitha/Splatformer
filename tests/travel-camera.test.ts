import test from 'node:test';
import assert from 'node:assert/strict';
import {TravelCamera} from '../src/travel-camera.ts';

test('the view waits for sustained movement the other way before it turns',()=>{
 const camera=new TravelCamera();
 camera.track(.4,0,-4,.2); // No movement input, even if the player drifts.
 camera.track(.4,-1,2,.2); // Reverse input while still moving right.
 camera.track(.4,-1,0,.2); // Pushing against a wall.
 camera.track(.12,-1,-4,.2);
 camera.track(.02,0,-4,.2); // Release clears the pending reversal.
 camera.track(.12,-1,-4,.2);
 assert.equal(camera.direction,1);
 camera.track(.08,-1,-4,.2);
 assert.equal(camera.direction,-1);
 camera.track(1,0,0,.2);
 assert.equal(camera.direction,-1);
});

test('forward follows the view, and sideways input keeps its own direction',()=>{
 const camera=new TravelCamera();
 for(const direction of [1,-1] as const){
  camera.direction=direction;
  assert.equal(camera.movement(0,1),direction);
  assert.equal(camera.movement(.1,-.8),-.8*direction);
  const turn=camera.movement(-direction,.1);
  assert.equal(turn,-direction);
  camera.track(.3,turn,turn*5,.2);
  assert.equal(camera.direction,-direction);
 }
});

test('the view turns once per sustained backward press',()=>{
 const camera=new TravelCamera();
 for(const facing of [1,-1]){
  for(let i=0;i<10;i++){
   const move=camera.movement(0,-.75);
   assert.equal(move,-.75*facing);
   camera.track(.1,move,move*4,.2);
   assert.equal(camera.direction,i===0?facing:-facing);
  }
  camera.movement(0,0);
  assert.equal(camera.movement(0,1),-facing);
 }
});
