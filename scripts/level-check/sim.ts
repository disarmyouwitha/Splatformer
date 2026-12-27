// Runs a random but repeatable runner through every level, shooting and turning the view, and prints a fingerprint of all that happened.
import {createHash} from 'node:crypto';
import * as T from 'three';
import {courses,courseBlocks,type Course} from '../../src/maps.ts';
import {SquareCourse} from '../../src/square-course.ts';
import {SquareInkRender} from '../../src/square-ink.ts';
import {player,step,hitBlock} from '../../src/physics.ts';
import {validCourse,cloneCourse,courseProblem,patrolEndpoints,enemyDeck} from '../../src/level-data.ts';
const all:[string,Course][]=courses.map((c,i)=>['level'+i,c]);
let seed=1;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
for(const [n,c] of all.slice()){ // the same rooms with glass, sealed, unseen and coated blocks around the start
 const d=cloneCourse(c);seed=77+n.length+c.platforms.length;
 for(const coat of ['glass','glass','sealed','invisible','friendly','hostile','wall',null] as const)
  d.platforms.push([d.start.x-8+rnd()*16,d.start.y+1+rnd()*7,1+rnd()*5,.6+rnd()*3,coat,null,(d.start.z??0)-6+rnd()*12,1+rnd()*6]);
 all.push([n+'+mix',d]);
}
const mats=[0,1,2,3,4].map(()=>new T.MeshBasicMaterial());
const cells=(b:any)=>[b.ink.top,b.ink.bottom,b.ink.left,b.ink.right].map((a:number[])=>a.join('')).join('|')+Object.entries(b.trail??{}).map(([f,s]:any)=>f+[...s].sort()).sort().join();
for(const [name,course] of all.filter((_,i)=>i%3===Number(process.argv[2]))){
 const h=createHash('sha1');const add=(...v:unknown[])=>h.update(JSON.stringify(v));let hits=0,turns=0,walls=0;
 add(validCourse(course),courseProblem(course),cloneCourse(course),course.enemies.map((e,i)=>[enemyDeck(course,e),patrolEndpoints(course,i,.4)]));
 add(courseBlocks(course).map(b=>[b.x,b.y,b.w,b.h,b.paintable,cells(b)]));
 for(const single of [false,true]){
  seed=4242;const room=new SquareCourse(course),ink=new SquareInkRender();room.setSingleView(single);
  const p=player(room.start.x,room.start.y+.02);room.moveTo(room.start.z);
  const id=(b:any)=>room.surfaces.findIndex(s=>s.block===b);
  let input={move:1,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
  for(let f=0;f<2400;f++){
   if(f%30===0){const j=rnd()<.4;input={move:[-1,0,1,1,-1][Math.floor(rnd()*5)],up:rnd()<.5,down:false,fluid:rnd()<.5,jump:j,jumpPressed:j,jumpReleased:!j&&rnd()<.3};}
   else input={...input,jumpPressed:false,jumpReleased:false};
   step(p,input,room.blocks(true,p),1/120);room.followSupport(p);if(p.wall)walls++;
   if(p.dead||p.y<room.start.y-25){Object.assign(p,player(room.start.x,room.start.y+.02));room.moveTo(room.start.z);}
   if(f%6===0){const a=rnd()*6.283,x=p.x,y=p.y+.6,far=2+rnd()*9,X=x+Math.cos(a)*far,Y=y+Math.sin(a)*far;
    const from=room.z+(rnd()-.5)*3,list=rnd()<.7?room.inkTargets(room.blocks(true,p,rnd()<.5),from):room.shotBlocks(from);
    const hit=hitBlock(list,x,y,X,Y);add(list.map(id));
    if(hit){hits++;room.splat(hit.b,hit.face,hit.at,from,.3+rnd(),.3+rnd()*.5,1+Math.floor(rnd()*3),rnd()<.2);add(id(hit.b),hit.face,hit.at);}
    add(p.x,p.y,p.vx,p.vy,room.z,id(p.ground),p.wall?id(p.wall.b):-1,id(room.nearbyProjectedLedge(p)));}
   if(f%150===149){room.rotate(p,rnd()<.5?1:-1);turns++;}
   if(f%100===50){room.syncInk();ink.update(room,o=>mats[o]);
    add(room.surfaces.map(s=>[s.z,s.depth,s.ghost,s.invisible,s.glass,cells(s.block),room.physicalNeighbors(s.block).map(id),room.isProjectedLedge(s.block),room.visibleRim(s.block,s.block.x+.3,s.block.y+s.block.h-.1)??null]));
    add(room.splats,room.blocks(false).map(id),room.puzzles,room.start);
    ink.group.traverse(o=>{if(o instanceof T.Mesh){const g=o.geometry,a=g.attributes.position.array as Float32Array;h.update(new Uint8Array(a.buffer,a.byteOffset,Math.min(a.length,g.drawRange.count===Infinity?a.length:g.drawRange.count*3)*4));}});
    ink.rims.traverse(o=>{if(o instanceof T.Mesh)h.update(new Uint8Array((o.geometry.attributes.position.array as Float32Array).buffer));});}
  }
 }
 console.log(name.padEnd(12),h.digest('hex').slice(0,16),'hits',hits,'turns',turns,'wall frames',walls);
}
