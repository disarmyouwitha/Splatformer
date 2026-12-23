import {test} from 'node:test';
import assert from 'node:assert/strict';
import {block,paint,player} from '../src/physics.ts';
import {enemyAttention,enemyTarget,enemyBulletHits,submerged,FORGET_AFTER} from '../src/enemy.ts';

test('friendly ink conceals a fluid player and lets enemy shots pass',()=>{
 const ground=block(0,-2,10,2);
 paint(ground,'top',3,1);
 const p=player(3,0);
 p.ground=ground;
 assert.equal(enemyBulletHits(p,3,.4),true);
 p.fluid=true;
 assert.equal(submerged(p),true);
 assert.equal(enemyBulletHits(p,3,.4),false);
 paint(ground,'top',3,1,2);
 assert.equal(submerged(p),false);
 assert.equal(enemyBulletHits(p,3,.4),true);
 p.ground=null;
 assert.equal(enemyBulletHits(p,3,.4),true);
});

test('a drone never acquires an initially hidden player, remembers exposed position and forgets it',()=>{
 const ground=block(0,-2,10,2);
 paint(ground,'top',4,4);
 const p=player(3,0);
 p.ground=ground;p.fluid=true;
 const attention=enemyAttention();
 assert.equal(enemyTarget(attention,6,0,p,.1),null);
 p.fluid=false;
 assert.deepEqual(enemyTarget(attention,6,0,p,.1),{x:3,y:.5});
 p.fluid=true;p.x=5;
 assert.deepEqual(enemyTarget(attention,6,0,p,1),{x:3,y:.5});
 assert.equal(enemyTarget(attention,6,0,p,FORGET_AFTER),null);
 assert.equal(enemyTarget(attention,6,0,p,.1),null);
 p.fluid=false;
 assert.deepEqual(enemyTarget(attention,6,0,p,.1),{x:5,y:.5});
});

test('friendly wall ink also conceals, while exposed fluid form can be hit',()=>{
 const wall=block(4,0,2,10);
 paint(wall,'left',3,1);
 const p=player(3.61,3);
 p.fluid=true;p.wall={b:wall,face:'left'};
 assert.equal(submerged(p),true);
 assert.equal(enemyBulletHits(p,p.x,p.y+.2),false);
 p.surgeFlight=.1;
 assert.equal(submerged(p),false);
 assert.equal(enemyBulletHits(p,p.x,p.y+.2),true);
});
