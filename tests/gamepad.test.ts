import test from 'node:test';
import assert from 'node:assert/strict';
import {decodePad,PadTracker,stick,padAimDirection,type PadLike} from '../src/gamepad.ts';
import {block,paint,player,step} from '../src/physics.ts';
function pad(axes=[0,0,0,0],pressed:number[]=[]):PadLike{return {index:0,id:'Nintendo Pro Controller',mapping:'standard',connected:true,axes,buttons:Array.from({length:21},(_,i)=>({pressed:pressed.includes(i),value:Number(pressed.includes(i))}))};}
test('Nintendo positional mapping: B, ZL, ZR, plus, minus',()=>{const p=decodePad(pad([0,0,0,0],[0,6,7,8,9]));assert.ok(p.jump&&p.fluid&&p.fire&&p.pause&&p.switchFez);});
test('left stick drives analog speed and wall directions; right stick aim is inverted vertically',()=>{const p=decodePad(pad([.6,-.8,-.5,-.8]));assert.ok(p.move>0&&p.move<1&&p.up);assert.ok(p.aimX<0&&p.aimY>0&&p.aiming);assert.deepEqual(stick(.05,.07),[0,0]);assert.equal(decodePad(pad([0,.9,0,0])).down,true);});
test('gamepad edge detection does not repeat pause or jump; release is emitted once',()=>{const t=new PadTracker();assert.equal(t.update(pad()).jumpPressed,false);let v=t.update(pad([0,0,0,0],[0,9]));assert.ok(v.jumpPressed&&v.pausePressed);v=t.update(pad([0,0,0,0],[0,9]));assert.ok(v.jump&&!v.jumpPressed&&!v.pausePressed);v=t.update(pad());assert.equal(v.jumpReleased,true);assert.equal(t.update(pad()).jumpReleased,false);});
test('unplugging a charged controller does not accidentally release surge',()=>{const t=new PadTracker();t.update(pad([0,0,0,0],[0,6]));const v=t.update(null);assert.ok(!v.jumpReleased&&!v.fluid&&!v.connected);});
test('holding the stick away on release launches a reverse surge',()=>{const b=block(-4,-2,4,8);paint(b,'right',4,12);const p=player(.39,2);p.fluid=true;p.wall={b,face:'right'};p.charge=1;const i=decodePad(pad([.6,-.5,0,0],[6]));step(p,{...i,jumpPressed:false,jumpReleased:true},[b],1/120);assert.ok(p.vx===6.6&&p.surgeFlight>0&&p.vy>7&&p.rollDirection===1);});

test('Switch 2 USB raw HID mapping uses the actual trigger, D-pad and stick indices',()=>{
 const raw=(axes:number[],pressed:number[]):PadLike=>({...pad(axes,pressed),id:'Switch 2 Pro Controller (Vendor: 057e Product: 2069)',mapping:''});
 const p=decodePad(raw([.6,.8,0,-.5,0,.8],[0,5,6,13,14]));
 assert.ok(p.move>0&&p.up&&p.jump&&p.fluid&&p.fire&&p.pause&&p.switchFez);
 assert.ok(p.aimX<0&&p.aimY>0&&p.aiming);
 assert.equal(decodePad(raw([0,0,0,0,0,0],[10,8])).move,0);
 assert.equal(decodePad(raw([0,0,0,0,0,0],[9,11])).zoomIn,true);
 assert.equal(decodePad(raw([0,0,0,0,0,0],[8])).zoomOut,true);
});

test('L3 and R3 have separate press edges on standard and raw Switch 2 controllers',()=>{
 for(const raw of [false,true]){
  const controller=(pressed:number[])=>{
   const device=pad(raw?[0,0,0,0,0,0]:[0,0,0,0],pressed);
   return raw?{...device,id:'Switch 2 Pro Controller (Vendor: 057e Product: 2069)',mapping:''}:device;
  };
  const r3=raw?7:11,l3=raw?15:10;
  const tracker=new PadTracker();
  assert.equal(tracker.update(controller([r3])).cycleInkPressed,false);
  assert.equal(tracker.update(controller([])).cycleInkPressed,false);
  const leftClick=tracker.update(controller([l3]));
  assert.equal(leftClick.cycleInk,false);
  assert.equal(leftClick.cycleLookPressed,true);
  assert.equal(tracker.update(controller([l3])).cycleLookPressed,false);
  assert.equal(tracker.update(controller([])).cycleLookPressed,false);
  assert.equal(tracker.update(controller([l3])).cycleLookPressed,true);
  assert.equal(tracker.update(controller([r3])).cycleInkPressed,true);
  assert.equal(tracker.update(controller([r3])).cycleInkPressed,false);
  assert.equal(tracker.update(controller([])).cycleInkPressed,false);
  assert.equal(tracker.update(controller([r3])).cycleInkPressed,true);
  assert.equal(tracker.update(controller([3])).swapWeaponPressed,true);
  assert.equal(tracker.update(controller([3])).swapWeaponPressed,false);
  const resetClick=tracker.update(controller([2]));
  assert.equal(resetClick.cameraResetPressed,true);
  assert.equal(resetClick.cycleInkPressed,false);
  const up=tracker.update(controller([raw?11:12]));
  assert.ok(up.zoomIn&&!up.zoomOut&&!up.up);
  assert.ok(tracker.update(controller([raw?11:12])).zoomIn);
  const down=tracker.update(controller([raw?8:13]));
  assert.ok(down.zoomOut&&!down.zoomIn);
  const left=tracker.update(controller([raw?10:14]));
  assert.equal(left.move,0);
  assert.ok(left.dpadLeft&&!left.resetView);assert.ok(left.dpadLeftPressed);
  const right=tracker.update(controller([raw?9:15]));
  assert.equal(right.move,0);
  assert.ok(right.resetViewPressed&&!right.zoomIn&&!right.zoomOut);
  assert.equal(tracker.update(controller([raw?9:15])).resetViewPressed,false);
 }
});

test('releasing right stick immediately centers aim in the current facing direction',()=>{
 const deflected=decodePad(pad([0,0,.7,-.8]));
 assert.ok(padAimDirection(deflected,-1)[0]>0&&padAimDirection(deflected,-1)[1]>0);
 const neutral=decodePad(pad());
 assert.deepEqual(padAimDirection(neutral,-1),[-1,0]);
 assert.deepEqual(padAimDirection(neutral,1),[1,0]);
});

test('short opposite stick rebound cannot change movement after a full left or right release',()=>{
 for(const direction of [-1,1]){
  const tracker=new PadTracker();
  const at=(value:number,time:number,buttons:number[]=[])=>tracker.update(pad([value,0,0,0],buttons),time).move;
  assert.ok(at(direction,0)*direction>.9);
  assert.ok(at(direction,100)*direction>.9);
  assert.equal(at(0,108),0);
  // USB trace: a spring overshoot reached roughly 48% of the opposite range.
  assert.equal(at(-direction*.48,112),0);
  assert.equal(at(-direction*.31,116),0);
  assert.equal(at(0,120),0);
  assert.ok(at(-direction,130)*direction<-.9);
 }
});

test('sustained partial reversal and explicit reverse jump remain responsive',()=>{
 const tracker=new PadTracker();
 tracker.update(pad([-1,0,0,0]),0);
 assert.equal(tracker.update(pad([.48,0,0,0]),8).move,0);
 assert.equal(tracker.update(pad([.48,0,0,0]),24).move,0);
 assert.ok(tracker.update(pad([.48,0,0,0]),32).move>0);
 tracker.clear();
 tracker.update(pad([-1,0,0,0]),100);
 const roll=tracker.update(pad([.55,0,0,0],[0]),108);
 assert.ok(roll.jumpPressed&&roll.move>=.35);
 assert.ok(tracker.update(pad([.55,0,0,0],[0]),116).move>=.35);
});

import {preferredGamepad} from '../src/gamepad.ts';
test('a virtual pad in slot zero does not mask a connected Nintendo Pro controller',()=>{
 const virtual={...pad(),id:'Virtual gamepad'};
 const controller={...pad(),index:1};
 assert.equal(preferredGamepad([virtual,null,controller]),controller);
 assert.equal(preferredGamepad([virtual,{...controller,connected:false}]),virtual);
 assert.equal(preferredGamepad([null]),null);
});

test('shoulder travel preserves analog input on standard and raw sticks',()=>{
 const standard=decodePad(pad([0,-.6,0,0]));
 const raw=decodePad({...pad([0,.6,0,0,0,0]),mapping:'',id:'Switch 2 Pro Controller (Vendor: 057e Product: 2069)'});
 assert.ok(standard.forward>0&&standard.forward<1);
 assert.equal(raw.forward,standard.forward);
 assert.equal(decodePad(pad([0,1,0,0])).forward,-1);
 assert.equal(decodePad(pad([0,0,0,0],[12])).forward,0);
});

test('the Nintendo A face button has a press edge independent of Y and X',()=>{
 const tracker=new PadTracker();
 tracker.update(pad());
 const a=tracker.update(pad([0,0,0,0],[1]));
 assert.ok(a.faceRightPressed&&!a.cameraResetPressed&&!a.swapWeaponPressed);
 assert.equal(tracker.update(pad([0,0,0,0],[1])).faceRightPressed,false);
});

test('the Screenshot button copies a report, on the standard layout and the raw one',()=>{
 for(const layout of [pad([0,0,0,0],[17]),{...pad([0,0,0,0,0,0],[17]),mapping:'',id:'Switch 2 Pro Controller (Vendor: 057e Product: 2069)'}]){
  const tracker=new PadTracker(),first=tracker.update(layout);
  assert.ok(first.copyReportPressed&&first.activity&&!first.switchFez);
  assert.equal(tracker.update(layout).copyReportPressed,false,'held, it copies once');
 }
});
