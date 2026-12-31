import test from 'node:test';
import assert from 'node:assert/strict';
import {block,player,type State} from '../src/physics.ts';
import {heldWeapon,stepWeapon,weaponMuzzle,type HeldWeapon} from '../src/weapon-pose.ts';

const floor=(owner:number)=>{const b=block(-50,-1,100,1);b.ink.top.fill(owner);return b;};
const hold=(p:State,degrees:number,steps=120,raised=true,w:HeldWeapon=heldWeapon())=>{
 const angle=degrees*Math.PI/180;
 for(let i=0;i<steps;i++)stepWeapon(w,p,{facing:1,aimX:Math.cos(angle),aimY:Math.sin(angle),raised},1/120);
 return {w,at:weaponMuzzle(w,'blaster')};
};
const standing=(owner=0)=>{const p=player();p.ground=floor(owner);return p;};

test('the weapon turns to the aim, and its muzzle goes with it',()=>{
 for(const degrees of [-60,-30,0,30,60]){
  const {w}=hold(standing(),degrees);
  assert.ok(Math.abs(w.pitch*180/Math.PI-degrees)<.01);
 }
 const heights=[-60,-30,0,30,60].map(degrees=>hold(standing(),degrees).at.y);
 assert.deepEqual(heights,heights.slice().sort((a,b)=>a-b));
 // It takes a moment to come up, so a snap shot leaves from where the barrel really is.
 const {w}=hold(standing(),60,3);
 assert.ok(w.pitch>.3&&w.pitch<.8);
});

test('her stance moves the muzzle: it bobs as she runs, and sinks in enemy ink',()=>{
 const run=standing();run.vx=6.4;run.stride=true;
 const w=heldWeapon(),heights=Array.from({length:120},()=>hold(run,0,1,true,w).at.y).slice(60);
 assert.ok(Math.max(...heights)-Math.min(...heights)>.12);
 assert.ok(hold(standing(2),0).at.y<hold(standing(),0).at.y-.09);
 const rising=player(),falling=player();rising.vy=6;falling.vy=-7;
 assert.ok(hold(falling,0).at.y>hold(rising,0).at.y);
});

test('firing straight down starts beneath her',()=>{
 const {at}=hold(standing(),-90);
 assert.ok(Math.abs(at.x)<.01);assert.ok(at.y>=.31&&at.y<.4);
});
