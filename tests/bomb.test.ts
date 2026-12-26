import test from 'node:test';
import assert from 'node:assert/strict';
import {bombSupport,flatBombAngle} from '../src/bomb-shape.ts';
import {block,sample} from '../src/physics.ts';
import {advanceBomb,blastDamage,launchBomb,paintBlast,traceBomb,blastReachesDeckMark,LETHAL_RADIUS,BLAST_RADIUS,BOMB_PREVIEW_MAX_POINTS} from '../src/bomb.ts';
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
 assert.equal(launchBomb(0,1,1,0).vx,7);
 assert.ok(peak>1.2&&bomb.landed&&exploded);
 assert.ok(bomb.x>landX+.5&&bomb.age>1.5);
});
test('a hard landing rebounds, tumbles and settles onto the deck',()=>{
 const floor=block(-10,-2,40,2);
 const bomb=launchBomb(0,1,1,.3,{bombThrowSpeed:7,bombFuse:3});
 let bounced=false,supported=false,firstRoll=0;
 for(let i=0;i<420;i++){
  const wasSupported=supported;
  advanceBomb(bomb,[floor],1/120);
  bounced ||= bomb.landed&&bomb.vy>0;
  supported ||= bomb.onSurface;
  if(!wasSupported&&supported)firstRoll=bomb.roll;
 }
 assert.ok(bounced&&supported&&bomb.onSurface);
 assert.ok(Math.abs(bomb.roll-firstRoll)>1);
 assert.ok(Math.abs(bomb.spin)<.05&&Math.abs(bomb.vx)<.07);
 assert.equal(bomb.roll,flatBombAngle(bomb.roll));
 assert.notEqual(bombSupport(0).height,bombSupport(Math.PI).height);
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
test('campaign courses have three grounded checkpoints and valid enemy objectives',()=>{
 assert.equal(courses.filter(course=>!course.square).length,8);
 for(const course of courses){
  const blocks=courseBlocks(course);
  if(!course.square)assert.equal(course.puzzles.length,3);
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


test('the marked deck accepts a bomb reaching its visible target strip from either side',()=>{
 const deck=block(72,8,15,2);
 assert.ok(blastReachesDeckMark(deck,7,79,10));
 assert.ok(blastReachesDeckMark(deck,7,79+4.2,10));
 assert.ok(blastReachesDeckMark(deck,7,79-4.2,10));
 assert.ok(!blastReachesDeckMark(deck,7,79+4.6,10));
 assert.ok(!blastReachesDeckMark(deck,7,79,14));
});

test('projected bomb arc uses the live physics and includes its roll to detonation',()=>{
 const floor=block(-5,-2,40,2);const initial=launchBomb(0,1,1,0);
 const live={...initial};
 const preview=traceBomb(initial,[floor]);
 let detonated=false;
 for(let i=0;i<400&&!detonated;i++)detonated=advanceBomb(live,[floor],1/120);
 assert.ok(detonated&&live.landed);
 assert.deepEqual(preview.end,{x:live.x,y:live.y});
 assert.equal(initial.age,0);
 assert.ok(preview.points.some(p=>p.y>initial.y));
 const direct=traceBomb(initial,[floor],b=>b.x>2);
 assert.ok(direct.end.x<preview.end.x);
});

test('bomb throw velocity scales the arc, and a long fuse fully runs after landing',()=>{
 const floor=block(-100,-2,200,2);
 const initial=launchBomb(0,1,.8,.6,{bombThrowSpeed:22,bombFuse:4});
 const standard=launchBomb(0,1,.8,.6,{bombThrowSpeed:11,bombFuse:1.1});
 assert.equal(initial.vx,standard.vx*2);
 assert.equal(initial.vy,standard.vy*2);
 const live={...initial};
 let landedAt=0,detonated=false;
 for(let i=0;i<1400&&!detonated;i++){
  const wasLanded=live.landed;
  detonated=advanceBomb(live,[floor],1/120);
  if(!wasLanded&&live.landed)landedAt=live.age;
 }
 assert.ok(detonated&&landedAt>0);
 assert.ok(Math.abs(live.age-landedAt-4)<.02);
 const preview=traceBomb(initial,[floor]);
 assert.deepEqual(preview.end,{x:live.x,y:live.y});
 assert.ok(preview.points.length<=BOMB_PREVIEW_MAX_POINTS);
});

test('a zero-length fuse waits for ground contact before detonation',()=>{
 const floor=block(-10,-2,30,2);
 const bomb=launchBomb(0,1,1,0,{bombThrowSpeed:7,bombFuse:0});
 let detonated=advanceBomb(bomb,[floor],1/120);
 assert.equal(detonated,false);
 for(let i=0;i<300&&!detonated;i++)detonated=advanceBomb(bomb,[floor],1/120);
 assert.ok(detonated&&bomb.landed);
});

test('both ink colors paint the exposed deck but never the underside or a seam through solid floor',()=>{
 for(const owner of [1,2]){
  const a=block(0,-2,4,2),b=block(4,-2,4,2);
  const changed=paintBlast([a,b],4,0,3.3,owner);
  assert.equal(changed.length,2);
  assert.equal(sample(a,'top',3),owner);assert.equal(sample(b,'top',1),owner);
  assert.ok(a.ink.bottom.every(c=>c===0)&&b.ink.bottom.every(c=>c===0));
  assert.ok(a.ink.right.every(c=>c===0)&&b.ink.left.every(c=>c===0));
  assert.ok(!blastReachesDeckMark(a,2,2,-2.1,3.3,[a,b]));
 }
});

test('a solid wall blocks blast paint on the far side, but its own exposed face and an exposed underside can be painted',()=>{
 const wall=block(4,0,1,4),deck=block(5,-1,4,1);
 paintBlast([wall,deck],3,1,3.3,2);
 assert.equal(sample(wall,'left',1),2);
 assert.ok(deck.ink.top.every(c=>c===0));
 const floating=block(0,3,8,2);
 paintBlast([floating],4,2.5,3.3,1);
 assert.equal(sample(floating,'bottom',4),1);
 assert.ok(floating.ink.top.every(c=>c===0));
});
