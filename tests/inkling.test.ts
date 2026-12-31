import {rows} from '../src/sprite-frames.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {InklingMotion,inklingLabFrame} from '../src/inkling-motion.ts';
test('every animation frame has a picture inside the FriendAlias sheet, and a barrel',()=>{
 const counts={idle:10,walk:8,squid:8,shoot:5,walkshoot:8,jump:6,fall:2,land:3};
 for(const [row,{frames,barrel}] of Object.entries(rows)){
  assert.equal(frames.length,counts[row as keyof typeof counts],row);
  assert.equal(barrel.length,frames.length,row);
  for(const [left,top,right,bottom] of frames)assert.ok(left>=0&&top>=0&&right>left&&bottom>top&&right<=835&&bottom<=673,row);
 }
});
test('selects idle, walk, shoot and run-and-shoot states',()=>{
 const m=new InklingMotion();assert.equal(m.update(.01,0,0,true,false,false).row,'idle');assert.equal(m.update(.01,5,0,true,false,false).row,'walk');assert.equal(m.update(.01,5,0,true,true,false).row,'walkshoot');assert.equal(m.update(.01,0,0,true,true,false).row,'shoot');
});
test('jump fall landing and entering squid use artist animation rows',()=>{
 const m=new InklingMotion();assert.equal(m.update(.01,0,5,false,false,false).row,'jump');assert.equal(m.update(.01,0,-3,false,false,false).row,'fall');assert.equal(m.update(.01,0,0,true,false,false).row,'land');assert.deepEqual(m.update(.01,2,0,true,false,true),{row:'squid',index:0});for(let i=0;i<10;i++)m.update(.05,2,0,true,false,true);assert.ok(m.update(.01,2,0,true,false,true).index>=4);
});
test('lab exposes all guest animation names',()=>{
 assert.equal(inklingLabFrame('runshoot',.3,0).row,'walkshoot');assert.equal(inklingLabFrame('squid',.3,0).row,'squid');assert.equal(inklingLabFrame('jump',.7,0).row,'fall');assert.equal(inklingLabFrame('jump',.9,0).row,'land');
});

test('a moving landing enters the running cycle immediately, even at low speed',()=>{
 const motion=new InklingMotion();
 motion.update(.01,.1,7,false,false,false);
 assert.equal(motion.update(.01,.1,0,true,false,false,true).row,'walk');
 motion.update(.01,1,-4,false,true,false);
 assert.equal(motion.update(.01,0,0,true,true,false,true).row,'walkshoot');
});

test('momentum alone carries a squid roll landing into a moving pose',()=>{
 const motion=new InklingMotion();
 motion.update(.01,6.6,-2,false,false,false);
 assert.equal(motion.update(.01,6.6,0,true,false,false).row,'walk');
 motion.update(.01,-6.6,-2,false,true,false);
 assert.equal(motion.update(.01,-6.6,0,true,true,false).row,'walkshoot');
});
