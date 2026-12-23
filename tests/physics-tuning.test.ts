import test from 'node:test';
import assert from 'node:assert/strict';
import {block,paint,player,step,type Input} from '../src/physics.ts';
import {DEFAULT_PHYSICS,validatePhysics,jumpVelocity} from '../src/physics-tuning.ts';

const neutral:Input={move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
const dt=1/120;

test('jump heights are independently tunable while preserving default launch velocities',()=>{
 assert.ok(Math.abs(jumpVelocity(DEFAULT_PHYSICS.jumpHeight,22)-10.1)<1e-9);
 assert.ok(Math.abs(jumpVelocity(DEFAULT_PHYSICS.swimJumpHeight,22)-9.8)<1e-9);
 const floor=block(-25,-2,50,2);paint(floor,'top',25,30);
 for(const fluid of [false,true]){
  const p=player(0,0);p.ground=floor;
  const tuning={...DEFAULT_PHYSICS,jumpHeight:3.5,swimJumpHeight:4.5,gravity:18,swimMomentumLift:0};
  step(p,{...neutral,fluid,jumpPressed:true},[floor],dt,tuning);
  const height=fluid?4.5:3.5;
  assert.ok(Math.abs(p.vy-(jumpVelocity(height,18)-18*dt))<1e-9);
  let peak=p.y;
  for(let i=0;i<150&&!p.ground;i++){step(p,{...neutral,fluid},[floor],dt,tuning);peak=Math.max(peak,p.y);}
  assert.ok(Math.abs(peak-height)<.08);
 }
});

test('run and swim speeds respond immediately to current settings',()=>{
 const floor=block(-100,-2,200,2);paint(floor,'top',100,120);
 const p=player(0,0);p.ground=floor;
 const tuning={...DEFAULT_PHYSICS,runSpeed:9,swimSpeed:18};
 for(let i=0;i<120;i++)step(p,{...neutral,move:1},[floor],dt,tuning);
 assert.ok(Math.abs(p.vx-9)<1e-9);
 for(let i=0;i<120;i++)step(p,{...neutral,move:1,fluid:true},[floor],dt,tuning);
 assert.ok(Math.abs(p.vx-18)<1e-9);
 tuning.swimSpeed=11;
 for(let i=0;i<120;i++)step(p,{...neutral,move:1,fluid:true},[floor],dt,tuning);
 assert.ok(Math.abs(p.vx-11)<1e-9);
});

test('console values from old or invalid settings are clamped and missing values use defaults',()=>{
 const restored=validatePhysics({runSpeed:100,gravity:-5,swimSpeed:'wrong',jumpHeight:3.1});
 assert.equal(restored.runSpeed,12);
 assert.equal(restored.gravity,10);
 assert.equal(restored.swimSpeed,DEFAULT_PHYSICS.swimSpeed);
 assert.equal(restored.jumpHeight,3.1);
 assert.equal(restored.rollMinSpeed,DEFAULT_PHYSICS.rollMinSpeed);
 assert.deepEqual(validatePhysics(null),DEFAULT_PHYSICS);
});
