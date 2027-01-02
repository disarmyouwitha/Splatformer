import test from 'node:test';
import assert from 'node:assert/strict';
import type {Course} from '../src/maps.ts';
import {Room} from '../src/room.ts';
import {quarterTurn} from '../src/quarter-turn.ts';
import {patrolInView,roomSpot} from '../src/room-spots.ts';

const course:Course={name:'t',square:true,ghostFloor:true,start:{x:-8,y:0},puzzles:[],enemies:[],
 platforms:[[-12,0,24,1.4],[-9,0,6,1,null,null,0,6],[5,4,8,1,null,null,3,6]]};

test('a monster stays on its platform through every quarter turn',()=>{
 const room=new Room(course);
 const home=roomSpot(course,{x:11,y:4});
 assert.equal(home.deck,2);
 let spot:{x:number;z:number}=home;
 const player={x:0,y:0,vx:0,ground:null,wall:null} as never;
 for(let turn=0;turn<4;turn++){
  room.rotate(player,1);spot=quarterTurn(spot.x,spot.z,1);
  const {block,z,depth}=room.surfaces[home.deck];
  assert.ok(spot.x>=block.x&&spot.x<=block.x+block.w,`view ${room.view}: x ${spot.x}`);
  assert.ok(Math.abs(spot.z-z)<=depth/2,`view ${room.view}: z ${spot.z}`);
 }
 assert.deepEqual([spot.x,spot.z],[home.x,home.z]);
});

test('patrols mirror from behind and stop when seen end on',()=>{
 const patrol={left:1,right:3};
 assert.deepEqual(patrolInView(patrol,0),patrol);
 assert.deepEqual(patrolInView(patrol,1),{left:0,right:0});
 assert.deepEqual(patrolInView({...patrol,back:5,front:2},3),{left:5,right:2});
 assert.deepEqual(patrolInView({...patrol,back:5,front:2},1),{left:2,right:5});
 assert.deepEqual(patrolInView({...patrol,back:5,front:2},0),patrol);
 assert.deepEqual(patrolInView(patrol,2),{left:3,right:1});
});
