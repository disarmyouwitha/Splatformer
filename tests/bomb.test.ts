import test from 'node:test';
import assert from 'node:assert/strict';
import {block,sample} from '../src/physics.ts';
import {advanceBomb,blastDamage,launchBomb,paintBlast,LETHAL_RADIUS,BLAST_RADIUS} from '../src/bomb.ts';
import {courses,courseBlocks} from '../src/maps.ts';
import {decodePad,PadTracker,type PadLike} from '../src/gamepad.ts';

test('bomb arcs, rolls on landing, then detonates after its fuse',()=>{
 const floor=block(-5,-2,40,2);
 const bomb=launchBomb(0,1,1,0);
 let peak=bomb.y,landX=0,exploded=false;
 for(let i=0;i<400;i++){
  const wasLanded=bomb.landed;
  exploded=advanceBomb(bomb,[floor],1/120);
  peak=Math.max(peak,bomb.y);
  if(!wasLanded&&bomb.landed)landX=bomb.x;
  if(exploded)break;
 }
 assert.ok(peak>1.5&&bomb.landed&&exploded);
 assert.ok(bomb.x>landX+.5&&bomb.age>1.5);
});
test('blast kills ordinary enemies at its center, damages those near the edge, paints nearby faces',()=>{
 assert.equal(blastDamage(0,8),8);
 assert.equal(blastDamage(0,42,true),9);
 assert.ok(blastDamage(LETHAL_RADIUS+.1,8)>0&&blastDamage(LETHAL_RADIUS+.1,8)<8);
 assert.equal(blastDamage(BLAST_RADIUS+.1,8),0);
 const platform=block(0,-2,10,2),wall=block(7,0,2,7);
 const changed=paintBlast([platform,wall],6,0);
 assert.equal(changed.length,2);
 assert.equal(sample(platform,'top',6),1);
 assert.equal(sample(platform,'top',0),0);
 assert.equal(sample(wall,'left',1),1);
});
test('R shoulder is independent of ZR and generates one bomb press per hold',()=>{
 const pad=(raw:boolean,held:boolean):PadLike=>({index:0,id:raw?'Vendor: 057e Product: 2069':'Standard',mapping:raw?'':'standard',connected:true,axes:[0,0,0,0,0,0],buttons:Array.from({length:17},(_,i)=>({pressed:held&&i===(raw?4:5),value:held&&i===(raw?4:5)?1:0}))});
 for(const raw of [false,true]){
  const tracker=new PadTracker();
  assert.ok(decodePad(pad(raw,true)).bomb&&!decodePad(pad(raw,true)).fire);
  assert.ok(tracker.update(pad(raw,true)).bombPressed);
  assert.ok(!tracker.update(pad(raw,true)).bombPressed);
  tracker.update(pad(raw,false));
  assert.ok(tracker.update(pad(raw,true)).bombPressed);
 }
});
test('all four courses have three grounded checkpoints and valid enemy objectives',()=>{
 assert.equal(courses.length,4);
 for(const course of courses){
  const blocks=courseBlocks(course);
  assert.equal(course.puzzles.length,3);
  for(const goal of [course.start,...course.puzzles]){
   assert.ok(blocks.some(b=>goal.x>b.x&&goal.x<b.x+b.w&&goal.y===b.y+b.h),course.name+' checkpoint '+goal.x);
  }
  for(const e of course.enemies)assert.ok(blocks.some(b=>e.x-(e.range??0)>=b.x&&e.x+(e.range??0)<=b.x+b.w&&e.y===b.y+b.h),course.name+' enemy '+e.x);
  for(const puzzle of course.puzzles){
   if(puzzle.guard!==undefined)assert.ok(course.enemies[puzzle.guard]);
   if(puzzle.ink)assert.ok(blocks[puzzle.ink.block].ink.top.length>puzzle.ink.at/.4);
  }
 }
});
