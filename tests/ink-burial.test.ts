import test from 'node:test';
import assert from 'node:assert/strict';
import {type Course} from '../src/maps.ts';
import {player} from '../src/physics.ts';
import {Room} from '../src/room.ts';

const floor:Course={name:'Floor',square:true,ghostFloor:true,start:{x:0,y:0,z:0},
 platforms:[[-20,0,40,1.4],[-20,0,40,2,null,null,0,6],[4,5,2,5,null,null,0,6]],puzzles:[],enemies:[]};
const room=()=>new Room(floor);
const cells=(made:Room)=>made.surfaces.map(({block})=>block.ink);
const spread=(k:number)=>(k*.618)%1-.5;

test('strokes buried under newer ink go, and the ink that counts stays the same from every side',()=>{
 const made=room();
 for(let k=0;k<400;k++){
  made.splat(made.surfaces[1].block,'top',20+spread(k)*1.6,spread(k*3+1)*1.4,1.05,.9,1);
  if(k%9===0)made.splat(made.surfaces[2].block,'left',2+spread(k),spread(k+5),.72,.6,1);
 }
 // Strokes with a loose drop still showing stay.
 assert.ok(made.stamps.length<400,`${made.stamps.length} of 445 strokes kept`);
 for(let turn=0;turn<4;turn++){
  const live=structuredClone(made.rimInk().map(({ink,newest})=>({ink,newest}))),ink=structuredClone(cells(made));
  // Work it all out again from the strokes that are left.
  made.forgetLooks();
  for(let i=0;i<4;i++)made.rotate(player(0,0),1);
  assert.deepEqual(made.rimInk().map(({ink,newest})=>({ink,newest})),live);
  assert.deepEqual(cells(made),ink);
  made.rotate(player(0,0),1);
 }
});

test('partial coverage by another color and ink on another side preserve the original strokes',()=>{
 const made=room(),[,deck,tower]=made.surfaces;
 made.splat(deck.block,'top',10,0,.72,.6,2);
 made.splat(tower.block,'left',2,0,.72,.6,1);
 for(let k=0;k<200;k++)made.splat(deck.block,'top',10+spread(k)*2,spread(k*3+1)*2,1.05,.9,1);
 for(let k=0;k<200;k++)made.splat(tower.block,'right',2+spread(k)*2,spread(k*3+1)*2,1.05,.9,1);
 assert.ok(made.stamps.some(({id})=>id===0));
 assert.ok(made.stamps.some(({id})=>id===1));
});

test('a long fight keeps every painted cell through four turns',()=>{
 const made=room(),{block}=made.surfaces[1];
 for(let k=0;k<2500;k++)made.splat(block,'top',Math.abs((k*.31)%80-40),0,.72,.62,1);

 assert.ok(block.ink.top.every(owner=>owner===1));
 for(let i=0;i<4;i++)made.rotate(player(0,0),1);
 assert.ok(made.surfaces[1].block.ink.top.every(owner=>owner===1));
});

test('more than 2,000 unrelated strokes cannot erase a climbable wall',()=>{
 const made=room(),[,deck,tower]=made.surfaces;
 made.splat(tower.block,'left',2.2,0,.5,.5,1);
 for(let k=0;k<2000;k++)made.splat(deck.block,'top',.2+(k%80)*.5,-2.9+Math.floor(k/80)*.23,.15,.1,1+k%3);
 made.forgetLooks();
 for(let i=0;i<4;i++)made.rotate(player(0,0),1);
 assert.equal(made.inkInLane(tower.block,'left',2.2,0),1);
 assert.equal(tower.block.ink.left[5],1);
});

test('repainting one footprint keeps only the current stroke through every view',()=>{
 for(const alternate of [false,true]){
  const made=room(),{block}=made.surfaces[1];
  for(let k=0;k<5000;k++)made.splat(block,'top',20,0,1,.86,alternate?1+k%2:1);
  assert.equal(made.stamps.length,1);
  assert.equal(made.inkInLane(block,'top',20,0),alternate?2:1);
  for(let i=0;i<4;i++){
   const before=structuredClone(cells(made));
   made.forgetLooks();
   made.rotate(player(0,0),1);
   made.rotate(player(0,0),-1);
   assert.deepEqual(cells(made),before);
   made.rotate(player(0,0),1);
  }
 }
});
