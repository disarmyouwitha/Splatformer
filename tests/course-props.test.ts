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
   assert.equal(props.bodies(500).length,fezDepth?props.all.length:0);
   assert.equal(covered.bodies(500).length,0);
   for(const body of props.all)assert.ok(covered.bodies(covered.at(covered.all[props.all.indexOf(body)]).z).length>0);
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
 assert.ok(Math.abs(p.x-.575-.39)<.02,`she is at ${p.x}`);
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
