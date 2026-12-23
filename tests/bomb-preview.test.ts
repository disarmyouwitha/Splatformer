import test from 'node:test';
import assert from 'node:assert/strict';
import {BombPreview} from '../src/bomb-preview.ts';
import {launchBomb,advanceBomb,traceBomb} from '../src/bomb.ts';
import {block} from '../src/physics.ts';

test('the released bomb commits exactly the last rendered preview, even when aim changes or the line hides before a physics tick',()=>{
 const floor=block(-30,-2,100,2),blocks=[floor];
 const preview=new BombPreview();
 const low=launchBomb(2,1,.8,-.6),high=launchBomb(3,1,.6,.8);
 preview.show(high,blocks,true,()=>false);
 preview.show(low,blocks,true,()=>false);
 // The aim stick springs back on release and a display frame occurs before simulation.
 preview.hide();
 const actual=preview.takeLaunch()!;
 assert.deepEqual(actual,low);
 assert.notDeepEqual(actual,launchBomb(3,1,1,0));
 const planned=traceBomb(low,blocks);
 let exploded=false;
 for(let i=0;i<1000&&!exploded;i++)exploded=advanceBomb(actual,blocks,1/120);
 assert.ok(exploded);
 assert.deepEqual({x:actual.x,y:actual.y},planned.end);
 assert.equal(preview.takeLaunch(),null);
});

test('canceling bomb aim discards the previous launch instead of reusing it later',()=>{
 const preview=new BombPreview();
 preview.show(launchBomb(0,1,1,0),[],true,()=>false);
 preview.cancel();
 assert.equal(preview.takeLaunch(),null);
});

test('a downwards aimed bomb lands earlier and rolls while an upwards aim produces a higher arcing trajectory',()=>{
 const floor=block(-20,-2,80,2),blocks=[floor];
 const low=launchBomb(0,1,.8,-.6),high=launchBomb(0,1,.8,.6);
 const groundTime=(bomb:typeof low)=>{
  for(let i=0;i<400;i++){advanceBomb(bomb,blocks,1/120);if(bomb.landed)return bomb.age;}
  return Infinity;
 };
 assert.ok(groundTime({...low})<groundTime({...high}));
 const lowTrace=traceBomb(low,blocks),highTrace=traceBomb(high,blocks);
 assert.ok(Math.max(...highTrace.points.map(p=>p.y))>Math.max(...lowTrace.points.map(p=>p.y)));
});

test('forward momentum carries into the bomb and its displayed trajectory',()=>{
 const floor=block(-40,-2,100,2),blocks=[floor];
 const standing=launchBomb(0,1,1,0),moving=launchBomb(0,1,1,0,undefined,5);
 assert.equal(moving.vx,standing.vx+5);
 assert.equal(moving.vy,standing.vy);
 const preview=new BombPreview();
 preview.show(moving,blocks,true,()=>false);
 const released=preview.takeLaunch()!;
 assert.deepEqual(released,moving);
 assert.ok(traceBomb(released,blocks).end.x>traceBomb(standing,blocks).end.x);
 assert.equal(launchBomb(0,1,-1,0,undefined,-5).vx,-moving.vx);
});
