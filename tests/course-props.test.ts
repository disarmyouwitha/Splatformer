import test from 'node:test';
import assert from 'node:assert/strict';
import {PropsView} from '../src/course-props.ts';
import {courseBlocks,courses,type Course} from '../src/maps.ts';
import {hitBlock,player} from '../src/physics.ts';
import {Room} from '../src/room.ts';
import {advanceRunner} from '../src/runner-step.ts';
import {Props} from '../src/sim/props.ts';
import {onNews,tuning} from '../src/sim/state.ts';

const course=courses.find(c=>c.name.endsWith('Lockbox Depot'))!;
/** The level's blocks and its crates, as the runner touches them. */
const setUp=()=>{const props=new Props(course,{view:0});return {props,blocks:[...courseBlocks(course),...props.all]};};

test('crates take damage, expose their key and open the door only on return',()=>{
 const {props,blocks}=setUp();
 const crate=course.crates!.find(c=>c.key)!;
 const hit=hitBlock(blocks,crate.x-2,.5,crate.x,.5)!;
 assert.ok(props.isCrate(hit.b));
 assert.equal(props.update(blocks,course.gates![0].x+1,0,0),undefined);
 assert.equal(props.doors.size,1);
 assert.equal(props.damage(blocks,hit.b,2),false);
 assert.equal(props.damage(blocks,hit.b,1),true);
 assert.ok(!blocks.includes(hit.b));
 assert.equal(props.update(blocks,crate.x,0,0),'key');
 assert.equal(props.held,1);
 assert.equal(props.update(blocks,course.gates![0].x+1,0,0),'gate');
 assert.deepEqual([props.doors.size,props.held],[0,0]);
 assert.equal(hitBlock(blocks,course.gates![0].x+2,.5,course.gates![0].x-2,.5),null);
});

test('crates shed the original planks, clear their collider, and retire debris after a blast',()=>{
 const {props,blocks}=setUp(),view=new PropsView(props),{root}=view;
 onNews(news=>{if(news.type==='crate')view.hit(news);});
 const spawn=course.crates![0];
 const body=hitBlock(blocks,spawn.x-2,.45,spawn.x,.45)!.b;
 const crate=root.getObjectByName('Breakable shipping crate')!;
 const boards=[...crate.children];
 props.damage(blocks,body,1);
 assert.equal(body.paintable,false);
 assert.ok(crate.children.length>boards.length);
 props.damage(blocks,body,1);
 assert.ok(boards.some(piece=>piece.parent===root));
 props.blast(blocks,spawn.x,.55,2);
 assert.ok(!blocks.includes(body));
 assert.ok(boards.filter(piece=>piece.parent===root).length>=10);
 for(let i=0;i<250;i++)view.step(blocks,1/120);
 assert.ok(boards.every(piece=>piece.parent!==root));
 onNews(()=>{});
});

test('ink and blasts reach a crate at another depth when the view shows it, but the runner walks past',()=>{
 const props=new Props(course,{view:1});
 const far=500,open=()=>false,covered=()=>true;
 assert.equal(props.bodies(far).length,0);
 const seen=props.targets(far,open);
 assert.ok(seen.length>=course.crates!.length);
 assert.equal(props.targets(far,covered).length,0);
 const crate=seen.find(body=>props.isCrate(body))!;
 props.blast([],crate.x,crate.y,1,props.targets(far,covered));
 assert.ok(props.isCrate(crate));
 props.blast([],crate.x,crate.y,1,seen);
 assert.ok(!props.isCrate(crate));
});

test('crates and doors block only in their own lane, and with FEZ depth wherever they show',()=>{
 for(const view of [0,1,2,3]){
  const props=new Props(course,{view}),covered=new Props(course,{view,hiddenAt:()=>true});
  for(const fezDepth of [0,1]){
   tuning.fezDepth=fezDepth;
   assert.equal(props.solids(500).length,fezDepth?props.all.length:0);
   assert.deepEqual(props.bodies(500),fezDepth?props.all.filter(b=>!b.topOnly):[]);
   assert.equal(covered.bodies(500).length,0);
   for(const body of covered.all){
    const z=covered.at(body).z;
    assert.ok(covered.solids(z).includes(body));
    assert.equal(covered.bodies(z).includes(body),!body.topOnly);
   }
  }
  tuning.fezDepth=0;
 }
});

test('she opens the door and takes the key from her own lane, or with FEZ depth from any lane they show in',()=>{
 for(const fezDepth of [0,1]){
  tuning.fezDepth=fezDepth;
  const {props,blocks}=setUp(),crate=course.crates!.find(c=>c.key)!,body=props.all.find(b=>props.crates.get(b)?.key)!;
  props.damage(blocks,body,3);
  if(!fezDepth)assert.equal(props.update(blocks,crate.x,0,0,2.6),undefined);
  assert.equal(props.update(blocks,crate.x,0,0,fezDepth?2.6:0),'key');
  assert.equal(props.update(blocks,course.gates![0].x+1,0,0,fezDepth?2.6:0),'gate');
 }
 tuning.fezDepth=0;
});

test('a turn that leaves her inside a crate, as the view shows it, does not hold her',()=>{
 const room=new Room({name:'Crate',square:true,start:{x:0,y:0},puzzles:[],enemies:[],crates:[{x:0,y:0,z:-6}],
  platforms:[[-10,0,20,1,null,null,0,20]]}),props=new Props({...course,gates:[],crates:[{x:0,y:0,z:-6}],
  platforms:[[-10,0,20,1,null,null,0,20]]},room),p=player(0,0,5),moves={move:1,up:false,down:false,fluid:false,jump:false,
  jumpPressed:false,jumpReleased:false},options={tuning:{...tuning,fezDepth:1},props};
 tuning.fezDepth=1;
 p.ground=room.surfaces[0].block;p.fluid=true;
 for(let i=0;i<60;i++)advanceRunner(room,p,moves,options);
 assert.equal(p.fluid,false);assert.ok(p.x>1);
 for(let i=0;i<150;i++)advanceRunner(room,p,{...moves,move:-1},options);
 assert.ok(Math.abs(p.x-.5-.39)<.02,`she is at ${p.x}`);
 tuning.fezDepth=0;
});

test('any key opens any door, each key opens one, and she can hold several',()=>{
 const level={name:'Doors',square:true as const,start:{x:0,y:0,z:0},puzzles:[],enemies:[],platforms:[[-20,0,40,1,null,null,0,8]],
  crates:[{x:-4,y:0,z:0,key:true},{x:-6,y:0,z:0,key:true},{x:-8,y:0,z:0}],gates:[5,9,13].map(x=>({x,y:0,z:0,height:2,width:1,depth:1}))} as unknown as Course;
 for(const order of [[0,1],[1,0]]){
  const props=new Props(level,{view:0}),boxes=[...props.crates.keys()],[first,second,third]=[...props.doors.keys()];
  const at=(x:number)=>props.update([],x,0,0);
  for(const box of boxes)props.damage([],box,3);
  assert.equal(props.keys.length,2,'two keys can lie about at once');
  assert.equal(at(4),undefined,'no key yet');
  for(const i of order)assert.equal(at([-4,-6][i]),'key');
  assert.equal(props.held,2);
  assert.equal(at(13.9),'gate','the last door first');assert.deepEqual([...props.doors.keys()],[first,second]);
  assert.equal(at(4.1),'gate');assert.equal(props.held,0);
  assert.equal(at(8),undefined,'both keys are used up');assert.deepEqual([...props.doors.keys()],[second]);assert.ok(third);
 }
});

test('two crates fit side by side, and each is exactly one block',()=>{
 const level={...course,gates:[],crates:[{x:.5,y:0,z:.5},{x:1.5,y:0,z:.5}]} as Course,[a,b]=new Props(level,{view:0}).all;
 assert.deepEqual([a.w,a.h],[1,1]);assert.ok(Math.abs(a.x+a.w-b.x)<1e-9);
});

test('a top-only crate works exactly like a top-only block, from every side, with FEZ depth on or off',()=>{
 const floor=[-12,0,24,2,null,null,0,12],base={name:'Top',square:true,start:{x:-8,y:0,z:0},puzzles:[],enemies:[]};
 const still={move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
 for(const fezDepth of [0,1])for(const view of [0,1,2,3])for(const lane of [-3,.5,3])for(const way of [1,-1])for(const act of ['walk','jump','stand','drop']){
  tuning.fezDepth=fezDepth;
  const twin=new Room({...base,platforms:[floor,[0,1,1,1,null,null,.5,1,{topOnly:true}]]} as unknown as Course);
  const level={...base,platforms:[floor],crates:[{x:.5,y:0,z:.5,topOnly:true}]} as unknown as Course,room=new Room(level),props=new Props(level,room);
  const ends=[twin,room].map(at=>{
   const body=()=>at===room?props.all[0]:at.surfaces[1].block;
   for(let i=0;i<view;i++)at.rotate(player(),1);
   const p=player(body().x+body().w/2-way*2.5,0);p.z=lane;p.ground=at.surfaces[0].block;
   if(act==='stand'||act==='drop'){p.x=body().x+body().w/2;p.y=1;p.z=at===room?props.at(body()).z:at.surfaces[1].z;p.ground=body();}
   const path:number[]=[];
   for(let i=0;i<160;i++){
    const jump=act==='jump'&&i>=10&&i<34||act==='drop'&&i>=10&&i<20;
    advanceRunner(at,p,{...still,move:act==='walk'||act==='jump'||act==='stand'&&i>40?way:0,down:act==='drop',drop:act==='drop',jump,jumpPressed:jump&&i===10,
     jumpReleased:act==='jump'&&i===34||act==='drop'&&i===20},{tuning:{...tuning},props:at===room?props:undefined});
    path.push(...[p.x,p.y,p.z].map(n=>Math.round(n*1e4)/1e4+0));
   }
   return path;
  });
  assert.deepEqual(ends[1],ends[0],`FEZ ${fezDepth}, view ${view}, lane ${lane}, way ${way}, ${act}`);
 }
 tuning.fezDepth=0;
});

test('shots, bombs and blasts still meet a top-only crate, monsters walk by it, and it is gone once it breaks',()=>{
 const level={...course,gates:[],crates:[{x:0,y:0,z:0,topOnly:true}]} as Course,props=new Props(level,{view:0}),[box]=props.all;
 assert.deepEqual(props.bodies(0),[]);assert.deepEqual(props.solids(0),[box]);assert.deepEqual(props.targets(0,()=>false),[box]);
 assert.equal(props.ledges.length,1);assert.equal(props.blocksSideStep(-2,0,0,1,0,0),false);
 assert.ok(props.damage([],box,3));assert.equal(props.ledges.length,0);
});
