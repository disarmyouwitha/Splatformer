import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {courses,type Course} from '../src/maps.ts';
import {packState} from '../src/depth-report.ts';
import {spawnEnemy} from '../src/sim/enemies.ts';
import {placePlayer,props,room,setLevel} from '../src/sim/level.ts';
import {respawn} from '../src/sim/respawn.ts';
import {game,p,tuning} from '../src/sim/state.ts';
import {simulate,type Controls} from '../src/sim/step.ts';
import {turnRoom} from '../src/sim/turn.ts';

test('the rules never reach Three.js or the page',()=>{
 const seen=new Set<string>();
 const follow=(file:URL,path:string[])=>{
  if(seen.has(file.href))return;
  seen.add(file.href);
  const text=readFileSync(file,'utf8');
  assert.ok(!/\b(?:document|window|localStorage)\./.test(text)&&!/from '\.\.\/game\//.test(text),path.join(' → '));
  for(const [line,from] of text.matchAll(/^(?:import|export)\b[^;]*?from\s*'([^']+)'/gm)){
   // Types are gone by the time the game runs.
   if(/^(?:import|export)\s+type\b/.test(line))continue;
   assert.ok(from.startsWith('.'),[...path,from].join(' → '));
   const next=new URL(/\.(ts|json)$/.test(from)?from:from+'.ts',file);
   if(next.href.endsWith('.ts'))follow(next,[...path,from]);
  }
 };
 const folder=new URL('../src/sim/',import.meta.url);
 for(const name of readdirSync(folder))follow(new URL(name,folder),[name]);
 assert.ok(seen.size>20);
});

const still:Controls={stick:null,firing:false,bombHeld:false,bombReleased:false,
 moves:{move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false}};
function open(course:Course){
 setLevel(course);
 game.checkpoint=0;game.elapsed=0;
 game.enemies=course.enemies.map(spawn=>spawnEnemy(spawn));
 respawn();
}
/** A few seconds of running, jumping, swimming, shooting, bombing and turning, the same every time. */
function playThrough(course:Course){
 open(course);
 const story:string[]=[];
 for(let i=0;i<900;i++){
  const beat=i%240,aim=i*.013;
  simulate({stick:{aiming:true,aimX:Math.cos(aim),aimY:Math.sin(aim)},firing:beat<90,bombHeld:beat>150&&beat<170,bombReleased:beat===170,
   moves:{...still.moves,move:i%400<260?1:-1,fluid:beat>95&&beat<145,jump:beat%60<12,jumpPressed:beat%60===0,jumpReleased:beat%60===12}});
  if(i%310===309&&!p.dead)turnRoom(1);
  if(p.dead)respawn(true);
  if(i%30===0)story.push(JSON.stringify([packState(room,p),room.view,game.enemies.map(e=>[e.x,e.z,e.hp,e.timer]),game.shots.map(s=>[s.x,s.y]),
   room.stamps.length]));
 }
 return story;
}
test('the whole game plays without a page, and the same moves always give the same result',()=>{
 for(const course of [courses[0],courses[4],courses[9]]){
  const first=playThrough(course);
  assert.deepEqual(playThrough(course),first);
  assert.ok(room.stamps.length>10,'she painted something');
 }
});

const yard:Course={name:'Yard',square:true,start:{x:0,y:0},puzzles:[],enemies:[],crates:[{x:4,y:0,z:-6}],
 platforms:[[-12,0,24,1,null,null,0,24]]};
test('nothing in the world moves when the room turns',()=>{
 open({...yard,enemies:[{kind:'chum',x:-6,y:0,z:5}]});
 placePlayer(2,0,3);p.ground=room.surfaces[0].block;
 const things=()=>[p,game.enemies[0],props.at(props.all[0])].map(thing=>({...(thing as unknown as {world:object}).world}));
 const before=things(),seen=new Set<string>();
 for(let i=0;i<4;i++){
  turnRoom(1);
  assert.deepEqual(things(),before);
  seen.add([p.x,p.z].join());
 }
 assert.equal(seen.size,4,'but each side sees her somewhere else');
 assert.deepEqual([p.x,p.z],[2,3]);
});

test('bombs and ink in the air go on exactly as thrown, whichever way the room turns',()=>{
 // A wall for the ink to hit, off to the side she faces.
 const walled:Course={...yard,crates:[],platforms:[...yard.platforms,[6,6,2,6,null,null,0,8]]};
 const flight=(turns:readonly (-1|1)[])=>{
  open(walled);
  placePlayer(0,0,0);
  simulate({...still,bombHeld:true});
  simulate({...still,bombReleased:true});
  for(let i=0;i<20;i++)simulate({...still,firing:true});
  assert.equal(game.bombs.length,1);assert.ok(game.shots.length>0);
  const {world}=game.bombs[0] as unknown as {world:{x:number;z:number}},from=world.x,shots=game.shots.length;
  for(const dir of turns)turnRoom(dir);
  assert.equal(game.shots.length,shots);
  const path:number[][]=[],inkOnWall=()=>room.stamps.filter(s=>s.solid===1&&s.side==='west').length;
  let y=0;
  for(let i=0;i<400&&game.bombs.length;i++){
   simulate(still);
   if(game.bombs.length)path.push([world.x,y=game.bombs[0].y,world.z]);
   if(i===60)assert.ok(inkOnWall()>0,'the ink reaches the wall');
  }
  assert.equal(game.bombs.length,0,'it still goes off');
  assert.ok(world.x>from+1,'it keeps going');assert.ok(y>=0);
  return path;
 };
 const straight=flight([]);
 for(const turns of [[1],[-1],[1,1]] as const)assert.deepEqual(flight(turns),straight);
});

const twoLanes:Course={name:'Lanes',square:true,start:{x:-9,y:0,z:8},puzzles:[],enemies:[{kind:'chum',x:0,y:0,z:-6}],
 platforms:[[-12,0,24,1,null,null,0,24]]};
test('a Salmonid paints its own lane, unless Tune lets ink at another depth count',()=>{
 for(const byLane of [1,0]){
  tuning.salmonInkByLane=byLane;
  open(twoLanes);
  const deck=room.surfaces[0].block;
  // Its own ink covers the whole floor, but far in front of where it walks.
  for(let at=0;at<24;at+=1)room.splat(deck,'top',at,6,1.05,.9,3);
  const before=room.stamps.length;
  for(let i=0;i<120;i++)simulate(still);
  assert.equal(room.stamps.length>before,byLane===1);
 }
 tuning.salmonInkByLane=1;
});

test('a turn never changes a stroke, and every view can be worked out again from the strokes',()=>{
 playThrough(courses[4]);
 const stamps=structuredClone(room.stamps),cells=()=>JSON.stringify(room.surfaces.map(({block})=>[block.ink,block.trail?.left?.size]));
 for(let i=0;i<4;i++){
  const seen=cells(),rims=JSON.stringify(room.rimInk().map(({ink})=>ink));
  room.forgetLooks();
  turnRoom(1);turnRoom(-1);
  assert.equal(cells(),seen);
  assert.equal(JSON.stringify(room.rimInk().map(({ink})=>ink)),rims);
  turnRoom(1);
 }
 assert.deepEqual(room.stamps,stamps);
});

test('ink, broken crates and beaten monsters last through a respawn and a turn',()=>{
 open(courses[4]);
 room.splat(room.surfaces[1].block,'top',5,0,1,.9,1);
 const [crate]=props.crates.keys(),stamps=structuredClone(room.stamps),left=props.crates.size-1;
 props.damage([],crate,3);
 for(const enemy of game.enemies)enemy.hp=0;
 for(const again of [()=>respawn(true),()=>turnRoom(1),()=>respawn()]){
  again();
  assert.deepEqual(room.stamps,stamps);
  assert.equal(props.crates.size,left);
  assert.ok(game.enemies.every(enemy=>enemy.hp===0));
 }
});
