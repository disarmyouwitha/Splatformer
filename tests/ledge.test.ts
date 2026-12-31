import test from 'node:test';
import assert from 'node:assert/strict';
import type {Course} from '../src/maps.ts';
import {player,type State} from '../src/physics.ts';
import {DEFAULT_PHYSICS} from '../src/physics-tuning.ts';
import {Room} from '../src/room.ts';
import {advanceRunner,type Moves} from '../src/runner-step.ts';

const idle:Moves={move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
/** A floor, and a ledge with a gap a squid fits through but she does not. Its underside is 0.8 m up. */
const under=(z:number,topOnly=false)=>new Room({name:'Ledge',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
 platforms:[[-10,0,20,1,'friendly',null,0,2],[0,1.8,4,1,null,null,z,2,{topOnly}]] as Course['platforms']});
const start=(room:Room,x=-3)=>{const p=player(x,0,0);p.ground=room.surfaces[0].block;return p;};
const run=(room:Room,p:State,steps:number,moves:Partial<Moves>={},tuning=DEFAULT_PHYSICS)=>{
 for(let i=0;i<steps;i++)advanceRunner(room,p,{...idle,...moves},{tuning});
};
const behind=-5,infront=5;

test('a ledge behind her is never in the way: she walks past, swims, and stands up again',()=>{
 const room=under(behind),p=start(room);
 run(room,p,85,{move:1});
 assert.ok(p.x>.5&&p.x<3.5);
 run(room,p,20,{fluid:true});assert.equal(p.fluid,true);
 run(room,p,5);
 assert.equal(p.fluid,false);assert.equal(p.z,0);
});

test('a ledge nearer the camera stops her at its edge, and a squid still fits under it',()=>{
 const room=under(infront),p=start(room);
 run(room,p,120,{move:1});
 assert.ok(Math.abs(p.x+.39)<.02,`she is at ${p.x}`);
 run(room,p,40,{move:1,fluid:true});
 assert.ok(p.x>0&&p.x<4);
 run(room,p,10);assert.equal(p.fluid,true,'there is no room to stand');
 run(room,p,120,{move:1});
 assert.ok(p.x>4);assert.equal(p.fluid,false);
});

test('with low ledges set to block at any depth, one behind her stops her too, and holds a squid down',()=>{
 const room=under(behind),p=start(room),flat={...DEFAULT_PHYSICS,flatLedges:1};
 run(room,p,120,{move:1},flat);
 assert.ok(Math.abs(p.x+.39)<.02,`she is at ${p.x}`);
 run(room,p,40,{move:1,fluid:true},flat);run(room,p,10,{},flat);
 assert.ok(p.x>0);assert.equal(p.fluid,true);
});

test('a squid under a ledge behind her bumps it when she jumps, unless Tune lets her go up in front',()=>{
 for(const jumpHitsBehind of [1,0]){
  const room=under(behind),p=start(room,2),tuning={...DEFAULT_PHYSICS,jumpHitsBehind};
  run(room,p,20,{fluid:true},tuning);
  run(room,p,1,{fluid:true,jump:true,jumpPressed:true},tuning);
  let peak=0;
  for(let i=0;i<60;i++){run(room,p,1,{fluid:true,jump:true},tuning);peak=Math.max(peak,p.y);}
  assert.equal(peak>.5,!jumpHitsBehind);
 }
});

test('after a turn leaves her behind a ledge she can walk back out',()=>{
 const room=under(infront),p=start(room,2);
 run(room,p,120,{move:-1});
 assert.ok(p.x<-1);
});
