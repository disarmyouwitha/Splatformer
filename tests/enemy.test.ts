import {test} from 'node:test';
import assert from 'node:assert/strict';
import {block,paint,player,step} from '../src/physics.ts';
import {enemyAttention,enemyTarget,enemyBulletHits,submerged,healInFriendlyInk,damageInHostileInk,HOSTILE_INK_DAMAGE_PER_SECOND,FORGET_AFTER} from '../src/enemy.ts';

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

test('enemy ink drains health while walking or in fluid form and stops immediately on leaving',()=>{
 const floor=block(0,-2,10,2);paint(floor,'top',4,4,2);
 for(const fluid of [false,true]){
  const p=player(4,0);p.ground=floor;p.fluid=fluid;
  assert.ok(damageInHostileInk(p,1));assert.equal(p.health,100-HOSTILE_INK_DAMAGE_PER_SECOND);
  p.ground=null;p.y=1;
  assert.equal(damageInHostileInk(p,1),false);assert.equal(p.health,88);
  p.ground=floor;p.y=0;paint(floor,'top',4,4);
  assert.equal(damageInHostileInk(p,1),false);
  paint(floor,'top',4,4,2);
 }
});

test('hostile wall ink damages only actual wall contact and squid armor protects against it',()=>{
 const wall=block(4,0,2,10);paint(wall,'left',3,2,2);
 const p=player(3.61,3);p.fluid=true;p.wall={b:wall,face:'left'};
 p.surgeArmor=.5;assert.equal(damageInHostileInk(p,.5),false);
 p.surgeArmor=0;assert.equal(damageInHostileInk(p,.5),true);assert.equal(p.health,94);
 p.x-=.2;assert.equal(damageInHostileInk(p,1),false);
 p.x=3.61;p.health=5;
 assert.equal(damageInHostileInk(p,1),false);
 assert.equal(p.health,5);
});

test('surface ink stops at 70 HP and leaves lower health alone',()=>{
 const floor=block(0,-2,10,2);paint(floor,'top',4,4,2);
 const p=player(4,0);p.ground=floor;
 for(let i=0;i<240;i++)damageInHostileInk(p,.1);
 assert.equal(p.health,70);
 assert.equal(damageInHostileInk(p,.1),false);
 for(const health of [69,35,1]){
  p.health=health;
  assert.equal(damageInHostileInk(p,10),false);
  assert.equal(p.health,health);
 }
 assert.equal(p.dead,false);
});

test('spawn ink gives swim speed and concealment without permanently painting the floor',()=>{
 const floor=block(0,-1,8,1,false);
 const p=player(2,0);
 p.ground=floor;
 p.spawnInk=true;
 const input={move:1,fluid:true,up:false,down:false,jump:false,jumpPressed:false,jumpReleased:false};
 for(let i=0;i<20;i++)step(p,input,[floor],1/120);
 assert.ok(submerged(p));
 assert.ok(p.vx>2.2);
 assert.ok(floor.ink.top.every(cell=>cell===0));
 p.spawnInk=false;
 assert.equal(submerged(p),false);
});
