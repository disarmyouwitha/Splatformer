import test from 'node:test';
import assert from 'node:assert/strict';
import {RifleCharge,RIFLE_CHARGE_SECONDS,rifleShot,rifleTargetDistance} from '../src/ink-rifle.ts';

test('rifle holds one charge and fires once on release',()=>{
 const charge=new RifleCharge();
 for(let i=0;i<16;i++)assert.equal(charge.update(RIFLE_CHARGE_SECONDS/8,true,true),null);
 assert.equal(charge.level,1);
 assert.equal(charge.update(1/120,false,true),1);
 assert.equal(charge.update(1/120,false,true),null);
 assert.equal(charge.level,0);
});

test('changing form cancels charge, and short shots have less reach, damage and paint',()=>{
 const charge=new RifleCharge();
 charge.update(.21,true,true);
 assert.equal(charge.update(.2,true,false),null);
 assert.equal(charge.update(.01,false,true),null);
 const short=rifleShot(.25),full=rifleShot(1);
 assert.ok(short.range<full.range&&short.damage<full.damage&&short.radius<full.radius);
});

test('rifle ray reaches multiple targets but stops at its collision range',()=>{
 const distance=(x:number,y:number)=>rifleTargetDistance(0,1,1,0,18,x,y,x+1,y+2);
 assert.equal(distance(3,0),3);
 assert.equal(distance(14,0),14);
 assert.equal(distance(21,0),null);
 assert.equal(distance(12,2),null);
 assert.equal(rifleTargetDistance(10,5,-1,0,5,6,4,7,6),3);
});
