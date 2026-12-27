import test from 'node:test';
import assert from 'node:assert/strict';
import {clipTriangles,heldStretches} from '../src/ink-clip.ts';
import {INK_OWNERS,SquareCourse} from '../src/square-course.ts';
import {CELL,hostileInkContact,player} from '../src/physics.ts';
import {SALMON_INK_OWNER} from '../src/ink-palette.ts';
import type {Course} from '../src/maps.ts';

const course:Course={name:'t',square:true,ghostFloor:true,start:{x:-8,y:0},puzzles:[],enemies:[],
 platforms:[[-12,0,24,1.4],[-10,0,20,2,null,null,0,6]]};
const held=(room:SquareCourse,index:number)=>{
 const mark=room.splats[index],{block}=room.surfaces[mark.platform];
 return heldStretches(room.rimInk()[mark.platform].newest.top!,INK_OWNERS,CELL,block.x,block.w,mark.id,mark.owner);
};

test('running over a monster trail takes it over, even in another lane',()=>{
 const room=new SquareCourse(course),deck=room.surfaces[1].block;
 room.z=2;
 room.splat(deck,'top',10,-2,1.4,.4,SALMON_INK_OWNER);
 const runner=player(0,0);runner.ground=deck;
 room.syncInk();
 assert.ok(hostileInkContact(runner),'the trail slows the runner in any lane');
 room.splat(deck,'top',10,2,1.8,.5,1);
 assert.ok(!hostileInkContact(runner));
 assert.deepEqual(held(room,0),held(room,0)?.filter(([a,b])=>b<=-1.5||a>=1.5),'nothing is left to see in between');
 assert.equal(held(room,1),undefined,'the fresh stroke is whole');
});

test('a monster crossing the runner strip takes back only its own stretch',()=>{
 const room=new SquareCourse(course),deck=room.surfaces[1].block;
 room.splat(deck,'top',10,0,3,.5,1);
 room.splat(deck,'top',10,1,.5,.4,SALMON_INK_OWNER);
 const left=held(room,0)!;
 assert.equal(left.length,2);
 assert.ok(left[0][1]<-.39&&left[1][0]>.39,JSON.stringify(left));
});

test('an older trail does not come back when a new one crosses it',()=>{
 const room=new SquareCourse(course),deck=room.surfaces[1].block;
 for(const owner of [SALMON_INK_OWNER,1,SALMON_INK_OWNER])room.splat(deck,'top',10,0,1,.4,owner);
 assert.deepEqual(held(room,0)?.filter(([a,b])=>a<.9&&b>-.9),[]);
});

test('triangles are cut cleanly at a stretch',()=>{
 const area=(points:number[])=>{let sum=0;for(let i=0;i<points.length;i+=9){const [ax,,az,bx,,bz,cx,,cz]=points.slice(i,i+9);sum+=((bx-ax)*(cz-az)-(cx-ax)*(bz-az))/2;}return sum;};
 const triangle=[0,0,0,4,0,0,0,0,4];
 assert.equal(area(clipTriangles(triangle,0,[[0,2]])),6);
 assert.equal(area(clipTriangles(triangle,0,[[0,1],[3,9]])),4);
 assert.deepEqual(clipTriangles(triangle,0,[]),[]);
 assert.deepEqual(clipTriangles(triangle,0,[[-1,5]]),triangle);
});
