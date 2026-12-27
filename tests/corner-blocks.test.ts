import test from 'node:test';
import assert from 'node:assert/strict';
import {courses,type Course} from '../src/maps.ts';
import {courseProblem} from '../src/level-data.ts';
import {SquareCourse} from '../src/square-course.ts';
import {player,step} from '../src/physics.ts';
import {LIMIT,fromCourse,spotKey,starterDrawing,toCourse} from '../src/corner-blocks.ts';

test('the block rebuild is a course the game accepts',()=>{
 const course=toCourse(starterDrawing());
 assert.equal(courseProblem(course),null);
 assert.ok(course.platforms.length<=LIMIT.platforms);
 assert.deepEqual(course.platforms[0].slice(0,4),[-15,0,30,1]);
 const square=new SquareCourse(course);
 assert.equal(square.start.y,0);
 assert.equal(square.puzzles.length,3);
});

test('the runner can swim up the practice wall from the spawn lane',()=>{
 const square=new SquareCourse(toCourse(starterDrawing()));
 square.z=square.start.z;
 const runner=player(square.start.x,square.start.y);
 const still={move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
 let highest=0;
 for(const [seconds,input] of [[.5,{}],[2.5,{move:1,fluid:true}],[1.5,{move:1,up:true,fluid:true}]] as const)
  for(let t=0;t<seconds;t+=1/120){
   step(runner,{...still,...input},square.blocks(true,runner),1/120);square.followSupport(runner);
   highest=Math.max(highest,runner.y);
  }
 assert.ok(highest>2.5,`only climbed to ${highest}`);
});

test('landing back on the floor from a tower returns to the front',()=>{
 // A 12 m square floor with a 3 m block over its far corner, as built in the editor.
 const course={name:'t',square:true as const,start:{x:6,y:0,z:0},puzzles:[],enemies:[],
  platforms:[[-3,0,12,1,null,null,-3,12],[-3,3,6,3,null,null,-6,6]] as Course['platforms']};
 const square=new SquareCourse(course);
 const [floor,tower]=square.surfaces.map(s=>s.block);
 const runner=player(6,0);
 const stand=(block:typeof floor,x:number)=>{runner.x=x;runner.y=block.y+block.h;runner.ground=block;square.followSupport(runner);};
 square.moveTo(square.start.z);  // depths are measured from the floor's centre; the spawn is 3
 stand(floor,6);assert.equal(square.z,3);
 stand(tower,0);assert.equal(square.z,-3,'centred on the 6 m tower');
 stand(floor,6);assert.equal(square.z,3,'3 m in from the front of the floor');
 square.z=-4;stand(floor,6);assert.equal(square.z,-4,'walking the same level keeps the depth');
});

test('a saved block course loads back as the same drawing',()=>{
 const drawing=starterDrawing();
 const loaded=fromCourse(toCourse(drawing))!;
 assert.deepEqual(Object.entries(loaded.cells).sort(),Object.entries(drawing.cells).sort());
 assert.equal(spotKey(loaded.spawn),spotKey(drawing.spawn));
 assert.deepEqual(toCourse(loaded).puzzles,toCourse(drawing).puzzles);
});

test('a hand-made course is left alone rather than squashed into blocks',()=>{
 assert.equal(fromCourse(courses.find(c=>c.name.endsWith('Four Corners'))!),undefined);
});
