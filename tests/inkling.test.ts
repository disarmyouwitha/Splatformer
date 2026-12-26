import {test} from 'node:test';
import assert from 'node:assert/strict';
import {atlasRows,InklingMotion,inklingLabFrame} from '../src/inkling-motion.ts';
test('complete source rectangles fit within the original 835 x 673 atlas',()=>{
 assert.equal(Object.values(atlasRows).flat().length,50);
 for(const row of Object.values(atlasRows))for(const f of row){assert.ok(f.w>0&&f.h>0&&f.x>=0&&f.y>=0&&f.x+f.w<=835&&f.y+f.h<=673);}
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
