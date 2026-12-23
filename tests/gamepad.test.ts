import test from 'node:test';
import assert from 'node:assert/strict';
import {decodePad,PadTracker,stick,padAimDirection,type PadLike} from '../src/gamepad.ts';
import {block,paint,player,step} from '../src/physics.ts';
function pad(axes=[0,0,0,0],pressed:number[]=[]):PadLike{return {index:0,id:'Nintendo Pro Controller',mapping:'standard',connected:true,axes,buttons:Array.from({length:17},(_,i)=>({pressed:pressed.includes(i),value:Number(pressed.includes(i))}))};}
test('Nintendo positional mapping: B, ZL, ZR, plus, minus',()=>{const p=decodePad(pad([0,0,0,0],[0,6,7,8,9]));assert.ok(p.jump&&p.fluid&&p.fire&&p.pause&&p.checkpoint);});
test('left stick drives analog speed and wall directions; right stick aim is inverted vertically',()=>{const p=decodePad(pad([.6,-.8,-.5,-.8]));assert.ok(p.move>0&&p.move<1&&p.up);assert.ok(p.aimX<0&&p.aimY>0&&p.aiming);assert.deepEqual(stick(.05,.07),[0,0]);assert.equal(decodePad(pad([0,.9,0,0])).down,true);});
test('gamepad edge detection does not repeat pause or jump; release is emitted once',()=>{const t=new PadTracker();assert.equal(t.update(pad()).jumpPressed,false);let v=t.update(pad([0,0,0,0],[0,9]));assert.ok(v.jumpPressed&&v.pausePressed);v=t.update(pad([0,0,0,0],[0,9]));assert.ok(v.jump&&!v.jumpPressed&&!v.pausePressed);v=t.update(pad());assert.equal(v.jumpReleased,true);assert.equal(t.update(pad()).jumpReleased,false);});
test('unplugging a charged controller does not accidentally release surge',()=>{const t=new PadTracker();t.update(pad([0,0,0,0],[0,6]));const v=t.update(null);assert.ok(!v.jumpReleased&&!v.fluid&&!v.connected);});
test('partial analog backward movement uses the standard surge',()=>{const b=block(-4,-2,4,8);paint(b,'right',4,12);const p=player(.39,2);p.fluid=true;p.wall={b,face:'right'};p.charge=1;const i=decodePad(pad([.6,-.5,0,0],[6]));step(p,{...i,jumpPressed:false,jumpReleased:true},[b],1/120);assert.ok(Math.abs(p.vx)<=2.4&&p.surgeFlight===0&&p.vy>20);});

test('Switch 2 USB raw HID mapping uses the actual trigger, D-pad and stick indices',()=>{
 const raw=(axes:number[],pressed:number[]):PadLike=>({...pad(axes,pressed),id:'Switch 2 Pro Controller (Vendor: 057e Product: 2069)',mapping:''});
 const p=decodePad(raw([.6,.8,0,-.5,0,.8],[0,5,6,13,14]));
 assert.ok(p.move>0&&p.up&&p.jump&&p.fluid&&p.fire&&p.pause&&p.checkpoint);
 assert.ok(p.aimX<0&&p.aimY>0&&p.aiming);
 assert.equal(decodePad(raw([0,0,0,0,0,0],[10,8])).move,-1);
 assert.equal(decodePad(raw([0,0,0,0,0,0],[9,11])).up,true);
 assert.equal(decodePad(raw([0,0,0,0,0,0],[8])).down,true);
});

test('releasing right stick immediately centers aim in the current facing direction',()=>{
 const deflected=decodePad(pad([0,0,.7,-.8]));
 assert.ok(padAimDirection(deflected,-1)[0]>0&&padAimDirection(deflected,-1)[1]>0);
 const neutral=decodePad(pad());
 assert.deepEqual(padAimDirection(neutral,-1),[-1,0]);
 assert.deepEqual(padAimDirection(neutral,1),[1,0]);
});
