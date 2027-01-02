import test from 'node:test';
import assert from 'node:assert/strict';
import type {Course} from '../src/maps.ts';
import {player,type State} from '../src/physics.ts';
import {DEFAULT_PHYSICS} from '../src/physics-tuning.ts';
import {Room} from '../src/room.ts';
import {advanceRunner,type Moves} from '../src/runner-step.ts';

const idle:Moves={move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
/** A floor, and a ledge with a gap a squid fits through but she does not. Its underside is 0.8 m up, 1 m below its top. */
const under=(z:number,topOnly=false,top=1.8)=>new Room({name:'Ledge',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
 platforms:[[-10,0,20,1,'friendly',null,0,2],[0,top,4,1,null,null,z,2,{topOnly}]] as Course['platforms']});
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

test('a ledge in her lane stops her at its edge, and a squid still fits under it',()=>{
 const room=under(0,false,1.5),p=start(room);
 run(room,p,120,{move:1});
 assert.ok(Math.abs(p.x+.39)<.02,`she is at ${p.x}`);
 run(room,p,40,{move:1,fluid:true});
 assert.ok(p.x>0&&p.x<4);
 const from=p.x,out=from<2?-.39:4.39;
 run(room,p,5);assert.equal(p.fluid,true,'there is no room to stand until she is out');
 run(room,p,120);assert.equal(p.fluid,false);assert.equal(p.y,0);
 assert.ok(Math.abs(p.x-out)<.06,`pushed from ${from} to ${p.x}`);
});

test('a ceiling pushes her out to the closest side, and never through a wall or off the platform',()=>{
 const course=(ledge:number[],...more:unknown[])=>new Room({name:'Under',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
  platforms:[[-10,0,20,1,null,null,0,2],[ledge[0],1.8,ledge[1],1,null,null,0,2],...more] as unknown as Course['platforms']});
 for(const fezDepth of [0,1]){
  const tuning={...DEFAULT_PHYSICS,fezDepth};
  const letGo=(room:Room,x:number,y=0,ground=0,moves:Partial<Moves>={})=>{
   const p=player(x,y,0);p.ground=room.surfaces[ground].block;
   run(room,p,10,{fluid:true},tuning);assert.equal(p.fluid,true);run(room,p,200,moves,tuning);return p;
  };
  const ends=(p:State,x:number,name:string)=>assert.ok(!p.fluid&&Math.abs(p.x-x)<.06,`${name}, FEZ depth ${fezDepth}: ${p.x}, squid ${p.fluid}`);
  ends(letGo(course([0,4]),1),-.39,'left');ends(letGo(course([0,4]),3),4.39,'right');
  ends(letGo(course([0,2],[2,1.8,2,1,null,null,0,2]),1.9),-.39,'two blocks in a row count as one');
  ends(letGo(course([0,4],[-2,3,2,3,null,null,0,2]),1),4.39,'a wall on the closest side');
  // A dead end with walls both ways: she stays a squid.
  const shut=letGo(course([0,4],[-2,3,2,3,null,null,0,2],[4,3,2,3,null,null,0,2]),1);assert.ok(shut.fluid&&Math.abs(shut.x-1)<.06);
  // On a narrow wall under a long pipe there is no way out on it. She drops in front of a top-only wall, as with Down + jump, which
  // never goes down through a full one. On that she stays a squid, and is not pushed off the edge.
  for(const topOnly of [true,undefined]){
   const pipe=new Room({name:'Pipe',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
   platforms:[[-10,0,20,1,null,null,0,6],[-2,4,4,4,null,null,0,2,{topOnly}],[-10,5.8,20,1,null,null,0,2]] as Course['platforms']});
   const fell=letGo(pipe,1,4,1);assert.ok(fell.fluid===!topOnly&&fell.y===(topOnly?0:4)&&Math.abs(fell.x-1)<.06,`${fell.x}, ${fell.y}`);
  }
  // The same over a pit, and with a floor beside it. A ceiling that ends before the platform does still pushes her out.
  const over=(...floors:unknown[])=>new Room({name:'Pit',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
   platforms:[[-2,4,4,1,null,null,0,2],[-10,5.8,20,1,null,null,0,2],...floors] as unknown as Course['platforms']});
  const held=letGo(over(),1,4);assert.ok(held.fluid&&held.y===4&&Math.abs(held.x-1)<.06,`${held.x}, ${held.y}`);
  const beside=letGo(over([-8,0,6,1,null,null,0,2]),1,4);assert.ok(beside.fluid&&beside.y===4&&Math.abs(beside.x-1)<.06,`${beside.x}, ${beside.y}`);
 }
});

test('she walks in behind a ledge that only covers her head, stands there, and cannot jump up behind it',()=>{
 const room=under(infront),p=start(room);
 run(room,p,85,{move:1});
 assert.ok(p.x>.5&&p.x<3.5,`she is at ${p.x}`);assert.equal(p.z,0);
 run(room,p,20,{fluid:true});run(room,p,5);
 assert.equal(p.fluid,false);assert.equal(p.emergeForeground,false,'she is drawn behind it');
 run(room,p,1,{jump:true,jumpPressed:true});
 for(let i=0;i<40;i++){run(room,p,1,{jump:true});assert.ok(p.y<.05);}
 run(room,p,200,{move:1});assert.ok(p.x>4);
});

const fez={...DEFAULT_PHYSICS,fezDepth:1};
test('with FEZ depth, a ledge behind her stops her too, and pushes her out when she lets go of squid form',()=>{
 const room=under(behind),p=start(room);
 run(room,p,120,{move:1},fez);
 assert.ok(Math.abs(p.x+.39)<.02,`she is at ${p.x}`);
 run(room,p,40,{move:1,fluid:true},fez);assert.ok(p.x>0&&p.x<4);
 run(room,p,200,{},fez);assert.equal(p.fluid,false);assert.ok(Math.abs(p.x+.39)<.06||Math.abs(p.x-4.39)<.06,`she is at ${p.x}`);
});

test('a squid under a ledge behind her goes up in front of it, and bumps it with FEZ depth',()=>{
 for(const fezDepth of [1,0]){
  const room=under(behind),p=start(room,2),tuning={...DEFAULT_PHYSICS,fezDepth};
  run(room,p,20,{fluid:true},tuning);
  run(room,p,1,{fluid:true,jump:true,jumpPressed:true},tuning);
  let peak=0;
  for(let i=0;i<60;i++){run(room,p,1,{fluid:true,jump:true},tuning);peak=Math.max(peak,p.y);}
  assert.equal(peak>.5,!fezDepth);
 }
});

test('with FEZ depth she cannot jump in under a ledge behind her, or drop from it to stand there',()=>{
 for(const [tuning,gets] of [[DEFAULT_PHYSICS,true],[fez,false]] as const){
  const room=under(behind),p=start(room,-2.2);let inside=false;
  run(room,p,5,{},tuning);
  for(let i=0;i<240;i++){
   run(room,p,1,{move:1,jump:i%60<20,jumpPressed:i%60===0},tuning);
   inside||=!!p.ground&&p.y<.1&&p.x>.1&&p.x<3.9&&!p.fluid;
  }
  assert.equal(inside||p.x>4,gets,`she is at ${p.x}`);
  const top=player(2,1.8,behind);top.ground=room.surfaces[1].block;
  run(room,top,1,{down:true,drop:true,jump:true,jumpPressed:true},tuning);run(room,top,120,{},tuning);
  assert.equal(top.y===0,gets);
 }
});

test('with FEZ depth a tower behind her stops her, unless it is top-only or background',()=>{
 for(const [tuning,settings,coat,passes] of [[DEFAULT_PHYSICS,{},null,true],[fez,{},null,false],[fez,{topOnly:true},null,true],
  [fez,{},'background',true]] as const){
  const room=new Room({name:'Tower',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
   platforms:[[-10,0,20,1,null,null,0,20],[0,6,4,6,coat,null,-6,2,settings]]}),p=start(room);
  run(room,p,200,{move:1},tuning);
  assert.equal(p.x>4.5,passes,`she is at ${p.x}`);
 }
});

test('after a turn leaves her behind a ledge she can walk back out',()=>{
 const room=under(infront),p=start(room,2);
 run(room,p,120,{move:-1});
 assert.ok(p.x<-1);
});
