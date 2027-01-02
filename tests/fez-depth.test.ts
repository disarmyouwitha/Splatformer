import {quarterTurn} from '../src/quarter-turn.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import type {Course} from '../src/maps.ts';
import {block,player,sample,type Block,type State} from '../src/physics.ts';
import {DEFAULT_PHYSICS} from '../src/physics-tuning.ts';
import {launchBomb} from '../src/bomb.ts';
import {moveBomb} from '../src/bomb-depth.ts';
import {bodyHeight,clearTrack,lowCeilings,hiderOf} from '../src/runner-depth.ts';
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
  run(room,p,20,{move});
  assert.ok(!hidden(),'she walked out');
  // Hidden again without a turn, she comes to the front.
  p.x=x;p.z=z;run(room,p,5);
  assert.ok(!hidden());
 }
});

test('FEZ depth keeps her lane when nothing in front has room',()=>{
 // Reads its own state, as the game's crates and doors do.
 const props:Props&{crate:Block}={crate:block(-3,0,6,3,false),bodies(z){return z>1?[this.crate]:[];},blocksSideStep:()=>false};
 const room=behindTower(),p=player(0,0,-6);p.ground=room.surfaces[0].block;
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
 // She starts hidden behind the cover. The floor ends before it, so she cannot come out in front.
 const room=new Room({name:'Lane',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
  platforms:[[-10,0,20,1,null,null,0,4],[2,4,2,4,null,null,0,4],[1,5,4,5,null,null,6,2,open]]});
 const p=player(1.2,0,0);p.ground=room.surfaces[0].block;run(room,p,240,{move:1});
 assert.ok(Math.abs(p.x-1.61)<.02,`she is at ${p.x}`);
});

test('with no floor in front of it, a top-only block stops her at its edge, and never holds her once she is behind it',()=>{
 const gap=(front:boolean)=>new Room({name:'Edge',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
  platforms:[[-10,0,20,1,null,null,0,4],[-2,4,4,4,null,null,4,2,open],...(front?[[-10,0,20,1,null,null,10,4]] as Course['platforms']:[])]});
 for(const tuning of [DEFAULT_PHYSICS,fez])for(const fluid of [false,true])for(const move of [-1,1]){
  const p=player(-5*move,0),room=gap(false);run(room,p,300,{move,fluid},tuning);
  assert.ok(Math.abs(p.x+2.39*move)<.02,`FEZ ${tuning.fezDepth}, squid ${fluid}: she is at ${p.x}`);
  // A turn can still leave her behind it. She walks out, and is stopped if she comes back.
  p.x=0;p.turned=true;run(room,p,80,{move},tuning);
  assert.ok(p.x*move>2);
  run(room,p,300,{move:-move},tuning);assert.ok(Math.abs(p.x-2.39*move)<.02,`she came back to ${p.x}`);
 }
 // With FEZ depth on she hops to a floor in front, even one the walk around cannot reach.
 const p=player(-5,0),room=gap(true);run(room,p,300,{move:1});
 assert.ok(p.x>2);assert.ok(p.z>5,`her lane is ${p.z}`);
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
  run(under,q,200);assert.equal(q.fluid,false);
  assert.ok(Math.abs(Math.abs(q.x)-(free?0:3.39))<.06,`she stands up there, or out from under the ledge: ${q.x}`);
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

test('off the back of a ledge onto a floor 1 m below it, she stands behind it, and with FEZ depth she drops past it',()=>{
 const press={...idle,down:true,drop:true,jump:true,jumpPressed:true};
 for(const tuning of [DEFAULT_PHYSICS,fez])for(const fluid of [false,true]){
  // From FEZ2: the ledge, a tower 1 m below and behind it, and a lower roof in between, where she used to end up.
  const room=new Room({name:'t',square:true,start:{x:0,y:0},puzzles:[],enemies:[],platforms:[[-8,0,16,1,null,null,0,6],
   [0,6,4,1,null,null,2,2],[-2,4,6,4,null,null,-2,2,{topOnly:true}],[-4,2,8,2,null,null,0,2,{topOnly:true}]]} as Course);
  const [,ledge,tower,roof]=room.surfaces.map(s=>s.block),p=player(1.4,6);p.z=1.39;p.ground=ledge;
  run(room,p,5,{fluid},tuning);advanceRunner(room,p,{...press,fluid},{tuning});run(room,p,120,{fluid},tuning);
  const crushed=!!tuning.fezDepth&&!fluid;
  assert.equal(p.ground,crushed?ledge:tower,`FEZ ${tuning.fezDepth}, squid ${fluid}`);
  if(crushed)continue;
  // Let go, she stands up. With FEZ depth on, the ledge would cover her, so she drops to the roof below. Without, Down + jump does that.
  run(room,p,120,{},tuning);assert.equal(p.fluid,false);assert.equal(p.ground,tuning.fezDepth?roof:tower);
  if(tuning.fezDepth)continue;
  advanceRunner(room,p,press,{tuning});run(room,p,120,{},tuning);
  assert.equal(p.ground,roof);
 }
});

/** FEZ2 as disarmyouwitha play-tested it, with all but one of its high blocks top-only. */
const fez2=()=>new Room({name:'FEZ2',square:true,start:{x:0,y:0,z:-2},puzzles:[],enemies:[],platforms:[[1,0,16,1,null,null,-2,2],
 [-1,0,2,1,'friendly',null,-2,2],[5,0,12,1,null,null,0,2],[9,1,4,1,null,null,-6,2],[7,4,6,4,null,null,-4,2,open],[13,9,4,9,null,null,-2,6],
 [5,2,8,2,null,null,-2,2,open],[6,1,3,1,null,null,.5,1],[9,6,4,1,null,null,0,2,open]]} as Course);

test('she steps in front of a top-only box in her lane when the floor in front starts at its corner, and stops when there is none',()=>{
 for(const tuning of [DEFAULT_PHYSICS,fez]){
  const room=fez2(),p=player(-6,0);p.z=.61;p.ground=room.surfaces[0].block;
  run(room,p,200,{move:1},tuning);
  // The 1 m block after it covers all but the top of her head. With depth real she passes behind it.
  assert.ok(Math.abs(p.z-1.39)<.01,`FEZ ${tuning.fezDepth}: her lane is ${p.z}`);
  assert.ok(tuning.fezDepth?Math.abs(p.x+3.39)<.02:p.x>-2,`FEZ ${tuning.fezDepth}: she is at ${p.x}`);
  const shut=new Room({name:'t',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
   platforms:[[-8,0,16,1,null,null,0,6],[-4,2,8,2,null,null,2,2,open]]} as Course),q=player(7,0);q.z=2.06;q.ground=shut.surfaces[0].block;
  run(shut,q,200,{move:-1},tuning);
  assert.ok(Math.abs(q.x-4.39)<.02,`FEZ ${tuning.fezDepth}: she is at ${q.x}`);
 }
});

test('partly covered counts as showing only with FEZ depth off',()=>{
 for(const tuning of [DEFAULT_PHYSICS,fez]){
  const room=fez2(),p=player(1.4,6);p.z=1.39;p.ground=room.surfaces[8].block;
  run(room,p,5,{},tuning);advanceRunner(room,p,{...idle,down:true,drop:true,jump:true,jumpPressed:true},{tuning});run(room,p,120,{},tuning);
  assert.equal(p.ground,room.surfaces[tuning.fezDepth?8:4].block);
  // Put there, as a turn can, with no room to stand as the view shows it, she drops to a lower floor.
  const q=player(1.4,4);q.z=-1.39;q.ground=room.surfaces[4].block;run(room,q,5,{},tuning);
  run(room,q,200,{},tuning);assert.equal(q.fluid,false);assert.equal(q.y,tuning.fezDepth?2:4);
 }
});

/** FEZ seen from the west, where the jumps between the yellow ledge and the red box were agreed. */
const fezWest=()=>{const room=new Room({name:'FEZ',square:true,start:{x:0,y:0,z:0},puzzles:[],enemies:[],platforms:[[1,0,16,1,null,null,0,6],
 [-1,0,2,1,null,null,-2,2],[-1,0,2,1,'friendly',null,0,2],[9,1,4,1,null,null,-6,2,open],[13,9,4,9,null,null,-5,4,open],[9,4,4,4,null,null,-4,2,open],
 [5,2,8,2,null,null,-2,2,open],[6,1,7,1,null,null,-.5,1,open]]} as Course);for(let i=0;i<3;i++)room.rotate(player(),1);return room;};
/** Plays moves until she lands or falls out of the level. */
const until=(room:Room,p:State,tuning:typeof fez,moves:(p:State,i:number)=>Partial<Moves>,steps=300)=>{
 let left=false;
 for(let i=0;i<steps&&p.y>-4;i++){advanceRunner(room,p,{...idle,...moves(p,i)},{tuning});if(!p.ground)left=true;else if(left)return;}
};

test('a short jump past a box lands in front of the next one, never inside it, and a long one lands on top',()=>{
 for(const tuning of [DEFAULT_PHYSICS,fez])for(const long of [false,true]){
  const room=fezWest(),box=room.surfaces[6],p=player(long?-6.6:-5.6,1);p.z=-.39;p.ground=room.surfaces[3].block;
  if(long)run(room,p,16,{move:1},tuning);
  until(room,p,tuning,(q,i)=>({move:q.x<(long?-2:-2.2)?1:0,jump:i<(long?60:8),jumpPressed:i===0}));
  const where=`FEZ ${tuning.fezDepth}, long ${long}: ${p.x}, ${p.y}, ${p.z}`;
  assert.equal(room.surfaces.findIndex(s=>s.block===p.ground),long?6:0,where);
  if(!long)assert.ok(p.z>=box.front+.38,where);
 }
});

test('a jump that misses the box falls past a floor with nowhere to stand, instead of standing on air',()=>{
 for(const tuning of [DEFAULT_PHYSICS,fez])for(const makes of [false,true]){
  const room=fez2();room.rotate(player(),1);room.rotate(player(),1);
  const p=player(-3,1);p.z=3.39;p.ground=room.surfaces[3].block;let pressed=0;
  for(let i=0;i<320&&p.y>-4;i++){
   const jump=p.x>=(makes?-.4:-2);if(jump)pressed++;
   advanceRunner(room,p,{...idle,move:p.x<2.6?1:0,jump:jump&&pressed<45,jumpPressed:pressed===1},{tuning});
  }
  if(makes)assert.equal(p.ground,room.surfaces[6].block);else assert.ok(p.y<-3,`FEZ ${tuning.fezDepth}: she is at ${p.x}, ${p.y}, ${p.z}`);
 }
});

test('with depth real she steps back to pass behind a block in her lane while some of her shows, and with FEZ depth it stops her',()=>{
 // Blocks of 1 m and 2 m at the front edge of the floor, with 1 m free behind them. Two stacked blocks count as one.
 for(const [tall,blocks] of [[false,[[0,1,2,1,null,null,1,1]]],[true,[[0,2,2,2,null,null,1,1]]],[true,[[0,1,2,1,null,null,1,1],[0,2,2,1,null,null,1,1]]]] as const)
  for(const topOnly of [false,true])for(const tuning of [DEFAULT_PHYSICS,fez]){
   const room=new Room({name:'t',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
    platforms:[[-8,0,16,1,null,null,0,3],...blocks.map(b=>[...b,{topOnly}])]} as unknown as Course),p=player(-3,0);
   p.z=.9;p.ground=room.surfaces[0].block;run(room,p,150,{move:1},tuning);
   const passes=!tall&&!tuning.fezDepth,where=`FEZ ${tuning.fezDepth}, tall ${tall}, top-only ${topOnly}: ${p.x}, ${p.z}`;
   if(passes)assert.ok(p.x>2&&p.z<=.11+.01,where);else assert.ok(Math.abs(p.x+.39)<.02&&p.z===.9,where);
  }
});

test('as a silhouette after a turn, only blocks in her own lane stop her, and her depth never changes',()=>{
 for(const tuning of [DEFAULT_PHYSICS,fez])for(const topOnly of [false,true]){
  // A long wall hides her. The box at 4 is in her lane. The low ledge and the wall near the camera are not.
  const room=new Room({name:'t',square:true,start:{x:0,y:0},puzzles:[],enemies:[],platforms:[[-12,0,24,1,null,null,0,12],[-8,4,16,4,null,null,4,1],
   [4,2,1,2,null,null,-3,2,{topOnly}],[0,2,2,1,null,null,1,1],[1,3,1,3,null,null,2.5,1]]} as Course),p=player(-4,0);
  p.z=-3;p.turned=true;p.ground=room.surfaces[0].block;const where=()=>`FEZ ${tuning.fezDepth}, top-only ${topOnly}: ${p.x}, ${p.y}, ${p.z}`;
  run(room,p,75,{move:1},tuning);run(room,p,20,{fluid:true},tuning);run(room,p,10,{},tuning);
  assert.equal(p.fluid,false,'the ledge is not over her lane');
  run(room,p,1,{jump:true,jumpPressed:true},tuning);run(room,p,80,{},tuning);run(room,p,200,{move:1},tuning);
  assert.ok(Math.abs(p.x-3.61)<.02&&p.z===-3,where());
  run(room,p,1,{down:true,drop:true,jump:true,jumpPressed:true},tuning);run(room,p,5,{},tuning);assert.ok(p.turned&&p.z===-3,where());
  for(let i=0;i<400&&p.turned;i++){assert.equal(p.z,-3);run(room,p,1,{move:-1},tuning);}
  assert.ok(p.x<-7.9,where());
 }
});

test('a silhouette walks on past a wall near the camera to the first wall at her own depth',()=>{
 for(const tuning of [DEFAULT_PHYSICS,fez]){
  const room=fez2(),p=player(-3.39,0);p.z=1.39;p.ground=room.surfaces[2].block;
  for(let i=0;i<2;i++){room.rotate(p,1);run(room,p,1,{},tuning);}
  run(room,p,300,{move:-1},tuning);
  assert.ok(Math.abs(p.x+3.61)<.02&&Math.abs(p.z+1.39)<.01,`FEZ ${tuning.fezDepth}: ${p.x}, ${p.z}`);
 }
});

test('a landing does not move her to where a crate stands',()=>{
 const room=fezWest(),p=player(-2.4,1);p.z=-.39;p.vy=-1;
 const crate=block(-4,0,4,2,false),props:Props={bodies:z=>z>4&&z<5?[crate]:[],blocksSideStep:()=>false};
 for(let i=0;i<60&&!p.ground;i++)advanceRunner(room,p,idle,{tuning:DEFAULT_PHYSICS,props});
 assert.ok(p.z<4||p.z>5,`her lane is ${p.z}`);
});

test('her ink goes up through the underside of a top-only ledge, and still lands on its side and top',()=>{
 for(const topOnly of [true,false]){
  const room=new Room({name:'t',square:true,start:{x:0,y:0},puzzles:[],enemies:[],platforms:[[-8,0,16,1,null,null,0,6],[-2,3,4,1,null,null,0,2,{topOnly}]]} as Course);
  const blocks=room.surfaces.map(s=>s.block),face=(x:number,y:number,nx:number,ny:number,hers=true)=>room.inkHit(blocks,x,y,nx,ny,0,false,hers)?.face;
  assert.equal(face(0,1,0,2.9),topOnly?undefined:'bottom');
  assert.equal(face(0,1,0,2.9,false),'bottom','a monster shot still stops');
  assert.equal(face(-4,2.5,0,2.5),'left');assert.equal(face(0,5,0,2.5),'top');
 }
});

test('ink a level starts with is shared by edges that line up, as painted ink is',()=>{
 const room=new Room({name:'t',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
  platforms:[[-6,0,12,1,null,null,0,4],[-1,0,2,1,'friendly',null,4,2]]} as Course),[floor]=room.surfaces.map(s=>s.block);
 assert.equal(sample(floor,'top',6),1,'behind the inked block');assert.equal(sample(floor,'top',1),0,'elsewhere it is bare');
});

test('without a turn, no mix of moves leaves her on a floor while something hides her, with FEZ depth on or off',()=>{
 let seed=7;
 const random=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 for(const tuning of [DEFAULT_PHYSICS,fez])for(let n=0;n<160;n++){
  const room=fez2();for(let i=0;i<n%4;i++)room.rotate(player(),1);
  const from=room.surfaces[Math.floor(random()*9)],b=from.block,p=player(b.x+random()*b.w,b.y+b.h);
  p.z=from.back+.39+random()*Math.max(0,from.depth-.78);p.ground=b;
  const on=!!tuning.fezDepth,hidden=()=>hiderOf(room,p,bodyHeight(p),on);
  if(hidden()||lowCeilings(room,p,on).length||!clearTrack(room,p,from,p.x,p.z))continue;
  const start=`FEZ ${tuning.fezDepth}, run ${n}`;let moves:Partial<Moves>={},was=false;
  for(let i=0;i<500&&p.y>-5;i++){
   const at=i%45;
   if(!at){const down=random()<.2;moves={move:Math.floor(random()*3)-1,fluid:random()<.35,jump:random()<.5,down,drop:down};}
   advanceRunner(room,p,{...idle,...moves,jump:!!moves.jump&&at>4&&at<40,jumpPressed:!!moves.jump&&at===5},{tuning});
   // The step she lands on may still be settling.
   const is=!!p.ground&&!!hidden(),floor=room.surfaceOf(p.ground);
   assert.ok(!floor||p.z>=floor.back-.4&&p.z<=floor.front+.4,`${start}: on air at ${p.x}, ${p.y}, ${p.z}`);
   assert.ok(!is||!was,`${start}: hidden at ${p.x}, ${p.y}, ${p.z}`);was=is;
  }
 }
});
