import {test} from 'node:test';
import assert from 'node:assert/strict';
import {block,paint,player} from '../src/physics.ts';
import {enemyAttention,enemyTarget,enemyBulletHits,submerged,healInFriendlyInk,FORGET_AFTER} from '../src/enemy.ts';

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

test('friendly ink heals while fully submerged, caps at 100, and hostile ink does not heal',()=>{
 const floor=block(0,-2,10,2);paint(floor,'top',4,5);
 const p=player(4,0);p.ground=floor;p.health=25;
 healInFriendlyInk(p,1);assert.equal(p.health,25);
 p.fluid=true;healInFriendlyInk(p,1);assert.equal(p.health,55);
 paint(floor,'top',4,1,2);healInFriendlyInk(p,1);assert.equal(p.health,55);
 paint(floor,'top',4,1,1);healInFriendlyInk(p,2);assert.equal(p.health,100);
 p.health=40;p.dead=true;healInFriendlyInk(p,1);assert.equal(p.health,40);
});

test('healing works on friendly wall ink while genuinely attached',()=>{
 const wall=block(4,0,2,8);paint(wall,'left',3,1);
 const p=player(3.61,3);p.fluid=true;p.wall={b:wall,face:'left'};p.health=50;
 healInFriendlyInk(p,.5);assert.equal(p.health,65);
 p.x-=.2;healInFriendlyInk(p,1);assert.equal(p.health,65);
});
