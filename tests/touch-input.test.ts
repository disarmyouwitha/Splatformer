import test from 'node:test';
import assert from 'node:assert/strict';
import {TouchAction,touchMovement,TOUCH_HOLD_MS} from '../src/touch-input.ts';
import {JumpInput} from '../src/input.ts';

test('left thumb reaches full speed diagonally down in swim form, and releasing restores neutral',()=>{
 const swim=touchMovement(-45,45);
 assert.equal(swim.fluid,true);assert.equal(swim.move,-1);
 const reverse=touchMovement(45,45,true);
 assert.equal(reverse.fluid,true);assert.equal(reverse.move,1);
 const idle=touchMovement(0,60);
 assert.equal(idle.fluid,true);assert.equal(idle.move,0);assert.ok(idle.down);
 const runner=touchMovement(60,0,true);
 assert.equal(runner.fluid,false);assert.equal(runner.move,1);
 assert.equal(touchMovement(0,0,true).fluid,false);
});

test('quick right-thumb tap creates one jump edge while holding transitions to shooting',()=>{
 const action=new TouchAction(),jump=new JumpInput();
 action.begin('action',0,false);action.update(50,false);
 const tap=action.end(90);
 assert.ok(tap.tap);
 jump.set('touch',true);jump.set('touch',false);
 assert.deepEqual(jump.consume(),{jump:false,jumpPressed:true,jumpReleased:true});
 assert.equal(jump.consume().jumpPressed,false);
 action.begin('action',1000,false);action.update(1000+TOUCH_HOLD_MS,false);
 assert.equal(action.mode,'shoot');
 action.move(-35,-35);
 assert.ok(action.aiming&&action.aimX<0&&action.aimY>0);
 assert.equal(action.end(1300).tap,false);
});

test('stationary wall touch charges a surge, dragging intentionally switches to shooting, bomb aiming releases independently',()=>{
 const action=new TouchAction();
 action.begin('action',0,true);
 assert.equal(action.mode,'surge');
 action.move(2,2);action.update(600,true);
 assert.equal(action.mode,'surge');
 assert.equal(action.end(650).mode,'surge');
 action.begin('action',700,true);action.move(0,-50);
 assert.equal(action.mode,'shoot');assert.ok(action.aimY>0);
 action.cancel();action.begin('bomb',800,true);action.move(40,20);action.update(1000,true);
 assert.equal(action.mode,'bomb');assert.ok(action.aimX>0&&action.aimY<0);
 assert.equal(action.end(1100).mode,'bomb');
 assert.equal(action.mode,'idle');
});
