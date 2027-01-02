import test from 'node:test';
import assert from 'node:assert/strict';
import type {Course,EnemySpawn} from '../src/maps.ts';
import {courseProblem,enemyDeck} from '../src/level-data.ts';
import {fromCourse,toCourse} from '../src/corner-blocks.ts';
import {roomSpot} from '../src/room-spots.ts';
import {monsterDepth,patrolSpan,platformInView,setPatrolEnd,standOn} from '../src/monster-place.ts';

// Two paths at the same height, one behind the other, and a wide floor higher up.
const course:Course={name:'t',square:true,ghostFloor:true,start:{x:-8,y:0},puzzles:[],enemies:[],platforms:[
 [-40,-20,80,1.4],[-10,0,20,2,null,null,0,2],[-10,0,20,2,null,null,-10,2],[-10,6,8,2,null,null,0,12]]};
const chum:EnemySpawn={kind:'chum',x:0,y:0,patrol:{left:4,right:6}};

test('a monster can stand on the far one of two overlapping paths',()=>{
 const far=standOn(course,chum,2,3,-10);
 assert.equal(enemyDeck(course,far),2);
 assert.equal(monsterDepth(course,far),-10);
 assert.equal(roomSpot(course,far).deck,2);
 // Moving back to the near one.
 const near=standOn(course,far,1,3,0);
 assert.equal(enemyDeck(course,near),1);
 assert.equal(near.z,0);
});

test('a moved monster keeps its patrol, cut short at the platform end',()=>{
 assert.deepEqual(patrolSpan(course,standOn(course,chum,1,1,0),0),{left:-3,right:7,back:0,front:0});
 const moved=standOn(course,chum,3,-8,2);
 assert.equal(moved.y,6);
 assert.equal(moved.z,2);
 assert.deepEqual(patrolSpan(course,moved,0),{left:-10,right:-2,back:2,front:2});
});

test('patrol ends stop at the monster and at the platform end',()=>{
 assert.equal(patrolSpan(course,setPatrolEnd(course,chum,'right',50,.5),.5).right,9.5);
 assert.equal(patrolSpan(course,setPatrolEnd(course,chum,'left',5,.5),.5).left,0);
});

test('flat views pick the platform under the pointer, nearest in depth when they overlap',()=>{
 assert.equal(platformInView(course,5,0,0,0),1);
 assert.equal(platformInView(course,5,0,0,-10),2);
 assert.equal(platformInView(course,-6,6,0,0),3);
});

test('a monster with a depth survives saving and loading',()=>{
 const level:Course={...course,platforms:course.platforms.slice(0,3),enemies:[standOn(course,chum,2,2,-10)],
  puzzles:[{x:8,y:0,label:'goal'} as Course['puzzles'][number]]};
 const again=toCourse(fromCourse(level));
 assert.equal(again.enemies.length,1);
 assert.equal(monsterDepth(again,again.enemies[0]),-10);
 console.log('problem:',courseProblem(again)??'none');
});

test('a patrol from back to front is set on its own, stops at the platform, moves along and survives a save',()=>{
 const on=standOn(course,chum,3,-6,0);
 assert.deepEqual([patrolSpan(course,on,.5).back,patrolSpan(course,on,.5).front],[0,0],'none until it is set');
 const back=setPatrolEnd(course,on,'back',-50,.5),both=setPatrolEnd(course,back,'front',2,.5);
 assert.deepEqual(both.patrol,{...on.patrol!,left:3.5,right:3.5,back:5.5,front:2});
 assert.equal(setPatrolEnd(course,both,'front',-3,.5).patrol!.front,0,'it cannot cross the monster');
 const moved=standOn(course,both,3,-6,-4);
 assert.deepEqual([moved.patrol!.back,moved.patrol!.front],[2,2]);
 const level:Course={...course,enemies:[both],puzzles:[{x:8,y:0,label:'goal'} as Course['puzzles'][number]]};
 assert.deepEqual(toCourse(fromCourse(level)!).enemies[0].patrol,both.patrol);
 // One set before this keeps its old shape.
 assert.deepEqual(Object.keys(setPatrolEnd(course,chum,'left',-2,0).patrol!),['left','right']);
});
