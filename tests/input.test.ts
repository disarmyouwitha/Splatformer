import test from 'node:test';
import assert from 'node:assert/strict';
import {JumpInput,MouseChord,combatPose} from '../src/input.ts';
test('left fires only after chord grace; both buttons jump, and releasing either ends chord without firing',()=>{
 const m=new MouseChord();m.update(1,100);assert.equal(m.firing(120),false);assert.equal(m.firing(170),true);
 m.update(3,180);assert.equal(m.jump,true);assert.equal(m.firing(190),false);
 m.update(1,200);assert.equal(m.jump,false);assert.equal(m.firing(400),false);
 m.update(0,410);m.update(1,420);assert.equal(m.firing(500),true);
 m.clear();m.update(2,600);m.update(3,610);assert.ok(m.jump&&!m.firing(700));
});
test('jump chord and space overlap, release only on last input, cancellation does not launch',()=>{
 const j=new JumpInput();j.set('mouse',true);assert.deepEqual(j.consume(),{jump:true,jumpPressed:true,jumpReleased:false});
 j.set('space',true);j.set('mouse',false);assert.deepEqual(j.consume(),{jump:true,jumpPressed:false,jumpReleased:false});
 j.set('space',false);assert.equal(j.consume().jumpReleased,true);
 j.set('pad',true);j.consume();j.cancel();assert.equal(j.consume().jumpReleased,false);
});
test('ready weapon follows movement, shooting turns toward aim',()=>{
 assert.deepEqual(combatPose(-1,1,.5,false),{facing:-1,aimX:-1,aimY:0});
 assert.deepEqual(combatPose(-1,.8,.6,true),{facing:1,aimX:.8,aimY:.6});
 assert.equal(combatPose(1,0,1,true).facing,1);
});

import {keyboardStick} from '../src/input.ts';
test('arrow aim follows an eight-direction stick without reading movement buttons',()=>{
 assert.deepEqual(keyboardStick(new Set(['KeyW','KeyD'])),{aimX:0,aimY:0,aiming:false});
 assert.deepEqual(keyboardStick(new Set(['ArrowLeft','ArrowRight'])),{aimX:0,aimY:0,aiming:false});
 for(const [leftRight,x] of [['ArrowRight',1],['ArrowLeft',-1]] as const){
  for(const [vertical,y] of [['ArrowUp',1],['ArrowDown',-1]] as const){
   const aim=keyboardStick(new Set([leftRight,vertical]));
   assert.ok(aim.aiming);
   assert.ok(Math.abs(aim.aimX-x*Math.SQRT1_2)<1e-8);
   assert.ok(Math.abs(aim.aimY-y*Math.SQRT1_2)<1e-8);
  }
 }
});
