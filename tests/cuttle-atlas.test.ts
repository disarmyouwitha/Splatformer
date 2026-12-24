import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CUTTLE_GAME_SCALE,cuttleFrame,cuttleMuzzle,cuttleRoll,type CuttleFrame} from '../src/cuttle-atlas.ts';
import {atlasRows} from '../src/inkling-motion.ts';

test('MToon sprites contain all gameplay animation states',()=>{
 for(const style of ['mtoon'] as const){
  const frames:CuttleFrame[]=[];
  for(const row of Object.keys(atlasRows) as (keyof typeof atlasRows)[])
   atlasRows[row].forEach((_,index)=>frames.push({row,index}));
  for(let index=0;index<8;index++)for(const row of ['roll','run','runshoot','launch'] as const)frames.push({row,index});
  for(let index=0;index<6;index++)frames.push({row:'bomb',index});
  for(const frame of frames){
   const pose=cuttleFrame(style,frame);
   assert.ok(pose.rect.every(Number.isFinite));
   if(frame.row!=='idle')assert.notEqual(pose.key,'idle-0');
   assert.ok(pose.size.every(size=>size>0));
  }
 }
});

test('rendered weapon uses a measured muzzle and mirrors with facing',()=>{
 for(const style of ['mtoon'] as const){
  const pose={row:'walkshoot',index:4} as const;
  const right=cuttleMuzzle(style,pose,1),left=cuttleMuzzle(style,pose,-1);
  assert.ok(right.x>.35&&right.y>.65);
  assert.deepEqual(left,{x:-right.x,y:right.y});
  assert.deepEqual(cuttleMuzzle(style,pose,-1,CUTTLE_GAME_SCALE),{x:left.x*CUTTLE_GAME_SCALE,y:left.y*CUTTLE_GAME_SCALE});
  assert.equal(new Set(Array.from({length:8},(_,i)=>cuttleRoll(i/10).index)).size,8);
 }
});
