import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cuttleFrame,cuttleMuzzle,cuttleRoll,type CuttleFrame} from '../src/cuttle-atlas.ts';
import {atlasRows} from '../src/inkling-motion.ts';

test('both model render styles contain all gameplay animation states',()=>{
 for(const style of ['soft','mtoon'] as const){
  const frames:CuttleFrame[]=[];
  for(const row of Object.keys(atlasRows) as (keyof typeof atlasRows)[])
   atlasRows[row].forEach((_,index)=>frames.push({row,index}));
  for(let index=0;index<8;index++)frames.push({row:'roll',index});
  for(let index=0;index<6;index++)frames.push({row:'bomb',index});
  for(const frame of frames){
   const pose=cuttleFrame(style,frame);
   assert.ok(pose.rect.every(Number.isFinite));
   assert.ok(pose.size.every(size=>size>0));
  }
 }
});

test('rendered weapon uses a measured muzzle and mirrors with facing',()=>{
 for(const style of ['soft','mtoon'] as const){
  const pose={row:'walkshoot',index:4} as const;
  const right=cuttleMuzzle(style,pose,1),left=cuttleMuzzle(style,pose,-1);
  assert.ok(right.x>.35&&right.y>.65);
  assert.deepEqual(left,{x:-right.x,y:right.y});
  assert.equal(new Set(Array.from({length:8},(_,i)=>cuttleRoll(i/10).index)).size,8);
 }
});
