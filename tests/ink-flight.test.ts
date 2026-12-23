import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advanceInk,INK_SPEED,INK_STRAIGHT_TIME,INK_BRAKE_TIME,INK_DRIP_RADIUS,INK_DRIP_SPACING,INK_LIFETIME} from '../src/ink-flight.ts';
import {block,hitBlock,paint,sample} from '../src/physics.ts';

test('ink travels straight, slows, and paints the floor in front of the shooter',()=>{
 const floor=block(-2,-2,22,2);
 const shot={x:0,y:.73,vx:INK_SPEED,vy:0,age:0};
 const dt=1/120;
 for(let i=0;i<15;i++)Object.assign(shot,advanceInk(shot,dt));
 assert.equal(shot.y,.73);
 assert.equal(shot.vx,INK_SPEED);
 let impact;
 while(shot.age<INK_LIFETIME&&!impact){
  const next=advanceInk(shot,dt);
  impact=hitBlock([floor],shot.x,shot.y,next.x,next.y);
  Object.assign(shot,next);
 }
 assert.ok(impact);
 assert.equal(impact.face,'top');
 assert.ok(impact.x>4&&impact.x<12);
 assert.ok(shot.vx<INK_SPEED&&shot.vy<0);
 paint(impact.b,impact.face,impact.at,1.05);
 assert.equal(sample(floor,'top',impact.at),1);
});

test('shed droplets immediately fall and their paint footprints overlap',()=>{
 const floor=block(-2,-2,22,2);
 const shot={x:.3,y:.73,vx:0,vy:0,age:0};
 const dt=1/120;
 const next=advanceInk(shot,dt,true);
 assert.ok(next.y<shot.y);
 assert.ok(INK_DRIP_SPACING<2*INK_DRIP_RADIUS);
});


test('the ink jet brakes more strongly before transitioning to the falling phase',()=>{
 const shot={x:0,y:1,vx:INK_SPEED,vy:0,age:INK_STRAIGHT_TIME};
 const dt=.05;
 const start=shot.vx;
 advanceInk(shot,dt);
 const brakeRatio=shot.vx/start;
 shot.age=INK_STRAIGHT_TIME+INK_BRAKE_TIME;
 const afterBrake=shot.vx;
 advanceInk(shot,dt);
 const freeRatio=shot.vx/afterBrake;
 assert.ok(brakeRatio<freeRatio);
 assert.ok(shot.vy<0);
});
