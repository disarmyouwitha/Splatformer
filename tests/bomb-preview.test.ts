import test from 'node:test';
import assert from 'node:assert/strict';
import {launchBomb,advanceBomb,traceBomb} from '../src/bomb.ts';
import {block} from '../src/physics.ts';

test('a bomb goes off exactly where its line ends',()=>{
 const blocks=[block(-30,-2,100,2)],thrown=launchBomb(2,1,.8,-.6),planned=traceBomb(thrown,blocks),bomb={...thrown};
 let exploded=false;
 for(let i=0;i<1000&&!exploded;i++)exploded=advanceBomb(bomb,blocks,1/120);
 assert.ok(exploded);
 assert.deepEqual({x:bomb.x,y:bomb.y},planned.end);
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
 assert.ok(traceBomb(moving,blocks).end.x>traceBomb(standing,blocks).end.x);
 assert.equal(launchBomb(0,1,-1,0,undefined,-5).vx,-moving.vx);
});
