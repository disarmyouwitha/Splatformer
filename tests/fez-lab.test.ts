import test from 'node:test';
import assert from 'node:assert/strict';
import {courseProblem} from '../src/level-data.ts';
import {courses} from '../src/maps.ts';
import {exitReady,onLaunchPad,placePlayer,room,setLevel} from '../src/sim/level.ts';
import {game,p,tuning} from '../src/sim/state.ts';
import {simulate} from '../src/sim/step.ts';
import {turnRoom} from '../src/sim/turn.ts';
import type {Moves} from '../src/runner-step.ts';

const lab=courses.find(course=>course.name==='FEZ LAB')!;
const still:Moves={move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
const go=(steps:number,moves:Partial<Moves>={})=>{
 for(let i=0;i<steps;i++)simulate({stick:null,firing:false,bombHeld:false,bombReleased:false,moves:{...still,...moves}});
};
const hop=(moves:Partial<Moves>={})=>{go(1,{...moves,jump:true,jumpPressed:true});go(50,{...moves,jump:true});go(1,{...moves,jumpReleased:true});};
/** Rooms count x from the middle of their first block. The numbers here are the ones in the level file. */
const middle=lab.platforms[0][0]+lab.platforms[0][2]/2,x=()=>p.x+middle;
const open=()=>{setLevel(lab);game.enemies=[];game.checkpoint=0;game.elapsed=0;};
const at=(x:number,y:number,z:number)=>{placePlayer(x-middle,y+.02,z);go(20);};
/** Each station, played with FEZ depth off and on. */
const both=(play:(fez:boolean)=>void)=>{
 for(const fezDepth of [0,1]){tuning.fezDepth=fezDepth;open();play(!!fezDepth);}
 tuning.fezDepth=0;
};

test('the FEZ lab is a valid level',()=>assert.equal(courseProblem(lab),null));

test('every checkpoint counts, and the exit opens after the last one',()=>both(()=>{
 for(const [i,goal] of lab.puzzles.entries()){
  at(goal.x,goal.y,goal.z!);
  assert.equal(game.checkpoint,Math.min(i+1,lab.puzzles.length-1),goal.name);
 }
 assert.ok(exitReady()&&onLaunchPad());
}));

test('station 1: a low ledge behind her stops her only with FEZ depth, and she can swim under',()=>both(fez=>{
 at(-22.5,0,0);go(120,{move:1});
 if(fez)assert.ok(Math.abs(x()+20.39)<.02,`she is at ${x()}`);else assert.ok(x()>-17);
 go(120,{move:1,fluid:true});assert.ok(x()>-15.5);
}));

test('station 2: the climb passes the ledge only without FEZ depth, and the step leads up either way',()=>both(fez=>{
 at(-7,0,0);go(60,{move:1,fluid:true});
 let peak=0;for(let i=0;i<240;i++){go(1,{move:1,fluid:true,up:true,climbUp:true});peak=Math.max(peak,p.y);}
 if(fez)assert.ok(peak<2);else assert.ok(p.y>=5&&x()>-6,`she is at ${x()}, ${p.y}`);
 at(-11,2,0);go(8,{move:1});hop({move:1});go(40,{move:1});
 assert.equal(p.y,3);
 for(let i=0;i<200&&p.y<5;i++)go(1,{move:1,fluid:true,up:true,climbUp:true});
 assert.ok(p.y>=5,`she is at ${x()}, ${p.y}`);
}));

test('station 3: she can drop off the ledge to stand under it only without FEZ depth, and a squid always can',()=>both(fez=>{
 at(3,5,2.6);go(60,{move:.5});go(60);
 assert.equal(p.y,4,`she is at ${x()}`);
 go(1,{down:true,drop:true,jump:true,jumpPressed:true});go(90);
 assert.equal(p.y,fez?4:2);
 if(!fez)return;
 go(5,{fluid:true});go(1,{fluid:true,down:true,drop:true,jump:true,jumpPressed:true});go(90,{fluid:true});
 assert.equal(p.y,2);
}));

test('station 4: the crate at the back blocks her only with FEZ depth, and she can jump it',()=>both(fez=>{
 at(15,1,2);go(120,{move:1});
 if(!fez){assert.ok(x()>19.5);return;}
 assert.ok(x()<18,`she is at ${x()}`);
 hop({move:1});go(60,{move:1});assert.ok(x()>19,`she is at ${x()}, ${p.y}`);
}));

test('station 5: a ledge nearer the camera that only covers her head stops her only with FEZ depth',()=>both(fez=>{
 at(25,0,0);go(120,{move:1});
 if(!fez){assert.ok(x()>29.5&&!p.fluid,`she is at ${x()}`);return;}
 assert.ok(Math.abs(x()-26.61)<.02,`she is at ${x()}`);
 go(120,{move:1,fluid:true});assert.ok(x()>29.5);
}));

test('with FEZ depth, a turn that leaves no room to stand under a ledge makes her a squid until she is out',()=>both(fez=>{
 // A floor with a ledge 1 m up. From the side, the ledge ends before her.
 setLevel({name:'t',square:true,start:{x:0,y:0,z:0},puzzles:[],enemies:[],platforms:[[-8,0,16,1,null,null,0,16],[-4,2,8,1,null,null,-4,2]]});
 game.enemies=[];placePlayer(0,.02,0);go(20);assert.equal(p.fluid,fez,'she is put there, and only a squid fits');
 turnRoom(1);go(10);assert.equal(p.fluid,false,'room to stand from the side');
 turnRoom(-1);go(20);assert.equal(p.fluid,fez);assert.equal(p.y,0);
 go(300,{move:1});assert.equal(p.fluid,false);assert.ok(p.x>4,`she is at ${p.x}`);
}));

test('station 6: after a turn right, the tower hides her, and she can walk out',()=>both(fez=>{
 at(33.5,0,0);
 turnRoom(1);go(10);
 const hidden=()=>room.hiddenAt(p.x,p.y+.5,p.z);
 assert.ok(hidden());
 assert.equal(p.y,0);
 go(60,{move:1});
 assert.ok(!hidden(),`she is at ${p.x}, ${p.z}`);
 // Turned back without moving, she is where she was. The tower is behind her, so it only stops her with FEZ depth.
 turnRoom(-1);at(33.5,0,0);turnRoom(1);go(10);turnRoom(-1);assert.ok(Math.abs(x()-33.5)<.01);go(300,{move:1});
 if(!fez){assert.ok(x()>38,`she is at ${x()}`);return;}
 assert.ok(Math.abs(x()-34.61)<.02,`she is at ${x()}`);
 // Ink on its side leads her over.
 const wall=room.surfaces.find(s=>s.block.y+s.block.h===3&&s.block.w===2&&Math.abs(s.block.x+middle-35)<.01)!;
 room.splat(wall.block,'left',1.5,p.z,2,2,1);
 go(300,{move:1,fluid:true,up:true,climbUp:true});go(60,{move:1});
 assert.ok(x()>37.4,`she is at ${x()}, ${p.y}`);
}));
