import test from 'node:test';
import assert from 'node:assert/strict';
import {block,paint,player,step,type Input} from '../src/physics.ts';
import {DEFAULT_PHYSICS,validatePhysics,migratePhysicsDefaults,migrateV5Defaults,migrateV6Defaults,jumpVelocity} from '../src/physics-tuning.ts';

const neutral:Input={move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
const dt=1/120;

test('character angle defaults for existing saves and stays within the view range',()=>{
 const saved=validatePhysics({runSpeed:8});
 assert.equal(saved.runSpeed,8);
 assert.equal(saved.shoulderCamera,0);
 assert.equal(validatePhysics({shoulderCamera:1}).shoulderCamera,1);
 assert.equal(validatePhysics({friendAlias:1}).friendAlias,1);
 assert.ok(!('cameraOrbit' in validatePhysics({cameraOrbit:40})),'settings of the old cameras are dropped');
 assert.equal(saved.characterAngle,90);
 assert.equal(saved.squidTilt,22);
 // These have no slider any more, so a saved one goes back to normal.
 assert.equal(validatePhysics({characterAngle:66}).characterAngle,90);
 assert.equal(validatePhysics({cameraEaseTime:2}).cameraEaseTime,.48);
});

test('jump heights are independently tunable with matching defaults',()=>{
 assert.equal(DEFAULT_PHYSICS.jumpHeight,1.4);
 assert.equal(DEFAULT_PHYSICS.swimJumpHeight,1.4);
 assert.equal(DEFAULT_PHYSICS.wallRollVelocity,6.6);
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

test('ground and wall roll velocity sliders change the corresponding launch speed',()=>{
 const floor=block(-30,-2,60,2);paint(floor,'top',30,40);
 const p=player(0,0);p.ground=floor;p.fluid=true;p.vx=13;
 const tuning={...DEFAULT_PHYSICS,rollVelocity:18,wallRollVelocity:15};
 step(p,{...neutral,fluid:true,move:-1,jumpPressed:true},[floor],dt,tuning);
 assert.equal(p.vx,-18);
 assert.ok(p.rollTime>0);
 const wall=block(4,-2,4,12);paint(wall,'left',5,12);
 const q=player(3.61,3);q.fluid=true;q.wall={b:wall,face:'left'};q.vy=6.7;
 step(q,{...neutral,fluid:true,move:-1,jumpPressed:true,jump:true},[wall],dt,tuning);
 assert.equal(q.vx,-15);
 assert.ok(q.rollTime>0);
});

test('new movement and bomb defaults migrate previous unchanged settings without overwriting custom values',()=>{
 assert.equal(DEFAULT_PHYSICS.bombThrowSpeed,7);
 assert.equal(DEFAULT_PHYSICS.airAcceleration,15);
 assert.equal(DEFAULT_PHYSICS.swimMomentumLift,.2);
 const old=migratePhysicsDefaults({bombThrowSpeed:11,airAcceleration:9,swimMomentumLift:.24,swimSpeed:17});
 assert.equal(old.bombThrowSpeed,7);assert.equal(old.airAcceleration,15);assert.equal(old.swimMomentumLift,.2);
 assert.equal(old.swimSpeed,17);
 assert.equal(migrateV5Defaults({...DEFAULT_PHYSICS,swimMomentumLift:.05}).swimMomentumLift,.2);
 assert.equal(migrateV5Defaults({...DEFAULT_PHYSICS,swimMomentumLift:.12}).swimMomentumLift,.12);
 assert.equal(migrateV5Defaults({...DEFAULT_PHYSICS,wallRollJumpHeight:8**2/(2*22)}).wallRollJumpHeight,1.45);
 assert.equal(migrateV6Defaults({...DEFAULT_PHYSICS,turnLift:10}).turnLift,0);
 assert.equal(migrateV6Defaults({...DEFAULT_PHYSICS,turnLift:25}).turnLift,25);
 assert.equal(migrateV6Defaults({...DEFAULT_PHYSICS,turnZoomOut:12}).turnZoomOut,DEFAULT_PHYSICS.turnZoomOut);
 assert.equal(migrateV6Defaults({...DEFAULT_PHYSICS,turnZoomOut:5}).turnZoomOut,5);
 const custom=migratePhysicsDefaults({bombThrowSpeed:8,airAcceleration:13,swimMomentumLift:.1});
 assert.equal(custom.bombThrowSpeed,8);assert.equal(custom.airAcceleration,13);assert.equal(custom.swimMomentumLift,.1);
});

test('the raised ground-roll arc reaches a 1.2 m step and preserves custom height settings',()=>{
 const oldHeight=6.8**2/(2*22);
 assert.equal(migratePhysicsDefaults({rollJumpHeight:oldHeight}).rollJumpHeight,1.35);
 assert.equal(migratePhysicsDefaults({rollJumpHeight:1.8}).rollJumpHeight,1.8);
 const floor=block(-20,-2,40,2),ledge=block(-9,.4,4, .8);
 floor.ink.top.fill(1);
 const p=player(0,0);p.ground=floor;p.fluid=true;p.vx=13;
 const roll={...neutral,move:-1,fluid:true};
 step(p,{...roll,jump:true,jumpPressed:true},[floor,ledge],dt);
 let peak=p.y;
 for(let i=0;i<110&&!p.ground;i++){
  step(p,roll,[floor,ledge],dt);
  peak=Math.max(peak,p.y);
 }
 assert.ok(peak>1.30&&peak<1.36);
 assert.equal(p.ground,ledge);
});

test('Up + Jump assist adds 0.2 m only on an enabled upward jump',()=>{
 const floor=block(-5,-1,10,1);
 paint(floor,'top',5,10);
 for(const fluid of [false,true])for(const up of [false,true])for(const enabled of [false,true]){
  const p=player(0,0);
  p.ground=floor;
  const tuning=validatePhysics(enabled?{upJumpAssist:1}:{});
  step(p,{...neutral,fluid,up,jumpPressed:true},[floor],dt,tuning);
  const expected=jumpVelocity(up&&enabled?1.6:1.4,tuning.gravity)-tuning.gravity*dt;
  assert.ok(Math.abs(p.vy-expected)<1e-8);
 }
});
