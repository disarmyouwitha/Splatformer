import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {courses,roomSource,type Course} from '../src/maps.ts';
import {courseProblem,validCourse} from '../src/level-data.ts';
import {LIMIT,CELL_WIDE,fromCourse,keptProps,spotKey,spotOf,toCourse} from '../src/corner-blocks.ts';
import {SquareCourse} from '../src/square-course.ts';
import {CourseProps} from '../src/course-props.ts';
import {hitBlock,player,step} from '../src/physics.ts';

const originals=courses.filter(course=>!course.square);
const copies=courses.flatMap((course,index)=>index>9&&roomSource(index)?[{course,index,...roomSource(index)!}]:[]);
const near=(a:number,b:number,what:string)=>assert.ok(Math.abs(a-b)<1e-6,`${what}: ${a} is not ${b}`);
/** The bare distance between every pair of platforms, end to end. */
const gaps=(platforms:Course['platforms'])=>platforms.flatMap((a,i)=>platforms.slice(i+1).map(b=>Math.max(b[0]-a[0]-a[2],a[0]-b[0]-b[2])));

test('every original level has one copy in Four Corners',()=>{
 assert.deepEqual([roomSource(9)!.source,...copies.map(copy=>copy.source)],originals.map((_,i)=>i));
 for(const {course,index} of copies)assert.ok(course.name.startsWith(index+1+' · '),course.name);
 assert.equal(new Set(courses.map(course=>course.name)).size,courses.length);
});

for(const {course,index,source,shift} of copies)test(course.name+' matches its original and survives the block editor',()=>{
 const original=courses[source],room=course.platforms.slice(1);
 assert.equal(room.length,original.platforms.length);
 for(const [i,[x,top,width,height,coat]] of original.platforms.entries()){
  near(room[i][0]+shift,x,'left edge');near(room[i][1],top,'top');near(room[i][2],width,'length');near(room[i][3],height,'height');
  assert.equal(room[i][4]??null,coat??null);
 }
 gaps(original.platforms).forEach((gap,i)=>near(gaps(room)[i],gap,'gap'));
 for(const list of ['puzzles','enemies','crates'] as const){
  assert.equal(course[list]?.length,original[list]?.length);
  for(const [i,spot] of (original[list]??[]).entries()){near(course[list]![i].x+shift,spot.x,list);assert.equal(course[list]![i].y,spot.y);}
 }
 assert.equal(validCourse(course),true);
 assert.equal(courseProblem(course),null);
 // Opening and saving it in the block editor changes nothing the game can see.
 const drawing=fromCourse(course)!,saved=toCourse(drawing);
 assert.equal(courseProblem(saved),null);
 assert.ok(saved.platforms.length<=LIMIT.platforms);
 for(const key of Object.keys(drawing.cells))assert.ok(Math.abs(spotOf(key)[0])<=LIMIT.side,'in reach of the editor');
 assert.ok(room.every(([x,,width])=>Math.max(Math.abs(x),Math.abs(x+width))<=LIMIT.side*CELL_WIDE));
 for(const key of ['name','start','enemies','crates','gate','eggs','ghostFloor'] as const)assert.deepEqual(saved[key],course[key],key);
 const outline=(level:Course)=>level.platforms.slice(1).map(p=>JSON.stringify(p)).sort();
 assert.deepEqual(outline(saved),outline(course));
 for(const [i,goal] of course.puzzles.entries()){
  const {ink,...rest}=goal,{ink:kept,...same}=saved.puzzles[i];
  assert.deepEqual(same,rest);
  assert.equal(!!kept,!!ink);
  if(ink)near(saved.platforms[kept!.block][0]+kept!.at,course.platforms[ink.block][0]+ink.at,'bomb target');
 }
 assert.ok(index>9);
});

test('a bomb target stays on its spot of the deck from every side',()=>{
 for(const {course} of copies)for(const [i,goal] of course.puzzles.entries()){
  if(!goal.ink)continue;
  const room=new SquareCourse(course),runner=player(0,0),x=course.platforms[goal.ink.block][0]+goal.ink.at;
  for(const [seenX,seenZ] of [[x,0],[0,x],[-x,0],[0,-x]]){
   const {mark}=room.puzzles[i],deck=room.surfaces[goal.ink.block].block;
   near(deck.x+mark!.at,seenX,'across');near(mark!.z,seenZ,'depth');
   room.rotate(runner,1);
  }
 }
});

test('crates and the locked door turn with the room and only block a runner at their depth',()=>{
 const course=copies.find(({course})=>course.crates)!.course;
 const props=new CourseProps(course,[],new Group()),crates=course.crates!;
 assert.equal(props.bodies(3).length,crates.length+1,'seen from the front, depth does not matter');
 props.reattach(new Group(),1);
 assert.deepEqual(props.bodies(999),[]);
 for(const crate of crates){
  const [body,...others]=props.bodies(crate.x);
  assert.equal(others.length,0);near(body.x+body.w/2,0,'across');
  assert.deepEqual(props.bodies(crate.x+body.w/2+.39),[],'a runner who stood against it is not caught inside');
 }
 props.reattach(new Group(),2);
 assert.deepEqual(props.bodies(0).slice(0,-1).map(body=>Math.round((body.x+body.w/2)*1e6)/1e6),crates.map(crate=>-crate.x));
 // Break the key crate from behind, then open the door from the front.
 const key=crates.find(crate=>crate.key)!,list=props.bodies(0);
 const box=list.find(body=>Math.abs(body.x+body.w/2+key.x)<1e-6)!;
 assert.equal(props.damage(list,box,3),true);
 props.reattach(new Group(),0);
 assert.equal(props.update([],key.x,0,0),'key');
 assert.equal(props.update([],course.gate!.x+1,0,0),'gate');
 assert.equal(props.bodies(0).length,crates.length-1);
});

test('the low tunnel still stops a runner and admits a swimmer in the copy',()=>{
 const course=copies.find(({course})=>course.crates)!.course,x=course.platforms[5][0];
 for(const fluid of [false,true]){
  const room=new SquareCourse(course),props=new CourseProps(course,[],new Group());
  room.moveTo(room.start.z);
  const runner=player(room.start.x,room.start.y);
  for(let i=0;i<240;i++){
   step(runner,{move:1,fluid,up:false,down:false,jump:false,jumpPressed:false,jumpReleased:false},[...room.blocks(true,runner),...props.bodies(room.z)],1/120);
   room.followSupport(runner);
  }
  if(fluid)assert.ok(runner.x>x+8,`swam to ${runner.x}`);else assert.ok(runner.x<x,`ran to ${runner.x}`);
 }
});

test('erasing the key crate takes the locked door with it',()=>{
 const course=copies.find(({course})=>course.crates)!.course,drawing=fromCourse(course)!;
 drawing.keep!.crates=drawing.keep!.crates!.filter(crate=>!crate.key);
 assert.equal(keptProps(drawing).gate,undefined);
 assert.equal(courseProblem(toCourse(drawing)),null);
 assert.ok(spotKey(drawing.spawn));
 assert.equal(hitBlock([],0,0,1,0),null);
});
