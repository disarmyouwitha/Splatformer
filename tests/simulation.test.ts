import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {courses,type Course,type EnemyKind} from '../src/maps.ts';
import {enemyStats} from '../src/enemy-stats.ts';
import {packState} from '../src/depth-report.ts';
import {clearSight,wallsAt} from '../src/sim/contacts.ts';
import {spawnEnemy,updateEnemies} from '../src/sim/enemies.ts';
import {startLevel} from '../src/sim/campaign.ts';
import {bombObjectives,course,exitGoal,exitReady,placePlayer,props,room,setLevel} from '../src/sim/level.ts';
import {respawn,respawnTime} from '../src/sim/respawn.ts';
import {game,onNews,p,tuning,type Enemy,type News} from '../src/sim/state.ts';
import {simulate,STEP,type Controls} from '../src/sim/step.ts';
import {inkBlast,spawnShot,updateShots} from '../src/sim/weapons.ts';
import {CELL,groundInkOwner,hostileInkOwner} from '../src/physics.ts';
import {BEHIND} from '../src/room.ts';
import {ambushLeft,roomLocked,turnRoom} from '../src/sim/turn.ts';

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
  if(p.dead)respawn();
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
test('a Salmonid paints its own lane, even where ink at another depth lines up',()=>{
 open(twoLanes);
 const deck=room.surfaces[0].block;
 // Its own ink covers the whole floor, but far in front of where it walks.
 for(let at=0;at<24;at+=1)room.splat(deck,'top',at,6,1.05,.9,3);
 const before=room.stamps.length;
 for(let i=0;i<120;i++)simulate(still);
 assert.ok(room.stamps.length>before);
});

test('monsters hit her at any depth of their floor, with FEZ depth on or off',()=>{
 for(const fezDepth of [0,1])for(const gap of [0,8])for(const kind of ['smallfry','chum','cohock','goldie','scrapper','maws'] as const){
  tuning.fezDepth=fezDepth;
  open({...twoLanes,start:{x:-11,y:0,z:0},enemies:[{kind,x:5,y:0,z:-6,range:0}]});
  placePlayer(5,0,-6+gap);game.leftSpawn=true;game.invuln=0;
  let hit=false;
  for(let i=0;i<700&&!hit;i++){simulate(still);hit=game.invuln>.8;}
  assert.ok(hit,`${kind}, ${gap} m away in depth, FEZ depth ${fezDepth}`);
 }
 tuning.fezDepth=0;
});

test('the spawn shield pushes monsters away only in its own lane',()=>{
 for(const z of [0,8]){
  open({...twoLanes,start:{x:0,y:0,z:0},enemies:[{kind:'chum',x:.5,y:0,z,range:0}]});
  placePlayer(-10,3,0);
  for(let i=0;i<5;i++)simulate(still);
  assert.equal(Math.abs(game.enemies[0].x-.5)>.3,z===0,`monster at depth ${z}`);
 }
});

test('the room can turn with monsters alive, and a locked one never turns',()=>{
 for(const enemies of [[],[{kind:'chum',x:10,y:0,z:-10}]] as Course['enemies'][]){
  open({...twoLanes,enemies});
  assert.equal(roomLocked(),false);
  tuning.lockRoom=1;assert.equal(roomLocked(),true);tuning.lockRoom=0;
 }
});

test('nothing touches a background block, with FEZ depth on or off',()=>{
 const scene=(coat:'background'|null):Course=>({...yard,crates:[],platforms:[[-12,0,24,1,null,null,0,24],[2,3,2,3,coat,null,0,24]]});
 for(const fezDepth of [0,1])for(const coat of ['background',null] as const){
  tuning.fezDepth=fezDepth;
  open(scene(coat));
  const solid=coat===null;
  placePlayer(0,0,0);simulate(still);
  for(let i=0;i<90;i++)simulate({...still,moves:{...still.moves,move:1}});
  assert.equal(p.x<2,solid,'walking');
  placePlayer(3,5,0);
  for(let i=0;i<120;i++)simulate(still);
  assert.equal(p.y,solid?3:0,'landing');
  room.splat(room.surfaces[1].block,'left',1,0,1,1,1);
  assert.equal(room.stamps.some(s=>s.solid===1),solid,'ink');
  assert.equal(room.hiddenAt(3,1,-12.5),solid,'cover');
  assert.equal(!!room.surfaces[1].background,!solid,'but it still shows');
 }
 tuning.fezDepth=0;
});

test('a monster walks past a crate in another lane, with FEZ depth on or off',()=>{
 for(const fezDepth of [0,1])for(const z of [9,-9]){
  tuning.fezDepth=fezDepth;
  open({...yard,start:{x:-11,y:0,z:0},crates:[{x:3,y:0,z}],enemies:[{kind:'chum',x:0,y:0,z:-9}]});
  assert.equal(wallsAt(-9).some(b=>props.isCrate(b)),z===-9);
 }
 tuning.fezDepth=0;
});

test('a bomb goes up in front of a ledge behind it, as she does, and hits it with FEZ depth on',()=>{
 for(const fezDepth of [0,1])for(const [z,passes] of [[-8,!fezDepth],[8,false]] as const){
  tuning.fezDepth=fezDepth;
  open({...yard,crates:[],platforms:[[-12,0,24,1,null,null,0,4],[-2,4,4,1,null,null,z,2]]});
  placePlayer(0,0,0);simulate(still);
  simulate({...still,bombHeld:true});simulate({...still,bombReleased:true});
  const [bomb]=game.bombs;bomb.vx=0;bomb.vy=12;
  let peak=0;
  for(let i=0;i<120&&game.bombs.length;i++){simulate(still);peak=Math.max(peak,bomb.y);}
  assert.equal(peak>3.1,passes,`ledge at ${z}, FEZ depth ${fezDepth}: ${peak}`);
 }
 tuning.fezDepth=0;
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
 for(const again of [()=>respawn(),()=>turnRoom(1)]){
  again();
  assert.deepEqual(room.stamps,stamps);
  assert.equal(props.crates.size,left);
  assert.ok(game.enemies.every(enemy=>enemy.hp===0));
 }
});

test('a wall between them keeps her safe from monsters, whatever the turn lock and FEZ depth say',()=>{
 for(const lockRoom of [0,1])for(const fezDepth of [0,1])for(const covered of [false,true]){
  tuning.lockRoom=lockRoom;tuning.fezDepth=fezDepth;
  open({...yard,crates:[],start:{x:-11,y:0,z:0},enemies:[{kind:'sentry',x:-3,y:0,z:-3,range:0}],
   platforms:[...yard.platforms,[-1,4,5,4,covered?null:'background',null,0,1]]});
  placePlayer(3,0,3);game.invuln=0;
  const enemy=game.enemies[0];enemy.timer=0;
  assert.equal(clearSight({x:-3,y:1,z:-3},{x:3,y:.5,z:3}),!covered);
  updateEnemies(1/120);
  assert.equal(game.shots.length===0,covered);
  if(covered)assert.equal(enemy.attention.lastSeen,null);
  else assert.equal(game.shots[0].z,fezDepth?p.z:enemy.z);
  game.shots.length=0;
  spawnShot(2.9,.5,12,0,true,false,0,false,1,-3);
  updateShots(1/120);
  assert.equal(p.health===100,covered);
 }
 tuning.fezDepth=tuning.lockRoom=0;
});

test('a wall shields her from a monster blast, with FEZ depth on or off',()=>{
 for(const lockRoom of [0,1])for(const fezDepth of [0,1])for(const covered of [false,true]){
  tuning.lockRoom=lockRoom;tuning.fezDepth=fezDepth;
  open({...yard,crates:[],start:{x:-11,y:0,z:0},platforms:[...yard.platforms,[-.1,4,.2,4,covered?null:'background',null,0,24]]});
  placePlayer(.8,0,0);game.invuln=0;
  spawnShot(-.6,.3,0,-60,true,false,0,true,1,0);
  updateShots(1/60);
  assert.equal(game.shots.length,0,'it went off');
  assert.equal(p.health===100,covered,`lock ${lockRoom}, FEZ ${fezDepth}, wall ${covered}`);
 }
 tuning.fezDepth=tuning.lockRoom=0;
});

test('with FEZ depth on, a monster the view hides cannot see her, and one that shows can',()=>{
 for(const fezDepth of [1,0])for(const [front,hides] of [[4,true],[-4,false]] as const){
  tuning.fezDepth=fezDepth;
  // The wall covers the monster's part of the screen from the front, or stands behind it.
  open({...yard,crates:[],enemies:[{kind:'sentry',x:-3,y:0,z:0,range:0}],
   platforms:[...yard.platforms,[-4,4,2,4,null,null,front,1]]});
  placePlayer(4,0,0);game.invuln=0;game.enemies[0].timer=0;
  updateEnemies(1/120);
  assert.equal(game.shots.length===0,!!fezDepth&&hides,`FEZ ${fezDepth}, wall at ${front}`);
 }
 tuning.fezDepth=0;
});

test('monster ink stops at the near face of a wall and a blast cannot paint the far side',()=>{
 open({...yard,crates:[],platforms:[...yard.platforms,[-.1,3,.2,3,null,null,0,2],[.5,3,1,3,null,null,0,2]]});
 placePlayer(2,0,0);
 spawnShot(-.2,1,24,0,true,false,0,false,1,0);
 updateShots(1/120);
 assert.equal(game.shots.length,0);
 assert.equal(room.stamps[0].solid,1);
 inkBlast(-.2,1,2,3,0);
 assert.ok(!room.stamps.some(mark=>mark.solid===2));
});

/** Everything the rules announce while something happens, without a page to act on it. */
function hear(act:()=>void){
 const heard:News['type'][]=[];
 onNews(({type})=>heard.push(type));
 try{act();}finally{onNews(()=>{});}
 return heard;
}
const squid:Controls={...still,moves:{...still.moves,fluid:true}};
/** Does what the exit asks for, and stands her on it. */
function reachExit(){
 for(const e of game.enemies)e.hp=0;
 game.checkpoint=course().puzzles.length-1;
 bombObjectives.add(course().puzzles.length-1);
 props.doors.clear();
 const {x,y,z=0}=exitGoal()!;
 placePlayer(x,y+.02,z);
 assert.ok(exitReady(),`the exit of ${course().name} is open`);
}
test('the campaign plays from the first level to the end without a page',()=>{
 const visited:number[]=[];
 startLevel(0);game.active=true;
 while(!game.complete){
  const at=game.courseIndex;
  visited.push(at);
  // The bonus level may be free play.
  if(!exitGoal())break;
  reachExit();
  const heard=hear(()=>{for(let i=0;i<720&&!game.complete&&!(game.courseIndex!==at&&!game.launch);i++)simulate(squid);});
  const big=heard.filter(type=>['launch','opened','arriving','landed','finished'].includes(type));
  assert.deepEqual(big,game.complete?['launch','finished']:['launch','opened','arriving','landed']);
  if(game.complete)break;
  assert.equal(game.courseIndex,at+1);
  assert.deepEqual([game.checkpoint,game.deaths,game.launchCharge],[0,0,0]);
  assert.ok(Math.hypot(p.x-room.start.x,p.y-room.start.y)<.1,'she lands at the start');
 }
 assert.deepEqual(visited,[0,1,2,3,4,5,6,7,8]);
 if(game.complete){
  const {x,y}=p;
  simulate(squid);
  assert.deepEqual([game.active,p.x,p.y,game.launch],[false,x,y,null],'nothing happens after the end');
 }
 startLevel(0);
 assert.equal(game.complete,false);
});

test('a level without an exit is free play',()=>{
 open({...yard,puzzles:[]});
 const heard=hear(()=>{for(let i=0;i<400;i++)simulate(squid);});
 assert.ok(!heard.includes('launch'));
 assert.deepEqual([exitReady(),game.launch,game.launchCharge,game.checkpoint],[false,null,0,0]);
});

test('a death counts once, and she is back at the spawner after a while, without a page',()=>{
 startLevel(9);
 placePlayer(500,-10.5,0);
 let steps=0;
 const heard=hear(()=>{do simulate(still);while(p.dead&&++steps<1000);});
 assert.equal(game.deaths,1);
 assert.ok(Math.abs(steps*STEP-respawnTime)<2*STEP,`${steps} steps`);
 assert.equal(heard.filter(type=>type==='died').length,1);
 assert.equal(heard.filter(type=>type==='respawned').length,1);
 assert.deepEqual([p.x,p.health],[room.start.x,100]);
});

test('play waits while the room turns',()=>{
 startLevel(9);
 game.viewTurn=3*STEP;
 const {elapsed}=game;
 for(let i=0;i<3;i++)simulate(still);
 assert.equal(game.elapsed,elapsed);assert.ok(game.viewTurn<1e-9);
 game.viewTurn=0;simulate(still);
 assert.ok(game.elapsed>elapsed);
});

const openYard=(kind:EnemyKind,range=0,x=-4):Enemy=>{
 open({...twoLanes,platforms:[[-15,0,30,1,null,null,0,30]],start:{x:-12,y:0,z:0},enemies:[{kind,x:0,y:0,z:0,range}]});
 placePlayer(x,0,0);game.leftSpawn=true;game.invuln=99;
 return game.enemies[0];
};
test('turning the room never bares the back of a stunned Scrapper',()=>{
 for(const fezDepth of [0,1])for(const turns of [0,1,2,3,4]){
  tuning.fezDepth=fezDepth;
  const e=openYard('scrapper');
  for(let i=0;i<5;i++)simulate(still);
  assert.equal(e.facing,'left','it faces her');
  e.stun=4.5;
  for(let i=0;i<turns;i++){turnRoom(1);simulate(still);}
  assert.equal(e.facing,['left','away','right','toward','left'][turns]);
  // From her side, and from the far one.
  for(const far of [false,true]){
   const hp=e.hp,side=(turns===2?1:-1)*(far?-1:1);
   spawnShot(e.x+side*1.5,.8,-side*18,0,false,false,0,false,1,e.z);
   for(let i=0;i<20;i++)simulate(still);
   assert.equal(e.hp<hp,far&&turns%2===0,`FEZ depth ${fezDepth}, ${turns} turns, ${far?'far':'her'} side`);
  }
 }
 tuning.fezDepth=0;
});

test('a monster keeps facing the same way in the world until it moves or notices her',()=>{
 for(const kind of ['drone','rival','sentry','lobber','boss','chum','smallfry','cohock','goldie','maws','scrapper'] as const){
  const e=openYard(kind);
  // She is on another floor, out of reach and out of sight.
  game.enemies[0].attention.lastSeen=null;placePlayer(-400,-300,0);
  const first=e.facing;
  for(let turn=1;turn<=4;turn++){
   room.rotate(p,1);
   updateEnemies(STEP);updateEnemies(STEP);
   const order=['right','toward','left','away'],at=(order.indexOf(first)+turn)%4;
   assert.equal(e.facing,order[at],`${kind} after ${turn} turns`);
  }
 }
});

test('once it walks, a monster faces the way it goes on screen, whatever turns came before',()=>{
 for(const kind of ['chum','smallfry','cohock','goldie','scrapper','rival'] as const)for(const turns of [0,1,2,3,4,5,6]){
  const e=openYard(kind,4);
  placePlayer(-400,-300,0);
  for(let i=0;i<90;i++){game.elapsed+=STEP;updateEnemies(STEP);}
  for(let i=0;i<turns;i++){room.rotate(p,1);updateEnemies(STEP);}
  let steps=0;const ways=new Set<number>();
  for(let i=0;i<1500;i++){
   const {x}=e;
   game.elapsed+=STEP;updateEnemies(STEP);
   if(!e.moving||Math.abs(e.x-x)<1e-6)continue;
   steps++;ways.add(e.direction);
   assert.equal(e.facing,e.x>x?'right':'left',`${kind} after ${turns} turns`);
  }
  // From the side, this one has no patrol, so it waits there.
  if(turns%2)continue;
  assert.ok(steps>200&&ways.size===2,`${kind} after ${turns} turns patrols both ways: ${steps}`);
 }
});

const walk=(move:number,fluid=false):Controls=>({...still,moves:{...still.moves,move,fluid}});
const level=(platforms:Course['platforms'],enemies:Course['enemies']=[]):Course=>({...twoLanes,platforms,start:{x:-12,y:0,z:0},enemies});
/** Rooms count from the middle of their first platform. */
const inRoom=(platforms:Course['platforms'],x:number)=>x-platforms[0][0]-platforms[0][2]/2;
/** The enemy ink she feels where she stands, or 0. */
const felt=()=>hostileInkOwner(p);
test('enemy ink lines up across an open floor, but not through a wall or over a gap between platforms',()=>{
 const floor:Course['platforms'][number]=[-15,0,30,1,null,null,0,8],wall:Course['platforms'][number]=[-1,4,2,4,null,null,0,8];
 const cases:[string,Course['platforms'],boolean][]=[
  ['open floor',[floor],true],['a wall between',[floor,wall],false],
  ['a top-only wall between',[floor,[...wall.slice(0,8),{topOnly:true}] as unknown as typeof wall],false],
  ['a wall with a way round it',[floor,[-1,4,2,4,null,null,-2,4]],true],
  ['two platforms that touch',[[-15,0,15,1,null,null,0,8],[0,0,15,1,null,null,0,8]],true],
  ['a gap between platforms',[[-15,0,13,1,null,null,0,8],[2,0,13,1,null,null,0,8]],false]];
 for(const fezDepth of [0,1])for(const owner of [1,2,3])for(const [name,platforms,reaches] of cases){
  tuning.fezDepth=fezDepth;
  open(level(platforms));game.leftSpawn=true;
  const at=inRoom(platforms,5),{block}=room.surfaces.find(s=>s.block.x<=at&&s.block.x+s.block.w>=at&&Math.abs(s.block.y+s.block.h)<.01)!;
  // Past the end of the short wall, so the way round is clear there.
  for(let z=-3.5;z<4;z+=.5)room.splat(block,'top',at-block.x,z,.8,.8,owner);
  placePlayer(inRoom(platforms,-5),0,name.includes('way round')?2:0);
  for(let i=0;i<10;i++)simulate(still);
  assert.equal(felt(),0,`${name}: nothing under her before the turn`);
  for(const way of [1,-1] as const){
   turnRoom(way);
   simulate(still);
   const ink=groundInkOwner(p);
   if(owner===1)assert.equal(ink,1,`${name}: her own ink lines up as before`);
   else assert.equal(felt(),reaches?owner:0,`${name}, ink ${owner}, FEZ depth ${fezDepth}, turned ${way}`);
   turnRoom(-way as 1|-1);
  }
 }
 tuning.fezDepth=0;
});

test('her ink that is only behind a wall is marked at the front edge, until she paints in front of it too',()=>{
 open(level([[-15,0,30,1,null,null,0,8],[-1,4,2,4,null,null,0,2]]));
 const floor=room.surfaces[0].block,marked=(at:number)=>!!room.rimInk()[0].behind.top?.has(Math.floor((at-floor.x)/CELL)),ink=(at:number)=>room.rimInk()[0].ink.top[Math.floor((at-floor.x)/CELL)];
 room.splat(floor,'top',-floor.x,-3,3,.5,1);
 assert.deepEqual([ink(0),marked(0)],[1,true]);assert.deepEqual([ink(2),marked(2)],[1,false],'no wall in front of it there');
 room.splat(floor,'top',-floor.x,3,3,.5,1);assert.equal(marked(0),false);
 room.splat(floor,'top',-floor.x,-3,3,.5,1);assert.equal(marked(0),false,'the ink in front is still there');
 room.splat(floor,'top',-floor.x,3,3,.5,2);assert.deepEqual([ink(0),marked(0)],[2,false]);
});

test('enemy ink behind a wall shows at the front edge as hers does, wherever she is',()=>{
 for(const owner of [2,3]){
  open(level([[-15,0,30,1,null,null,0,8],[-1,4,2,4,null,null,0,2]]));game.leftSpawn=true;
  const floor=room.surfaces[0].block,cell=(at:number)=>Math.floor((at-floor.x)/CELL),shown=(at:number)=>room.edgeInk(0,'top')[cell(at)];
  const stand=(z:number)=>{placePlayer(0,0,z);p.ground=floor;simulate(still);};
  room.splat(floor,'top',-floor.x,-3,1,.5,owner);
  stand(-3);assert.equal(felt(),owner);assert.equal(shown(0),owner|BEHIND,'she is in it, behind the wall');
  stand(3);assert.equal(felt(),0);assert.equal(shown(0),owner|BEHIND,'it shows from in front of the wall too, where it does not reach her');
  assert.equal(shown(9),0,'and there is none over here');
  // Ink in front of the wall is no longer a secret, and her own behind it still counts from both sides.
  room.splat(floor,'top',-floor.x,3,1,.5,owner);assert.equal(shown(0),owner);
  room.splat(floor,'top',-floor.x,3,1,.5,1);stand(-3);assert.equal(shown(0),1);
 }
});

test('enemy ink on her own side of a wall counts, and only until she goes round it',()=>{
 open(level([[-15,0,30,1,null,null,0,12],[-3,4,6,4,null,null,0,2]]));game.leftSpawn=true;
 const {block}=room.surfaces[0];
 for(let at=8;at<22;at+=.5)room.splat(block,'top',at,-4,.8,.8,2);
 const feel=(x:number,z:number)=>{placePlayer(x,0,z);p.ground=block;room.feelFrom(z);return groundInkOwner(p);};
 assert.equal(feel(0,-3),2);assert.equal(feel(0,3),0);assert.equal(feel(-5,3),2);assert.equal(feel(0,-3),2);
 // Newer ink of hers still covers it, from either side.
 for(let at=8;at<22;at+=.5)room.splat(block,'top',at,3,.8,.8,1);
 assert.equal(feel(0,-3),1);assert.equal(feel(0,3),1);
});

test('a monster blocks walking and swimming at any depth of its platform, and a jump or a roll gets past',()=>{
 const floor:Course['platforms'][number]=[-15,0,30,1,'friendly',null,0,8];
 for(const fezDepth of [0,1])for(const kind of ['scrapper','chum','rival'] as const)for(const lane of [0,3])for(const how of ['walk','swim','jump'] as const){
  tuning.fezDepth=fezDepth;
  open(level([floor],[{kind,x:0,y:0,z:0,range:0}]));
  const e=game.enemies[0];
  placePlayer(-4,0,lane);game.leftSpawn=true;
  // It stands still, and does nothing to her.
  const hold=()=>{e.x=0;e.z=0;e.timer=9;e.attackTime=0;if(kind==='scrapper')e.stun=9;e.deck=0;game.invuln=9;p.health=100;};
  for(let i=0;i<30;i++){hold();simulate(still);}
  for(let i=0;i<240;i++){
   hold();
   const near=p.x>-3.2&&p.x<3,start=how==='jump'&&near&&!!p.ground;
   simulate({...walk(1,how==='swim'),moves:{...walk(1,how==='swim').moves,jump:how==='jump'&&near,jumpPressed:start}});
  }
  const name=`${kind}, ${how}, ${lane} m away in depth, FEZ depth ${fezDepth}: ${p.x}`;
  assert.equal(p.x>1.5,how==='jump',name);
  if(how!=='jump')assert.ok(p.x<-.8&&p.x>-2,name);
 }
 tuning.fezDepth=0;
});

test('a monster does not block her from behind a wall, from another platform, or once she is inside it',()=>{
 const past=(platforms:Course['platforms'],x:number,z:number,from:number,turn:boolean)=>{
  open(level(platforms,[{kind:'scrapper',x,y:0,z,range:0}]));
  const e=game.enemies[0];
  placePlayer(inRoom(platforms,from),0,3.5);game.leftSpawn=true;
  for(let i=0;i<20;i++){e.stun=9;simulate(still);}
  if(turn){turnRoom(1);for(let i=0;i<5;i++){e.stun=9;simulate(still);}}
  const way=turn?Math.sign(e.x-p.x)||1:1,start=p.x;
  for(let i=0;i<200;i++){e.stun=9;game.invuln=9;if(Math.abs(p.x-start)<3)simulate(walk(way));}
  return Math.abs(p.x-start);
 };
 const long=(x:number,w:number):Course['platforms'][number]=>[x,0,w,1,'friendly',null,0,12];
 assert.ok(past([long(-15,30),[-2,4,4,4,null,null,0,5]],0,-4,-1.8,false)>2.5,'a wall between');
 assert.ok(past([long(-15,10),long(2,13)],8,0,-8,true)>2.5,'another platform');
 assert.ok(past([long(-15,30)],5,0,-8,true)<2.6,'the same platform');
 // Inside it, she gets out either way.
 for(const way of [-1,1]){
  open(level([long(-15,30)],[{kind:'scrapper',x:0,y:0,z:0,range:0}]));
  placePlayer(way*.2,0,0);game.leftSpawn=true;
  for(let i=0;i<200;i++){game.enemies[0].stun=9;game.invuln=9;simulate(walk(way));}
  assert.ok(p.x*way>2);
 }
});

test('a squid roll carries her past a monster',()=>{
 for(const fezDepth of [0,1])for(const lane of [0,3]){
  tuning.fezDepth=fezDepth;
  open(level([[-15,0,30,1,'friendly',null,0,8]],[{kind:'scrapper',x:0,y:0,z:0,range:0}]));
  placePlayer(-2,0,lane);game.leftSpawn=true;
  const hold=()=>{game.enemies[0].stun=9;game.invuln=9;};
  // She swims away from it, then turns back with a jump.
  for(let i=0;i<50;i++){hold();simulate(walk(-1,true));}
  let rolled=false;
  for(let i=0;i<120;i++){
   hold();
   const c=walk(1,true);
   simulate({...c,moves:{...c.moves,jump:i<40,jumpPressed:i===2}});
   rolled||=p.rollTime>0;
   if(rolled&&p.ground&&p.rollTime<=0)break;
  }
  assert.ok(rolled,'she rolls');
  for(let i=0;i<60;i++){hold();simulate(walk(1,true));}
  assert.ok(p.x>1.3,`lane ${lane}, FEZ depth ${fezDepth}: ${p.x}`);
 }
 tuning.fezDepth=0;
});

test('a monster at the end of its floor turns to her when she stands behind it',()=>{
 for(const fezDepth of [0,1])for(const kind of ['scrapper','chum','cohock'] as const)for(const way of [-1,1]){
  tuning.fezDepth=fezDepth;
  // The spawn shield is at the other end.
  open({...level([[-15,0,30,1,'friendly',null,0,6]],[{kind,x:0,y:0,z:0,range:0}]),start:{x:way*-10,y:0,z:0}});
  const e=game.enemies[0],{block}=room.surfaces[0],edge=way<0?block.x:block.x+block.w;
  // As close to the edge as it can get, with its back to her.
  e.x=edge-way*(kind==='scrapper'?.82:enemyStats[kind].width*.38);e.direction=-way;e.timer=0;
  placePlayer(edge-way*.05,0,0);p.ground=block;game.leftSpawn=true;game.invuln=0;
  let hit=false;
  for(let i=0;i<240&&!hit;i++){simulate(still);hit=game.invuln>.8;}
  assert.ok(hit,`${kind}, ${way<0?'left':'right'} edge, FEZ depth ${fezDepth}`);
 }
 tuning.fezDepth=0;
});

test('the trail of a Scrapper reaches the front of its body, and is as deep as it is wide',()=>{
 for(const way of [-1,1]){
  open(level([[-15,0,30,1,null,null,0,6]],[{kind:'scrapper',x:0,y:0,z:0,patrol:{left:6,right:6}}]));
  const e=game.enemies[0];e.direction=way;placePlayer(-400,-300,0);
  let least=9,most=0;
  for(let i=0;i<400;i++){
   updateEnemies(STEP);
   const front=Math.max(...room.stamps.map(s=>{const m=room.inView(s);return (m.x-e.x)*way+m.across;}));
   if(i>100){least=Math.min(least,front);most=Math.max(most,front);}
  }
  assert.ok(least>.2&&most<.7,`${least} to ${most}`);
  assert.ok(room.stamps.every(s=>Math.abs(room.inView(s).deep-enemyStats.scrapper.width/2)<.01));
 }
});

test('walls mean the same to a monster as to her, with FEZ depth on or off',()=>{
 const wall=(top:number,z:number,depth:number,topOnly=false)=>[-1,top,2,top,null,null,z,depth,topOnly?{topOnly}:{}] as unknown as Course['platforms'][number];
 const cases:Record<string,Course['platforms']>={
  'floor in front, top-only':[wall(4,-1,4,true)],'floor in front, full':[wall(4,-1,4)],
  'as deep as the floor, top-only':[wall(4,0,6,true)],'as deep as the floor, full':[wall(4,0,6)],
  'low one in front':[wall(4,-1,4,true),wall(1,2.5,1,true)],'low one in front, both full':[wall(4,-1,4),wall(1,2.5,1)],
  'tall one in front':[wall(4,-1,4,true),wall(2,2.5,1,true)],'tall one in front, both full':[wall(4,-1,4),wall(2,2.5,1)],
  'only a low one, nearer':[wall(1,2.5,1)],'only a tall one, nearer':[wall(2,2.5,1)],'only a tall top-only one, nearer':[wall(2,2.5,1,true)],
  'only one behind, full':[wall(4,-2.5,1)],'only one behind, top-only':[wall(4,-2.5,1,true)]};
 for(const [name,walls] of Object.entries(cases))for(const fezDepth of [0,1])for(const way of [1,-1] as const){
  tuning.fezDepth=fezDepth;
  const platforms=[[-15,0,30,1,null,null,0,6],...walls] as Course['platforms'];
  open(level(platforms));game.leftSpawn=true;placePlayer(-way*5,0,0);p.ground=room.surfaces[0].block;
  for(let i=0;i<260;i++)simulate(walk(way));
  const her=p.x*way>1.5,lane=p.z;
  for(const kind of ['chum','smallfry','cohock','goldie','scrapper','rival','drone'] as const){
   open(level(platforms,[{kind,x:-way*5,y:0,z:0,patrol:{left:way>0?1:11,right:way>0?11:1}}]));
   const e=game.enemies[0];placePlayer(-400,-300,0);
   let most=-9,its=0;
   // Once it is past, or has had time to get there, the answer is in.
   for(let i=0;i<2400&&most<1.6;i++){game.elapsed+=STEP;updateEnemies(STEP);if(e.x*way>most){most=e.x*way;its=e.z;}}
   const label=`${kind}, ${name}, going ${way}, FEZ depth ${fezDepth}`;
   assert.equal(most>1.5,her,`${label}: it got to ${most}, she ${her?'passes':'stops'}`);
   if(her)assert.ok(Math.abs(its-lane)<.01,`${label}: lane ${its}, hers ${lane}`);
  }
 }
 tuning.fezDepth=0;
});

test('on MONSTER WALLS a long patrol brings the Chum round the wall to her, and it hits her there',()=>{
 const course=structuredClone(courses[15]),chum=course.enemies.find(e=>e.kind==='chum')!;
 course.platforms[2][8]={...course.platforms[2][8],topOnly:true};
 chum.patrol={left:9.5,right:2.5};course.enemies=[chum];
 open(course);placePlayer(-.5,0,2.39);p.ground=room.surfaces[0].block;game.leftSpawn=true;
 let hit=false;
 for(let i=0;i<2400&&!hit;i++){simulate(still);hit=game.invuln>.8;}
 assert.ok(hit);
});

test('a monster waiting beside a wall does not flick between lanes',()=>{
 for(const x of [-.8,0,.8,-3,3]){
  open(level([[-15,0,30,1,null,null,0,6],[-1,4,2,4,null,null,-.5,5,{topOnly:true}] as unknown as Course['platforms'][number]],
   [{kind:'chum',x:4,y:0,z:0,patrol:{left:8,right:2}}]));
  const e=game.enemies[0];game.leftSpawn=true;
  let changes=0,{z}=e;
  for(let i=0;i<2400;i++){
   placePlayer(x,0,2.39);p.ground=room.surfaces[0].block;game.invuln=9;
   simulate(still);
   if(i>1200&&e.z!==z)changes++;
   z=e.z;
  }
  assert.ok(changes<2,`her at ${x}: ${changes}`);
 }
});

test('a monster does not hit her through a wall, or from another platform that lines up',()=>{
 const floor=[-15,0,30,1,null,null,0,16],apart=[[-15,0,30,1,null,null,-5,6],[-15,0,30,1,null,null,5,6]];
 const cases=[['open floor',[floor],true],['a wall between',[floor,[-15,4,30,4,null,null,0,1]],false],
  ['a top-only wall between',[floor,[-15,4,30,4,null,null,0,1,{topOnly:true}]],false],['another platform',apart,false]] as unknown as
  [string,Course['platforms'],boolean][];
 for(const fezDepth of [0,1])for(const kind of ['smallfry','chum','cohock','goldie','scrapper','maws'] as const)for(const [name,platforms,hits] of cases){
  tuning.fezDepth=fezDepth;
  open(level(platforms,[{kind,x:5,y:0,z:-5,range:0}]));
  const {z}=game.enemies[0],{surfaces}=room,near=surfaces.at(-1)!;
  const deep=name==='another platform'?near.z:z+10;
  placePlayer(5,0,deep);p.ground=(name==='another platform'?near:surfaces[0]).block;game.leftSpawn=true;game.invuln=0;
  let hit=false;
  for(let i=0;i<700&&!hit;i++){simulate(still);hit=game.invuln>.8;}
  assert.equal(hit,hits,`${kind}, ${name}, FEZ depth ${fezDepth}`);
 }
 tuning.fezDepth=0;
});

test('respawning turns the room back to South and never moves her off the spot, in every level',()=>{
 for(const fezDepth of [0,1])for(const course of courses)for(let checkpoint=0;checkpoint<=course.puzzles.length;checkpoint++)for(const turns of [1,2,3]){
  tuning.fezDepth=fezDepth;
  open({...course,enemies:[],drains:[]});
  for(let i=0;i<turns;i++)turnRoom(1);
  game.checkpoint=checkpoint;
  respawn();
  assert.equal(room.view,0);
  const {x,z}=p,name=`${course.name}, checkpoint ${checkpoint}, FEZ depth ${fezDepth}, ${turns} turns`;
  for(let i=0;i<60;i++){game.checkpoint=checkpoint;simulate(still);}
  assert.ok(!p.dead&&Math.hypot(p.x-x,p.z-z)<.5,`${name}: ${x}, ${z} to ${p.x}, ${p.z}`);
 }
 tuning.fezDepth=0;
});

test('in a locked room she respawns in the same view, at the same spot in the world, in every level',()=>{
 for(const fezDepth of [0,1])for(const course of courses)for(let checkpoint=0;checkpoint<=course.puzzles.length;checkpoint++)for(const turns of [1,2,3]){
  tuning.fezDepth=fezDepth;tuning.lockRoom=0;
  open({...course,enemies:[],drains:[]});
  for(let i=0;i<turns;i++)turnRoom(1);
  game.checkpoint=checkpoint;tuning.lockRoom=1;
  respawn();
  assert.equal(room.view,turns);
  for(let i=0;i<60;i++){game.checkpoint=checkpoint;simulate(still);}
  const spot=checkpoint?room.puzzles[checkpoint-1]:room.start,name=`${course.name}, checkpoint ${checkpoint}, FEZ depth ${fezDepth}, ${turns} turns`;
  assert.ok(!p.dead&&Math.hypot(p.x-spot.x,p.z-(spot.z??0))<.5,`${name}: ${spot.x}, ${spot.z} to ${p.x}, ${p.z}`);
 }
 tuning.fezDepth=tuning.lockRoom=0;
});

test('dying brings her back at the last checkpoint she reached, or at the start before that',()=>{
 for(const checkpoint of [0,1,2]){
  open({...courses[0],enemies:[]});
  game.checkpoint=checkpoint;
  placePlayer(-400,-300,0);
  for(let i=0;i<600&&!p.dead;i++)simulate(still);
  assert.ok(p.dead);
  for(let i=0;i<400&&p.dead;i++)simulate(still);
  const spot=checkpoint?room.puzzles[checkpoint-1]:room.start;
  assert.ok(!p.dead&&Math.abs(p.x-spot.x)<.1&&Math.abs(p.y-spot.y)<.1,`checkpoint ${checkpoint}: ${p.x}, ${p.y}`);
 }
});

test('from the side a monster walks its patrol from back to front, and goes back to the other one after another turn',()=>{
 for(const kind of ['chum','smallfry','cohock','goldie','scrapper','rival','drone'] as const)for(const turn of [1,-1] as const){
  open(level([[-15,0,30,1,null,null,0,24]],[{kind,x:0,y:0,z:0,patrol:{left:2,right:3,back:6,front:4}}]));
  const e=game.enemies[0];placePlayer(-400,-300,0);
  /** How far it gets, in the world: across the room and into its depth. */
  const roam=()=>{
   const far={left:0,right:0,back:0,front:0};let jump=0;
   for(let i=0;i<4800;i++){
    const {x,z}=e.world;
    game.elapsed+=STEP;updateEnemies(STEP);
    jump=Math.max(jump,Math.hypot(e.world.x-x,e.world.z-z));
    if(i>1200){far.left=Math.max(far.left,-e.world.x);far.right=Math.max(far.right,e.world.x);far.back=Math.max(far.back,-e.world.z);far.front=Math.max(far.front,e.world.z);}
   }
   return {...far,jump};
  };
  const near=(a:number,b:number,what:string)=>assert.ok(Math.abs(a-b)<.35,`${kind}, turned ${turn}, ${what}: ${a}, not ${b}`);
  const front=roam();near(front.left,2,'left');near(front.right,3,'right');
  turnRoom(turn);const side=roam();
  near(side.back,6,'back');near(side.front,4,'forward');
  assert.ok(side.jump<.12,`${kind} never jumps: ${side.jump}`);
  turnRoom(turn);const behind=roam();near(behind.left,2,'left from behind');near(behind.right,3,'right from behind');
 }
});

test('a sewer drain opens when she comes near, and the level stays locked until its monsters are beaten',()=>{
 const floor=[-15,0,30,1,null,null,0,24],wall=[3,4,1,4,null,null,0,24];
 const make=(platforms:unknown[][],kind:'chum'|'smallfry'='chum')=>{open({...level(platforms as Course['platforms']),drains:[{x:6,y:0,z:0,kind,count:2}]});game.leftSpawn=true;};
 const wait=(steps:number)=>{for(let i=0;i<steps;i++){game.invuln=9;simulate(still);}};
 const stand=(x:number,z=0,y=0)=>{placePlayer(x,y,z);if(!y)p.ground=room.surfaces.find(s=>s.block.x<=x&&s.block.x+s.block.w>=x&&Math.abs(s.block.y+s.block.h)<.01)!.block;};
 // Turning no longer opens one, and neither does standing too far off, above it, behind a wall or on another platform.
 make([floor]);stand(-5);turnRoom(1);turnRoom(-1);stand(1.5);wait(60);
 assert.equal(roomLocked(),false);assert.ok(game.drains[0].waiting);
 stand(6,5);wait(60);assert.ok(game.drains[0].waiting,'too far in depth');
 make([floor,wall]);stand(2.5);wait(60);assert.ok(game.drains[0].waiting,'a wall between');
 make([[-15,0,18,1,null,null,0,24],[4,0,10,1,null,null,0,24]]);stand(inRoom([[-15,0,18,1]],2.5));wait(60);assert.ok(game.drains[0].waiting,'another platform');
 // From any side.
 for(const turns of [0,1,2,3]){
  make([floor]);for(let i=0;i<turns;i++)turnRoom(1);
  const d=game.drains[0];placePlayer(d.x+2,0,d.z+2);p.ground=room.surfaces[0].block;
  simulate(still);
  assert.ok(roomLocked()&&ambushLeft()===2,`turned ${turns}: locked from the first rattle`);
  wait(300);
  assert.equal(game.enemies.length,2);assert.equal(ambushLeft(),2);
  game.enemies[0].hp=0;assert.equal(roomLocked(),true);
  // Dying does not get her out of it.
  const {view}=room;
  respawn();assert.equal(roomLocked(),true);assert.equal(room.view,view);
  game.enemies[1].hp=0;assert.equal(roomLocked(),false);
 }
 // Called off before anything dropped, it can open again.
 make([floor]);stand(4);simulate(still);assert.equal(roomLocked(),true);respawn();assert.equal(roomLocked(),false);assert.ok(game.drains[0].waiting);
 // Monsters placed in the level do not lock it.
 open(level([floor] as unknown as Course['platforms'],[{kind:'chum',x:8,y:0,z:0}]));assert.equal(roomLocked(),false);
});
