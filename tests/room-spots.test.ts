import test from 'node:test';
import assert from 'node:assert/strict';
import type {Course} from '../src/maps.ts';
import {Room} from '../src/room.ts';
import {quarterTurn} from '../src/quarter-turn.ts';
import {patrolInView,roomSpot,turnLock} from '../src/room-spots.ts';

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
 assert.deepEqual(patrolInView(patrol,2),{left:3,right:1});
});

test('monsters on screen, or beside the runner after a turn, hold the view',()=>{
 const monster=(x:number,y:number,z:number)=>({x,y,z,width:1.4,height:1.6});
 const here={x:0,y:2,width:16,height:10},turned={x:0,y:2,width:16,height:10};
 assert.equal(turnLock([],here,turned),undefined);
 assert.equal(turnLock([monster(5,0,20)],here,turned),'here');
 assert.equal(turnLock([monster(8.5,0,20)],here,turned),'here','a monster partly on screen counts');
 // Far along the path, but at the runner's depth: a turn would drop them side by side.
 assert.equal(turnLock([monster(30,0,0)],here,turned),'around');
 assert.equal(turnLock([monster(30,0,20)],here,turned),undefined);
 assert.equal(turnLock([monster(0,9,0)],here,turned),undefined,'a monster on a floor above is out of view');
});
