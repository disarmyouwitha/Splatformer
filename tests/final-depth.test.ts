import assert from 'node:assert/strict';
import test from 'node:test';
import {courses} from '../src/maps.ts';
import {player,type State} from '../src/physics.ts';
import {DEFAULT_PHYSICS,FINAL_DEPTH,depthName,validatePhysics} from '../src/physics-tuning.ts';
import {Room} from '../src/room.ts';
import {depthRules,hiderOf,landsBehind} from '../src/runner-depth.ts';
import {advanceRunner,type Moves} from '../src/runner-step.ts';
import {startLevel} from '../src/sim/campaign.ts';
import {goals,placePlayer,room as playedRoom} from '../src/sim/level.ts';
import {Props} from '../src/sim/props.ts';
import {game,p as runner,tuning as live} from '../src/sim/state.ts';
import {simulate} from '../src/sim/step.ts';

const lab=courses.find(course=>course.name==='FINAL LAB')!;
const OURS=0,FEZ=1,FINAL=FINAL_DEPTH;
const idle:Moves={move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
/** Plays from a place in the level file. Returns her, measured as in the file. */
function play(mode:number,x:number,y:number,z:number,steps:number,plan:(step:number)=>Partial<Moves>,turn=false){
 const room=new Room(lab),props=new Props(lab,room),[left,,width]=lab.platforms[0],middle=left+width/2,tuning={...DEFAULT_PHYSICS,fezDepth:mode};
 const p:State=player(x-middle,y);p.z=z;
 p.ground=room.surfaces.map(s=>s.block).find(b=>Math.abs(b.y+b.h-y)<.01&&p.x>=b.x&&p.x<=b.x+b.w)!;
 if(turn)room.rotate(p,1);
 live.fezDepth=mode;
 for(let i=0;i<steps;i++)advanceRunner(room,p,{...idle,...plan(i)},{tuning,props});
 live.fezDepth=0;
 return {x:p.x+middle,y:p.y,z:p.z,hidden:!!hiderOf(room,p,1.15,depthRules(mode)),turned:!!p.turned};
}
const station=(n:number)=>lab.puzzles.find(({name})=>name.startsWith(n+' /'))!;

test('FINAL LAB: what she walks past in FINAL, FEZ and OURS',()=>{
 // Whether she gets by: a low top-only block, a top-only ledge at her head, and full blocks in front, behind, covered and overhead.
 for(const [n,final,fez,ours] of [[1,1,0,1],[2,1,0,1],[3,0,0,1],[4,0,0,1],[5,1,1,1],[6,0,0,1],[9,0,0,1]] as const)for(const [mode,passes] of [[FINAL,final],[FEZ,fez],[OURS,ours]] as const){
  const {x}=station(n),end=play(mode,x,0,n===9?1.39:0,130,()=>({move:1}));
  assert.equal(end.x>x+5,!!passes,`station ${n}, ${depthName(mode)}: from ${x} to ${end.x}`);
 }
});
test('FINAL LAB: Down + jump, and a turn that covers part of her',()=>{
 const drop=(i:number):Partial<Moves>=>({down:true,drop:true,jump:i>=4&&i<16,jumpPressed:i===4,jumpReleased:i===16});
 const seven=station(7).x+5,eight=station(8).x+2;
 for(const mode of [FINAL,FEZ,OURS]){
  assert.equal(play(mode,seven,3,0,160,drop).y,mode===FEZ?3:0,depthName(mode));
  const turned=play(mode,station(10).x+2.5,0,0,20,()=>({}),true);
  assert.equal(turned.hidden,mode===FEZ,depthName(mode));assert.equal(turned.turned,mode===FEZ);
 }
 for(const mode of [FINAL,OURS])assert.equal(play(mode,eight,3,-.61,160,drop).y,0);
});
test('the settings keep all three depth rules, and nothing else',()=>{
 for(const fezDepth of [OURS,FEZ,FINAL])assert.equal(validatePhysics({fezDepth}).fezDepth,fezDepth);
 for(const fezDepth of [3,-1,.5,'2'])assert.equal(validatePhysics({fezDepth}).fezDepth,DEFAULT_PHYSICS.fezDepth);
});
test('a checkpoint only waits for the key crate if it stands right on it, not if they line up at different depths',()=>{
 for(const [name,saved] of [['MONSTER WALLS',1],['05 · Lockbox Depot',0]] as const){
  const index=courses.findIndex(course=>course.name===name),course=courses[index];
  const key=course.crates!.find(crate=>crate.key)!,at=course.puzzles.findIndex(({x,y})=>x===key.x&&y===key.y);
  // The level may move on, so line them up here if it does.
  if(at<0)continue;
  startLevel(index);game.enemies=[];game.drains=[];game.checkpoint=at;
  const {x,y,z}=goals()[at];placePlayer(x,y+.02,z);
  for(let i=0;i<60;i++)simulate({stick:null,firing:false,bombHeld:false,bombReleased:false,moves:idle});
  assert.equal(game.checkpoint-at,saved,`${name}: ${runner.x}, ${runner.z}, view ${playedRoom.view}`);
 }
});

test('a ledge that pushes her out from behind a wall leaves her a silhouette, and is only drawn over her in the open',()=>{
 // MONSTER WALLS from the West: a ledge over her, and a wall nearer the camera that covers a squid but not all of a kid.
 for(const wall of [true,false])for(const fezDepth of [OURS,FEZ,FINAL]){
  const room=new Room({name:'Push',square:true,start:{x:-8,y:0,z:0},puzzles:[],enemies:[],platforms:[[-10,0,20,1,null,null,0,12],
   [-1,2,4,1.2,null,null,0,2],...(wall?[[-4,1,8,1,null,null,4,1,{topOnly:true}]]:[])]} as unknown as (typeof courses)[number]);
  const p=player(-.8,0);p.z=0;p.fluid=true;p.turned=wall;p.ground=room.surfaces[0].block;
  let inFront=false;
  for(let i=0;i<90;i++){advanceRunner(room,p,{...idle,fluid:i<5},{tuning:{...DEFAULT_PHYSICS,fezDepth}});inFront||=!!p.emergeForeground;}
  assert.equal(p.fluid,false,`${depthName(fezDepth)}, wall ${wall}: she is out, at ${p.x}`);
  assert.equal(inFront,!wall,`${depthName(fezDepth)}, wall ${wall}`);
 }
});

test('Down + jump in FINAL goes to the highest floor below where part of her shows, in front or behind',()=>{
 const ground=[-10,0,20,1,null,null,0,12],open={topOnly:true};
 const ledge=[-3,3,6,1,null,null,-.5,3],low=[-1,4,2,1,null,null,.5,1,open],high=[-1,5,2,1,null,null,.5,1,open];
 /** Where she ends up: her height and lane. */
 const drop=(platforms:unknown[],from:number,z:number,mode:number,fluid=false)=>{
  const room=new Room({name:'Drop',square:true,start:{x:-9,y:0,z:0},puzzles:[],enemies:[],platforms:[ground,...platforms]} as unknown as (typeof courses)[number]);
  const {block}=room.surfaces[from],p=player(0,block.y+block.h);p.z=z;p.fluid=fluid;p.ground=block;
  for(let i=0;i<200;i++)advanceRunner(room,p,{...idle,fluid,down:i<20,drop:i<20,jump:i>=2&&i<14,jumpPressed:i===2,jumpReleased:i===14},{tuning:{...DEFAULT_PHYSICS,fezDepth:mode}});
  return [p.y,Math.round(p.z*100)/100];
 };
 for(const fluid of [false,true]){
  // From a report: off a small ledge, onto the platform right below it, and not the ground in front.
  assert.deepEqual(drop([ledge,high],2,.61,FINAL,fluid),[3,-.39],'behind it, and not with her head inside');
  assert.deepEqual(drop([ledge,high],2,.61,OURS,fluid),[0,1.39],'OURS keeps the old way');
 }
 assert.deepEqual(drop([ledge,low],1,-.6,FINAL),[0,-2.39],'from behind a low wall, off the back');
 assert.deepEqual(drop([[...ledge,open],low],1,-.6,FINAL),[0,-.6],'or straight down through a top-only one');
 assert.deepEqual(drop([ledge,low],1,-.6,OURS),[3,-.6]);
 // From a report: a box under the ledge reaches further out than the ledge. There is still room in front of it.
 assert.deepEqual(drop([ledge,[-3,1,2,1,null,null,0,4]],1,.61,FINAL),[0,1.39]);
 assert.deepEqual(drop([ledge,[-1,1,2,1,null,null,0,4]],1,.61,FINAL),[0,2.39],'in front of the box, and not behind it');
 // Behind a tower, nothing of her would show.
 assert.deepEqual(drop([[-1,4,2,4,null,null,.5,1,open]],1,.5,FINAL),[0,1.39]);
});

test('in the air inside a ledge, she is a silhouette if she comes down behind it, and not if she jumps onto it',()=>{
 // FEZ2, from a report: a squid roll off the tower, through the ledge in front, onto the roof behind it.
 const room=new Room({name:'Roll',square:true,start:{x:-5,y:0,z:0},puzzles:[],enemies:[],platforms:[[-8,0,16,1,null,null,0,6],
  [-2,4,6,4,null,null,-2,2,{topOnly:true}],[0,6,4,1,null,null,2,2,{topOnly:true}]]} as unknown as (typeof courses)[number]);
 const p=player(2,4.4);p.z=1.39;p.fluid=true;
 const behind=(peak:number)=>landsBehind(room,p,depthRules(FINAL),peak,1.6,2);
 assert.equal(behind(4.5),true);
 assert.equal(behind(6.1),false,'over the ledge');
 p.x=-5;assert.equal(behind(4.5),false,'away from it');
 p.x=2;p.y=0;p.ground=room.surfaces[0].block;assert.equal(behind(0),false,'on the floor');
});

test('in FINAL she steps clear of a top-only ledge at her head, in front or else behind, and walks through it only if neither has room',()=>{
 const open={topOnly:true};
 /** Her lane while she is at the ledge, and where she ends up. */
 const walk=(floor:[number,number],mode:number,way:number,fluid=false)=>{
  const room=new Room({name:'Ledge',square:true,start:{x:-5,y:0,z:0},puzzles:[],enemies:[],platforms:[[-8,0,16,1,null,null,...floor],
   [-1,2,2,1,null,null,.5,1,open]]} as unknown as (typeof courses)[number]),base=floor[0];
  const p=player(-way*4,0);p.z=.61-base;p.ground=room.surfaces[0].block;
  let lane=NaN;
  for(let i=0;i<200;i++){
   advanceRunner(room,p,{...idle,move:way,fluid:fluid&&Math.abs(p.x)>.05},{tuning:{...DEFAULT_PHYSICS,fezDepth:mode}});
   if(Math.abs(p.x)<.3)lane=Math.round((p.z+base)*100)/100;
   assert.ok(!p.ground||room.containsDepth(room.surfaceOf(p.ground)!,p.z),'on real floor');
  }
  assert.ok(p.x*way>1.4,`she gets by: ${p.x}`);
  return lane;
 };
 for(const way of [1,-1]){
  // FINAL LAB, from a report: the platform ends with the ledge, so there is only room behind.
  assert.equal(walk([-.5,3],FINAL,way),-.39);
  assert.equal(walk([1.5,4],FINAL,way),1.39,'in front, as the floor goes on there');
  assert.equal(walk([.5,1],FINAL,way),.61,'no room on either side');
  assert.equal(walk([-.5,3],OURS,way),.61,'OURS walks through');
 }
});
