import {quarterTurn} from '../src/quarter-turn.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import type {Course} from '../src/maps.ts';
import {block,player,type Block,type State} from '../src/physics.ts';
import {DEFAULT_PHYSICS} from '../src/physics-tuning.ts';
import {launchBomb} from '../src/bomb.ts';
import {moveBomb} from '../src/bomb-depth.ts';
import {Room} from '../src/room.ts';
import {advanceRunner,type LaneSearch,type Moves,type Props} from '../src/runner-step.ts';
import {replay,StepRecorder} from '../src/depth-report.ts';

const idle:Moves={move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
const fez={...DEFAULT_PHYSICS,fezDepth:1};
type Box=[left:number,top:number,width:number,height:number,z:number,depth:number,coat?:null];
/** The first box stays at depth 0, which every other depth is measured from. */
const roomOf=(...boxes:Box[])=>new Room({name:'Depth',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
 platforms:boxes.map(([left,top,width,height,z,depth]):Course['platforms'][number]=>[left,top,width,height,null,null,z,depth])});
const run=(room:Room,p:State,steps:number,moves:Partial<Moves>={},tuning=fez,props?:Props)=>{
 for(let i=0;i<steps;i++)advanceRunner(room,p,{...idle,...moves},{tuning,props});
};
/** Floors at the same height behind and in front, with a gap between them. */
const twoFloors=()=>roomOf([-5,0,10,1,0,4],[-5,0,10,1,10,4]);
/** She stands at the back of a deck, behind a tower. */
const behindTower=()=>roomOf([-10,0,20,1,0,20],[-2,6,4,6,2,2]);

test('a nearer floor alone is no reason to move her, with FEZ depth on or off',()=>{
 for(const tuning of [DEFAULT_PHYSICS,fez]){
  const room=twoFloors(),p=player(0,.02,0);
  run(room,p,30,{},tuning);run(room,p,60,{move:1},tuning);
  assert.equal(p.z,0);assert.equal(p.ground,room.surfaces[0].block);
 }
});

test('FEZ depth stays put on one wide floor while she shows',()=>{
 const room=roomOf([-10,0,20,1,0,20]),p=player(0,.02,-7);
 run(room,p,60,{move:1});
 assert.equal(p.z,-7);
});

test('FEZ depth steps in front of a tower that hides her, on the ground and in the air',()=>{
 for(const y of [.02,2]){
  const room=behindTower(),p=player(0,y,-6);
  run(room,p,1);
  if(y<1)run(room,p,5);
  assert.ok(p.z>=3.38,`she is at ${p.z}`);
  assert.equal(room.hiddenAt(p.x,p.y+.5,p.z),false);
 }
});

test('FEZ depth steps out of a top-only block on the ground, and still jumps up through one',()=>{
 const open=(top:number,height:number)=>new Room({name:'Open',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
  platforms:[[-10,0,20,1,null,null,0,20],[-2,top,4,height,null,null,0,4,{topOnly:true}]]});
 const inside=open(3,3),p=player(0,.02,0);
 run(inside,p,10);
 assert.ok(p.z>=2.38,`she is at ${p.z}`);
 const ledge=open(1.6,.6),q=player(0,.02,0);
 run(ledge,q,10);
 const lane=q.z;
 advanceRunner(ledge,q,{...idle,jump:true,jumpPressed:true},{tuning:{...fez,jumpHeight:2.4}});
 for(let i=0;i<200;i++){
  advanceRunner(ledge,q,{...idle,jump:true},{tuning:{...fez,jumpHeight:2.4}});
  if(!q.ground)assert.equal(q.z,lane);
 }
 assert.equal(q.ground,ledge.surfaces[1].block);
});

test('a turn that hides her leaves her there until she walks out, and then FEZ depth goes on as usual',()=>{
 for(const move of [1,-1]){
  const room=behindTower(),p=player(-6,.02,2),hidden=()=>room.hiddenAt(p.x,p.y+.5,p.z);
  run(room,p,30);
  room.rotate(p,1);
  const {x,z}=p;
  run(room,p,60);
  assert.ok(hidden());assert.deepEqual([p.x,p.z],[x,z]);
  for(let i=0;i<400&&hidden();i++){assert.equal(p.z,z);run(room,p,1,{move});}
  assert.ok(!hidden(),'she walked out');
  // Hidden again without a turn, she comes to the front.
  p.x=x;p.z=z;run(room,p,5);
  assert.ok(!hidden());
 }
});

test('FEZ depth keeps her lane when nothing in front has room',()=>{
 // Reads its own state, as the game's crates and doors do.
 const props:Props&{crate:Block}={crate:block(-3,0,6,3,false),bodies(z){return z>1?[this.crate]:[];},blocksSideStep:()=>false};
 const room=behindTower(),p=player(0,.02,-6);
 run(room,p,20,{},fez,props);
 assert.equal(p.z,-6);
});

test('FEZ depth never pulls her off a wall she is swimming on',()=>{
 // The tower she climbs is behind another one, with its ink out of reach from the front.
 const room=roomOf([-10,0,20,1,0,20],[0,8,3,8,-4,3],[-2,8,4,8,4,2]);
 const wall=room.surfaces[1].block;wall.ink.left.fill(1);
 const p=player(-.39,3,-4);p.fluid=true;p.wall={b:wall,face:'left'};
 run(room,p,1,{fluid:true,up:true,climbUp:true});
 assert.equal(p.z,-4);assert.equal(p.wall?.b,wall);
});

/** A full block far behind her, and maybe something in front of it. */
const stacked=(full:Course['platforms'][number],cover?:Course['platforms'][number])=>new Room({name:'Stacked',square:true,start:{x:0,y:0},
 puzzles:[],enemies:[],platforms:[[-10,0,20,1,null,null,0,20],full,...(cover?[cover]:[])]});
const open={topOnly:true} as const;

test('with FEZ depth, only the front-most solid block counts: walking',()=>{
 const full:Course['platforms'][number]=[2,4,2,4,null,null,-5,2],end=(room:Room,tuning=fez)=>{
  const p=player(-4,.02,5);run(room,p,240,{move:1},tuning);return p.x;
 };
 assert.ok(Math.abs(end(stacked(full))-1.61)<.02);
 assert.ok(end(stacked(full,[1,5,4,5,null,null,2,2,open]))>5,'a top-only block covers it');
 // Background blocks do not collide, so they are skipped. A cover that leaves part of her edge open does not count either.
 assert.ok(Math.abs(end(stacked(full,[1,5,4,5,'background',null,2,2]))-1.61)<.02);
 assert.ok(Math.abs(end(stacked(full,[1,.6,4,.6,null,null,2,2,open]))-1.61)<.02);
 assert.ok(end(stacked(full),DEFAULT_PHYSICS)>5,'behind her, it never counts with depth real');
});

test('with FEZ depth, a wall that is really in her lane stops her even when covered',()=>{
 // The floor ends before the cover, so she cannot go around.
 const room=new Room({name:'Lane',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
  platforms:[[-10,0,20,1,null,null,0,4],[2,4,2,4,null,null,0,4],[1,5,4,5,null,null,6,2,open]]});
 const p=player(-4,.02,0);run(room,p,240,{move:1});
 assert.ok(Math.abs(p.x-1.61)<.02,`she is at ${p.x}`);
});

test('with FEZ depth, only the front-most solid block counts: jumping, standing up and bombs',()=>{
 const ledge:Course['platforms'][number]=[-3,1.8,6,.6,null,null,-6,2],cover:Course['platforms'][number]=[-4,4,8,4,null,null,0,2,open];
 const low:Course['platforms'][number]=[-3,1.4,6,.6,null,null,-6,2];
 for(const [on,free] of [[undefined,false],[cover,true]] as const){
  const room=stacked(ledge,on),p=player(0,.02,5);run(room,p,10);
  let peak=0;
  run(room,p,1,{jump:true,jumpPressed:true});
  for(let i=0;i<60;i++){run(room,p,1,{jump:true});peak=Math.max(peak,p.y);}
  assert.equal(peak>.6,free,`she rose to ${peak}`);
  const under=stacked(low,on),q=player(0,.02,5);q.fluid=true;q.swimHeld=true;
  run(under,q,10,{fluid:true});run(under,q,5);
  assert.equal(!q.fluid,free,'she stands up');
  const bomb=launchBomb(0,.4,0,1,DEFAULT_PHYSICS,0,5);
  for(let i=0;i<30;i++)moveBomb(room,bomb,z=>room.inkRayTargets(z),true);
  assert.equal(bomb.y>1.3,free,`the bomb is at ${bomb.y}`);
 }
});

test('where two ledges line up and neither is in her lane, she lands on the front one',()=>{
 const course=(front:number,back:number):Course=>({name:'Ledges',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
  platforms:[[-10,0,20,1,null,null,0,20],[-2,1.4,4,.4,null,null,back,2,open],[-2,1.4,4,.4,null,null,front,2,open]]});
 for(const tuning of [fez,DEFAULT_PHYSICS])for(const z of [-4,0,4]){
  const room=new Room(course(8,-8)),p=player(0,.02,z),jump={...tuning,jumpHeight:2.2};
  run(room,p,10,{},jump);run(room,p,1,{jump:true,jumpPressed:true},jump);run(room,p,200,{jump:true},jump);
  assert.equal(p.ground,room.surfaces[2].block,`from ${z}, FEZ ${tuning.fezDepth}`);
  assert.ok(p.z>=7&&p.z<=9);
 }
});

test('a hidden runner cannot drop, and hears why, with FEZ depth on or off',()=>{
 // Her ledge is behind a tall tower. The deck below reaches out in front of it.
 for(const tuning of [DEFAULT_PHYSICS,fez]){
  const room=roomOf([-10,0,20,1,0,8],[-2,4,4,1,-10,4],[-3,8,6,8,-3,2]),p=player(0,4,-10),heard:LaneSearch[]=[];
  p.ground=room.surfaces[1].block;
  run(room,p,10,{},tuning);
  advanceRunner(room,p,{...idle,down:true,drop:true,jump:true,jumpPressed:true},{tuning,explain:search=>heard.push(search)});
  const drop=heard.find(search=>search.move==='drop')!;
  assert.equal(drop.to,undefined);
  assert.match(drop.tried[0].why,/hides her/);
  assert.equal(p.ground,room.surfaces[1].block);
 }
});

test('she cannot drop behind the tower she stands on, but can drop off the back of a floating ledge',()=>{
 const press={...idle,down:true,drop:true,jump:true,jumpPressed:true};
 for(const tuning of [DEFAULT_PHYSICS,fez])for(const topOnly of [true,false])for(const floats of [true,false]){
  // The floor ends level with the front of what she stands on, so the only way down is behind it.
  const room=new Room({name:'t',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
   platforms:[[-10,0,20,1,null,null,-4,12],[-2,4,4,floats?1:4,null,null,0,4,{topOnly}]]} as Course);
  const p=player(0,4);p.z=0;p.ground=room.surfaces[1].block;
  run(room,p,5,{},tuning);advanceRunner(room,p,press,{tuning});run(room,p,120,{},tuning);
  assert.equal(p.ground,room.surfaces[floats?0:1].block,`FEZ ${tuning.fezDepth}, top-only ${topOnly}, floating ${floats}`);
 }
});

test('with FEZ depth, a goal counts from a nearer floor as long as it shows',()=>{
 const room=twoFloors(),near=room.surfaces[1].block,goal={x:0,y:0,z:0};
 assert.equal(room.goalOnSupport(near,goal),false);
 assert.equal(room.goalOnSupport(near,goal,true),true);
 const covered=roomOf([-5,0,10,1,0,4],[-2,3,4,3,5,2]);
 assert.equal(covered.goalOnSupport(covered.surfaces[0].block,goal,true),false);
});

test('a copied report plays back the same movement, ink and swimming included',()=>{
 const course:Course={name:'Report',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
  platforms:[[-10,0,20,1,null,null,0,20],[2,6,4,6,null,null,0,4]]};
 const room=new Room(course),p=player(-4,.02,0),recorder=new StepRecorder(),wall=room.surfaces[1].block;
 room.rotate(p,1);room.rotate(p,-1);
 for(let i=0;i<600;i++){
  if(i%90===0)room.splat(room.surfaces[0].block,'top',6+i/90,0,1,.9,1);
  if(i===300)room.splat(wall,'left',2,0,2,.9,1);
  // Something outside her own step, such as a hit.
  if(i===500){p.vx=-3;p.vy=2;p.ground=null;}
  const moves={...idle,move:i<420?1:.2,fluid:i>200,climbUp:i>380,up:i>380,jump:i%100<9,jumpPressed:i%100===0,jumpReleased:i%100===9};
  recorder.before(room,p,moves);advanceRunner(room,p,moves,{tuning:fez,explain:search=>recorder.heard(search)});recorder.after(room,p);
 }
 const report=JSON.parse(JSON.stringify(recorder.report(course,fez,room,p)));
 assert.equal(report.frames.length,240);
 assert.deepEqual(JSON.parse(JSON.stringify(replay(report).at(-1))),report.end);
});

test('ink in her lane is told apart from ink the view only lines up',()=>{
 const room=roomOf([-10,0,20,1,0,20]),p=player(0,0,0);
 room.splat(room.surfaces[0].block,'top',10,8,1,.9,1);
 for(const _ of [0,1,2,3]){
  const deck=room.surfaces[0].block,lane=[8,0,-8,0][room.view],x=[0,-8,0,8][room.view];
  assert.equal(room.inkInLane(deck,'top',x-deck.x,lane),1,`view ${room.view}`);
  assert.equal(room.inkInLane(deck,'top',x-deck.x,lane-4),0);
  room.rotate(p,1);
 }
});

test('walking around a block, she goes only just past it, with FEZ depth on or off',()=>{
 // The block hides her from x -4. The floor runs 3 m further forward.
 const course:Course={name:'t',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
  platforms:[[-8,0,16,1,null,null,0,5],[-4,2,8,2,null,null,-2,2,{topOnly:true}]]} as Course;
 const walk=(tuning:typeof fez,platforms=course.platforms)=>{
  const room=new Room({...course,platforms}),p=player(-6,0);
  p.ground=room.surfaces[0].block;p.z=room.surfaces[0].z-1.2;
  let moved=0;
  for(let i=0;i<240;i++){const z=p.z;run(room,p,1,{move:1},tuning);if(p.z!==z)moved++;}
  return {room,p,moved};
 };
 for(const tuning of [fez,DEFAULT_PHYSICS]){
  const {room,p,moved}=walk(tuning);
  assert.ok(p.x>-4&&p.ground===room.surfaces[0].block,`she is at ${p.x}`);
  assert.ok(Math.abs(p.z-room.surfaces[1].front-.39)<.01,`FEZ ${tuning.fezDepth}: lane ${p.z}`);
  assert.equal(moved,1);
 }
 // Another block further forward: she takes the first lane in front of both.
 const {room,p}=walk(fez,[...course.platforms,[-4,2,1,2,null,null,-.5,1,{topOnly:true}]]);
 assert.ok(p.x>-4&&Math.abs(p.z-room.surfaces[2].front-.39)<.01,`she is at ${p.x}, lane ${p.z}`);
});

test('a turn that hides her keeps her a silhouette until she walks out, whatever is next to it',()=>{
 // A long top-only block with a second one beside it that stands further forward, and open floor in front of both.
 const course={name:'t',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
  platforms:[[-10,0,20,1,null,null,0,20],[-4,2,5,2,null,null,0,2,{topOnly:true}],[1,2,3,2,null,null,1,2,{topOnly:true}]]} as Course;
 for(const tuning of [fez,DEFAULT_PHYSICS])for(const move of [1,-1]){
  const room=new Room(course),p=player(-5,-1);
  // She stands so that the turn puts her behind the first block.
  room.rotate(p,-1);
  const spot=quarterTurn(-1,-5,-1);
  p.x=spot.x;p.z=spot.z;p.y=0;p.ground=room.surfaces[0].block;
  room.rotate(p,1);
  assert.ok(Math.abs(p.x+1)<.01&&Math.abs(p.z+5)<.01,`she is at ${p.x}, ${p.z}`);
  for(let i=0;i<200&&p.x>-4.5&&p.x<4.5;i++){
   run(room,p,1,{move},tuning);
   if(p.x>-4&&p.x<4)assert.ok(Math.abs(p.z+5)<.01,`FEZ ${tuning.fezDepth}, moving ${move}: lane ${p.z} at ${p.x}`);
  }
  assert.ok(move*p.x>=4.5,`she walked out, to ${p.x}`);
 }
});
