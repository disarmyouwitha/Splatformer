import test from 'node:test';
import assert from 'node:assert/strict';
import {BONUS,backdropShift,courses,type Course} from '../src/maps.ts';
import {courseProblem,validCourse} from '../src/level-data.ts';
import {LIMIT,fromCourse,keptProps,spotKey,spotOf,toCourse} from '../src/corner-blocks.ts';
import {advanceRunner} from '../src/runner-step.ts';
import {Room} from '../src/room.ts';
import {Props} from '../src/sim/props.ts';
import {hitBlock,player} from '../src/physics.ts';

const rooms=courses.slice(0,BONUS);
const near=(a:number,b:number,what:string)=>assert.ok(Math.abs(a-b)<1e-6,`${what}: ${a} is not ${b}`);

test('every campaign room stands centred, with its backdrop moved along',()=>{
 for(const [index,room] of rooms.entries()){
  const platforms=room.platforms.slice(1),left=Math.min(...platforms.map(p=>p[0])),right=Math.max(...platforms.map(p=>p[0]+p[2]));
  assert.ok(Math.abs(left+right)<=3,`${room.name} runs from ${left} to ${right}`);
  assert.ok(Number.isInteger(backdropShift(index)));
 }
 assert.equal(backdropShift(BONUS),0);
});

for(const course of rooms)test(course.name+' survives the block editor',()=>{
 const room=course.platforms.slice(1);
 assert.equal(validCourse(course),true);
 assert.equal(courseProblem(course),null);
 // Opening and saving it in the block editor changes nothing the game can see.
 const drawing=fromCourse(course)!,saved=toCourse(drawing);
 assert.equal(courseProblem(saved),null);
 assert.ok(saved.platforms.length<=LIMIT.platforms);
 for(const key of Object.keys(drawing.cells))assert.ok(Math.abs(spotOf(key)[0])<=LIMIT.side,'in reach of the editor');
 assert.ok(room.every(([x,,width])=>Math.max(Math.abs(x),Math.abs(x+width))<=LIMIT.side));
 for(const key of ['name','start','enemies','crates','gates','eggs','ghostFloor'] as const)assert.deepEqual(saved[key],course[key],key);
 // Touching blocks may join along another seam, so compare what is solid and how it is painted.
 const inside=(level:Course,x:number,y:number,z:number)=>{
  const p=level.platforms.slice(1).find(([left,top,width,height,,,middle,depth])=>
   x>left&&x<left+width&&y<top&&y>top-height&&Math.abs(z-(middle??0))<(depth??6)/2);
  return p&&JSON.stringify([p[4]??null,p[8]??null]);
 };
 const levels=(edges:(p:Course['platforms'][number])=>number[])=>{
  const all=[...new Set([...room,...saved.platforms.slice(1)].flatMap(edges))].sort((a,b)=>a-b);
  return all.slice(1).map((end,i)=>(all[i]+end)/2);
 };
 for(const x of levels(p=>[p[0],p[0]+p[2]]))for(const y of levels(p=>[p[1]-p[3],p[1]]))for(const z of [-2,0,2])
  assert.equal(inside(saved,x,y,z),inside(course,x,y,z),`${x}, ${y}, ${z}`);
 for(const [i,goal] of course.puzzles.entries()){
  const {ink,...rest}=goal,{ink:kept,...same}=saved.puzzles[i];
  assert.deepEqual(same,{...rest,z:rest.z??0});
  assert.equal(!!kept,!!ink);
  if(ink)near(saved.platforms[kept!.block][0]+kept!.at,course.platforms[ink.block][0]+ink.at,'bomb target');
 }
});

test('a bomb target stays on its spot of the deck from every side',()=>{
 for(const course of rooms)for(const [i,goal] of course.puzzles.entries()){
  if(!goal.ink)continue;
  const room=new Room(course),runner=player(0,0),x=course.platforms[goal.ink.block][0]+goal.ink.at;
  for(const [seenX,seenZ] of [[x,0],[0,x],[-x,0],[0,-x]]){
   const {mark}=room.puzzles[i],deck=room.surfaces[goal.ink.block].block;
   near(deck.x+mark!.at,seenX,'across');near(mark!.z,seenZ,'depth');
   room.rotate(runner,1);
  }
 }
});

test('crates and the locked door turn with the room and only block a runner at their depth',()=>{
 const course=rooms.find(course=>course.crates)!;
 const from={view:0},props=new Props(course,from),crates=course.crates!;
 assert.equal(props.solids(0).length,crates.length+1,'all are in the starting lane');
 assert.equal(props.bodies(0).length,crates.filter(c=>!c.topOnly).length+1,'only full crates and the door block the sides');
 assert.deepEqual(props.bodies(3),[]);
 from.view=1;
 assert.deepEqual(props.bodies(999),[]);
 for(const crate of crates){
  const [body,...others]=props.solids(crate.x);
  assert.equal(props.bodies(crate.x).includes(body),!crate.topOnly);
  assert.equal(others.length,0);near(body.x+body.w/2,0,'across');
  assert.deepEqual(props.bodies(crate.x+body.w/2+.39),[],'a runner who stood against it is not caught inside');
 }
 from.view=2;
 assert.deepEqual(props.solids(0).slice(0,-1).map(body=>Math.round((body.x+body.w/2)*1e6)/1e6),crates.map(crate=>-crate.x));
 // Break the key crate from behind, then open the door from the front.
 const key=crates.find(crate=>crate.key)!,list=props.bodies(0);
 const box=list.find(body=>Math.abs(body.x+body.w/2+key.x)<1e-6)!;
 assert.equal(props.damage(list,box,3),true);
 from.view=0;
 assert.equal(props.update([],key.x,0,0),'key');
 assert.equal(props.update([],course.gates![0].x+1,0,0),'gate');
 assert.equal(props.solids(0).length,crates.length-1);
});

test('the low tunnel still stops a runner and admits a swimmer',()=>{
 const course=rooms.find(course=>course.crates)!,x=course.platforms[5][0];
 for(const fluid of [false,true]){
  const room=new Room(course),props=new Props(course,room);
  const runner=player(room.start.x,room.start.y);runner.z=room.start.z;
  for(let i=0;i<240;i++){
   advanceRunner(room,runner,{move:1,fluid,up:false,down:false,jump:false,jumpPressed:false,jumpReleased:false},{props});
  }
  if(fluid)assert.ok(runner.x>x+8,`swam to ${runner.x}`);else assert.ok(runner.x<x,`ran to ${runner.x}`);
 }
});

test('erasing the key crate leaves a door that cannot be saved',()=>{
 const course=rooms.find(course=>course.crates)!,drawing=fromCourse(course)!;
 drawing.keep!.crates=drawing.keep!.crates!.filter(crate=>!crate.key);
 assert.equal(keptProps(drawing).gates!.length,1);
 assert.match(courseProblem(toCourse(drawing))!,/1 locked door, but 0 keys/);
 assert.ok(spotKey(drawing.spawn));
 assert.equal(hitBlock([],0,0,1,0),null);
});
