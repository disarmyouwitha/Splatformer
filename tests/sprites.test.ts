import {test} from 'node:test';
import assert from 'node:assert/strict';
import {IllustratedMotion,labIllustration,illustratedFrames} from '../src/sprite-frames.ts';
test('illustrated run traverses eight discrete poses before repeating',()=>{
 const m=new IllustratedMotion(),seen=new Set<number>();for(let i=0;i<120;i++)seen.add(m.update(1/120,6,0,true));
 assert.deepEqual([...seen].sort(),[0,1,2,3,4,5,6,7]);assert.equal(m.update(.01,0,0,true),15);
});
test('illustrated jump chooses launch, rise, apex, descent and landing',()=>{
 const m=new IllustratedMotion();assert.equal(m.update(.02,3,8,false),9);assert.equal(m.update(.07,3,6,false),10);assert.equal(m.update(.10,3,3,false),11);
 assert.equal(m.update(.01,3,-1,false),12);assert.equal(m.update(.01,3,-5,false),13);assert.equal(m.update(.01,3,0,true),14);
 assert.equal(m.update(.1,3,0,true),8);assert.equal(m.update(.1,3,0,true),15);
});
test('render lab samples all authored jump and run poses',()=>{
 assert.equal(illustratedFrames.length,16);
 assert.deepEqual(Array.from({length:8},(_,i)=>labIllustration('jump',(i+.01)/8,0)),[8,9,10,11,12,13,14,15]);
 assert.deepEqual(Array.from({length:8},(_,i)=>labIllustration('run',(i+.01)/12,0)),[0,1,2,3,4,5,6,7]);
});
