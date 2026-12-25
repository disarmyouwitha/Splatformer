import {block,paint,faceCellCenter,faceExposed,type Block,type Face} from './physics.ts';

export type EnemyKind='drone'|'rival'|'sentry'|'lobber'|'boss'|'chum'|'smallfry'|'cohock';
export type EnemySpawn={kind:EnemyKind;x:number;y:number;range?:number;patrol?:PatrolLimits};
export type PatrolLimits={left:number;right:number};
export function patrolLimits(enemy:EnemySpawn):PatrolLimits{
 const salmon=enemy.kind==='smallfry'||enemy.kind==='chum'||enemy.kind==='cohock';
 const range=enemy.range??(salmon?2.5:0);
 return enemy.patrol??{left:range,right:range};
}
export type Puzzle={x:number;y:number;name:string;tip:string;stealth?:boolean;guard?:number;ink?:{block:number;at:number}};
export type Platform=[x:number,top:number,width:number,height:number,coat?:'friendly'|'hostile'|'wall'|'sealed'];
export const crateSize=1.15,gateWidth=.8;
export type CrateSpawn={x:number;y:number;key?:boolean};
export type GateSpawn={x:number;y:number;height:number};
export type Course={name:string;start:{x:number;y:number};platforms:Platform[];puzzles:Puzzle[];enemies:EnemySpawn[];crates?:CrateSpawn[];gate?:GateSpawn};
export const courses:Course[]=[
 {name:'01 · Spiral Test Chamber',start:{x:1,y:0},
 platforms:[[-4,0,20,2,'friendly'],[21,0,12,2,'friendly'],[33,7,5,9,'wall'],
 [22,7.6,8,1,'friendly'],[12.8,9.6,6,1,'friendly'],[6,13,4.5,4.2,'friendly'],
 [-1.2,15,4.7,1.8,'friendly'],[-7.2,16.8,4,1,'friendly'],[-0.4,19,4.4,1,'friendly'],[9,19,23,3.4,'friendly']],
 puzzles:[
 {x:35,y:7,name:'01 / PAINT THE TOWER',tip:'Cross the runway, paint the tower face and swim up.'},
 {x:1.2171428571428577,y:15,name:'02 / ASCENDING SWITCHBACK',tip:'Reverse course across the rising ledges. Each landing gets narrower.'},
 {x:20,y:19,name:'03 / REFINERY GUARDIAN',tip:'Climb the last two small ledges, then defeat the guardian.',guard:3}],
 enemies:[{kind:'rival',x:26,y:7.6,range:2},{kind:'sentry',x:14.8,y:9.6},{kind:'lobber',x:8,y:13},{kind:'boss',x:26,y:19,range:4},{kind:'smallfry',x:14.8,y:0,range:1.2},{kind:'chum',x:27,y:0,range:3}]},
 {name:'02 · Ink Canal',start:{x:0,y:0},
 platforms:[[-5,0,18,2,'friendly'],[22,0,13,2,'hostile'],[39,2,10,4,'friendly'],[49,10,5,12,'wall'],[54,10,12,2,'friendly'],[72,10,15,2,'hostile']],
 puzzles:[
 {x:27,y:0,name:'01 / MOMENTUM CHANNEL',tip:'Build swim speed and leap the nine-meter canal.'},
 {x:51,y:10,name:'02 / SURGE LOCK',tip:'Paint the wall, charge your jump as you swim, release to surge.'},
 {x:79,y:10,name:'03 / RECLAIM THE DECK',tip:'Cross the gap right, then bomb the yellow target (hold R / E, then release).',ink:{block:5,at:7}}],
 enemies:[{kind:'drone',x:44,y:2},{kind:'lobber',x:62,y:10},{kind:'rival',x:84,y:10,range:2},{kind:'cohock',x:56.5,y:10,range:1.5}]},
 {name:'03 · Undercover Foundry',start:{x:1,y:0},
 platforms:[[-4,0,15,2,'friendly'],[15,0,20,2,'hostile'],[35,6,5,8,'wall'],[26,7,5,1,'friendly'],[17,9,4,1,'friendly'],[24,11,4,1,'friendly'],[34,12,15,2,'friendly'],[54,12,17,2,'friendly']],
 puzzles:[
 {x:30,y:0,name:'01 / STEALTH CORRIDOR',tip:'Paint a path through hostile ink, then dive to cross the marked checkpoint.',stealth:true},
 {x:19,y:9,name:'02 / WALL REBOUND',tip:'Swim up the wall, flick away and jump onto the upper catwalks.'},
 {x:63,y:12,name:'03 / ARTILLERY NEST',tip:'Cross the upper gaps and disable the bombardier.',guard:2}],
 enemies:[{kind:'sentry',x:32,y:0},{kind:'rival',x:43,y:12,range:3},{kind:'lobber',x:65,y:12}]},
 {name:'04 · Pressure Core',start:{x:1,y:0},
 platforms:[[-4,0,16,2,'friendly'],[17,2,5,1,'friendly'],[27,4,4,1,'friendly'],[36,6,4,1,'friendly'],[45,6,11,2,'friendly'],[56,13,5,9,'wall'],[61,13,18,2,'hostile'],[86,13,22,2,'friendly']],
 puzzles:[
 {x:39,y:6,name:'01 / PRECISION STEPS',tip:'Carry swim momentum across the narrow suspended steps.'},
 {x:72,y:13,name:'02 / PRESSURE VALVE',tip:'Climb to the purple deck and bomb the yellow valve marker (hold R / E, then release).',ink:{block:6,at:11}},
 {x:98,y:13,name:'03 / PRESSURE CORE',tip:'Dodge the core’s volleys and mortar fire. Destroy it to escape.',guard:3}],
 enemies:[{kind:'sentry',x:51,y:6},{kind:'lobber',x:77,y:13},{kind:'rival',x:88,y:13,range:1.5},{kind:'boss',x:102,y:13,range:4}]},
 {name:'05 · Lockbox Depot',start:{x:.35,y:0},
  platforms:[[-9,0,69,2,'friendly'],[-9,8.8,69,2],[-10,8.8,1,11],[60,8.8,1,11],
   [3,6.8,8,5.98],[15,2.0,7,.50,'friendly'],[24,3.7,7,1,'friendly'],
   [33,4.65,7,1,'friendly'],[42,3.7,7,1,'friendly'],[51,1.8,7,.45,'friendly']],
  crates:[{x:15,y:0},{x:28,y:0},{x:41,y:0},{x:54,y:0,key:true}],
  gate:{x:-2.15,y:0,height:6.8},
  puzzles:[
   {x:12.4,y:0,name:'01 / LOW CLEARANCE',tip:'Hold ZL or Left Shift and swim through the low tunnel.'},
   {x:54,y:0,name:'02 / LOCKBOX',tip:'Break the gold-marked crate at the far end and pick up the key.'},
   {x:-6,y:0,name:'03 / RETURN TO THE LOCK',tip:'Take the upper catwalks back to the tunnel. Bring the key to the door by spawn.'}],
  enemies:[{kind:'drone',x:27,y:3.7},{kind:'rival',x:39,y:0,range:2}]}

];
export function courseBlocks(course:Course):Block[]{
 const blocks=course.platforms.map(([x,top,width,height,coat])=>block(x,top-height,width,height,coat!=='sealed'));
 course.platforms.forEach((platform,index)=>{
  const coat=platform[4],b=blocks[index];
  if(coat==='friendly'||coat==='hostile')b.ink.top.fill(coat==='friendly'?1:2);
  if(coat==='wall'){b.ink.top.fill(1);paint(b,'left',1,2.5,1,blocks);paint(b,'right',1,2.5,1,blocks);}
  // Prepainted areas also respect the surrounding geometry.
  for(const face of Object.keys(b.ink) as Face[]){
   const cells=b.ink[face];
   for(let i=0;i<cells.length;i++)if(cells[i]&&!faceExposed(b,face,faceCellCenter(b,face,i),blocks))cells[i]=0;
  }
 });
 return blocks;
}
