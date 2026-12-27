import {block,canPaintFace,paint,faceCellCenter,faceExposed,type Block,type Face} from './physics.ts';

export type EnemyKind='drone'|'rival'|'sentry'|'lobber'|'boss'|'chum'|'smallfry'|'cohock'|'goldie'|'maws'|'scrapper';
/** `z` is only needed in a room where the platform alone does not say how deep the monster stands. */
export type EnemySpawn={kind:EnemyKind;x:number;y:number;z?:number;range?:number;patrol?:PatrolLimits};
export type PatrolLimits={left:number;right:number};
export function patrolLimits(enemy:EnemySpawn):PatrolLimits{
 const salmon=enemy.kind==='smallfry'||enemy.kind==='chum'||enemy.kind==='cohock'||enemy.kind==='goldie'||enemy.kind==='maws'||enemy.kind==='scrapper';
 const range=enemy.range??(salmon?2.5:0);
 return enemy.patrol??{left:range,right:range};
}
export type Puzzle={x:number;y:number;name:string;tip:string;stealth?:boolean;guard?:number;ink?:{block:number;at:number}};
export const wallTextures={
 metal:'Blue steel',concrete:'Concrete',violet:'Violet steel',dark:'Dark steel',
 spire:'Spire panels',spillway:'Spillway panels',battery:'Battery panels',plain:'Solid color'
} as const;
export const platformFaces=['left','right','top','bottom','front','back'] as const;
export type PlatformFace=typeof platformFaces[number];
export type WallAppearance={layer?:'background'|'foreground';texture?:keyof typeof wallTextures;color?:string;fixedDepth?:boolean;faceProjection?:Partial<Record<PlatformFace,'fixed'|'aligned'>>;uninkableFaces?:PlatformFace[]};
export type Platform=[x:number,top:number,width:number,height:number,coat?:'friendly'|'hostile'|'wall'|'sealed'|'glass'|'invisible'|null, lane?:-1|1|null,z?:number|null,depth?:number|null,appearance?:WallAppearance|null];
export const crateSize=1.15,gateWidth=.8;
export type CrateSpawn={x:number;y:number;key?:boolean};
export type GateSpawn={x:number;y:number;height:number};
/** What may come out of a sewer drain. */
export const drainKinds=['smallfry','chum','cohock','goldie','scrapper','rival'] as const satisfies readonly EnemyKind[];
/** A sewer drain over the platform at this spot. It drops its monsters after a turn. */
export type DrainSpawn={x:number;y:number;z:number;kind:typeof drainKinds[number];count:number};
export type Course={square?:true;ghostFloor?:true;name:string;start:{x:number;y:number;z?:number};platforms:Platform[];puzzles:Puzzle[];enemies:EnemySpawn[];eggs?:{x:number;y:number}[];crates?:CrateSpawn[];gate?:GateSpawn;drains?:DrainSpawn[]};
export const courses:Course[]=[
 {name:'01 · Spiral Test Chamber',start:{x:1,y:0},
 platforms:[[-4,0,20,2,'friendly'],[21,0,12,2,'friendly'],[33,7,5,9,'wall'],
 [22,7.6,8,1,'friendly'],[12.8,9.6,6,1,'friendly'],[6,13,4.5,4.2,'friendly'],
 [-1.2,15,4.7,1.8,'friendly'],[-7.2,16.8,4,1,'friendly'],[-0.4,19,4.4,1,'friendly'],[9,19,23,3.4,'friendly']],
 puzzles:[
 {x:35,y:7,name:'01 / PAINT THE TOWER',tip:'Cross the runway, paint the tower face and swim up.'},
 {x:1.2171428571428577,y:15,name:'02 / ASCENDING SWITCHBACK',tip:'Reverse course across the rising ledges. Each landing gets narrower.'},
 {x:20,y:19,name:'03 / REFINERY GUARDIAN',tip:'Climb the last two small ledges, then defeat the guardian.',guard:3}],
 eggs:[{x:23,y:0}],
 enemies:[{kind:'rival',x:26,y:7.6,range:2},{kind:'sentry',x:14.8,y:9.6},{kind:'lobber',x:8,y:13},{kind:'boss',x:26,y:19,range:4},{kind:'smallfry',x:14.8,y:0,range:1.2},{kind:'chum',x:27,y:0,range:3},{kind:'goldie',x:23,y:7.6}]},
 {name:'02 · Ink Canal',start:{x:0,y:0},
 platforms:[[-5,0,18,2,'friendly'],[22,0,13,2,'hostile'],[39,2,10,4,'friendly'],[49,10,5,12,'wall'],[54,10,12,2,'friendly'],[72,10,15,2,'hostile']],
 puzzles:[
 {x:27,y:0,name:'01 / MOMENTUM CHANNEL',tip:'Build swim speed and leap the nine-meter canal.'},
 {x:51,y:10,name:'02 / SURGE LOCK',tip:'Paint the wall, charge your jump as you swim, release to surge.'},
 {x:79,y:10,name:'03 / RECLAIM THE DECK',tip:'Cross the gap right, then bomb the yellow target (hold R / E, then release).',ink:{block:5,at:7}}],
 enemies:[{kind:'drone',x:44,y:2},{kind:'lobber',x:62,y:10},{kind:'rival',x:84,y:10,range:2},{kind:'cohock',x:56.5,y:10,range:1.5},{kind:'maws',x:29,y:0}]},
 {name:'03 · Undercover Foundry',start:{x:1,y:0},
 platforms:[[-4,0,15,2,'friendly'],[15,0,20,2,'hostile'],[35,6,5,8,'wall'],[26,7,5,1,'friendly'],[17,9,4,1,'friendly'],[24,11,4,1,'friendly'],[34,12,15,2,'friendly'],[54,12,17,2,'friendly']],
 puzzles:[
 {x:30,y:0,name:'01 / STEALTH CORRIDOR',tip:'Paint a path through hostile ink, then dive to cross the marked checkpoint.',stealth:true},
 {x:19,y:9,name:'02 / WALL REBOUND',tip:'Swim up the wall, flick away and jump onto the upper catwalks.'},
 {x:63,y:12,name:'03 / ARTILLERY NEST',tip:'Cross the upper gaps and disable the bombardier.',guard:2}],
 enemies:[{kind:'sentry',x:32,y:0},{kind:'rival',x:43,y:12,range:3},{kind:'lobber',x:65,y:12},{kind:'scrapper',x:22,y:0}]},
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
  enemies:[{kind:'drone',x:27,y:3.7},{kind:'rival',x:39,y:0,range:2}]},
 {name:'06 · Rebound Spire',start:{x:2.3,y:0},
  platforms:[
   [-3,0,10.6,2,'friendly'],
   // The inner faces sit at x=0 and x=4.6. Alternate the climbable bands
   // so reaching the roof takes a chain of rebounds between the two faces.
   [-3,4,3,4,'wall'],[-3,5.5,3,1.5,'sealed'],
   [4.6,8,3,5.3,'wall'],[4.6,9.5,3,1.5,'sealed'],
   [-3,12,3,5.3,'wall'],[-10,12,7,1,'friendly'],[-10,15.25,5.5,1,'sealed'],
   [4.6,16,3,5.3,'wall'],[4.6,17.5,3,1.5,'sealed'],
   [-3,20,3,5.3,'wall'],[-3,21.5,3,1.5,'sealed'],
   [4.6,24,3,5.3,'wall'],[7.6,24,6.5,1,'friendly'],[9,27.2,5.1,1,'sealed'],
   [-3,28,3,5.3,'wall'],[-3,29.5,3,1.5,'sealed'],
   [4.6,32,3,5.3,'wall'],[7.6,32,10,1.4,'friendly']
  ],
  puzzles:[
   {x:-1.2,y:12,name:'01 / LOWER SERVICE ROOM',tip:'Swim up the left wall. Hold squid form, press away and jump to catch the opposite wall. Repaint any purple ink in your path.'},
   {x:5.9,y:24,name:'02 / UPPER SERVICE ROOM',tip:'Save on the landing, then swim-jump across the shaft to the next wall. Keep rebounding to the roof.'},
   {x:15.4,y:32,name:'03 / ROOFTOP BATTERY',tip:'Crest the last wall, take out the rooftop sentry and super jump out.',guard:4}],
  enemies:[{kind:'sentry',x:-.4,y:5.5},{kind:'sentry',x:4.95,y:9.5},{kind:'lobber',x:-.4,y:21.5},
   {kind:'sentry',x:-.4,y:29.5},{kind:'sentry',x:13.2,y:32}]},
 {name:'07 · Spillway Relay',start:{x:0,y:0},
  platforms:[
   [-5,0,22,2,'friendly'],[24,1,13,1.3,'friendly'],[28,2.95,5.3,1.05,'sealed'],
   [44,0,5,1.4,'hostile'],[49,0,9,1.4,'friendly'],[65,1,13,1.8,'friendly'],
   [84.5,1,15.5,1.4,'friendly'],[106,2,14,2,'friendly'],[120,2,14,2,'hostile']
  ],
  puzzles:[
   {x:35,y:1,name:'01 / SPLIT CHANNEL',tip:'Accelerate in your ink and jump the gap at speed. Stay in squid form through the low sluice.'},
   {x:73,y:1,name:'02 / BANKED TURN',tip:'Repaint the purple landing before jumping again. Reverse and jump in your ink to roll past incoming fire.'},
   {x:132,y:2,name:'03 / OUTFLOW',tip:'Clear the last gaps, then bomb the marked deck to open the launch pad.',ink:{block:8,at:7}}],
  enemies:[{kind:'drone',x:35.8,y:1},{kind:'chum',x:46.5,y:0,range:1.1},
   {kind:'sentry',x:75.4,y:1},{kind:'rival',x:93,y:1,range:2.1},{kind:'lobber',x:130,y:2}]},
 {name:'08 · Breakwater Battery',start:{x:1,y:0},
  platforms:[
   [-4,0,17,2,'friendly'],[13,0,14,2,'hostile'],[27,7,4,9,'wall'],
   [31,7,16,1.6,'friendly'],[52,7.65,18,1.6,'friendly'],[70,7.65,10,1.6,'hostile'],
   [34,10.2,5,1,'sealed']
  ],
  puzzles:[
   {x:20,y:0,name:'01 / BREACH VALVE',tip:'Bomb the yellow marker, clear the lower battery, and repaint the purple approach.',ink:{block:1,at:7}},
   {x:35,y:7,name:'02 / SURGE TOWER',tip:'Paint the tower, hold jump while swimming up its face, then release to surge onto the catwalk.'},
   {x:77.5,y:7.65,name:'03 / BREAKWATER GUARDIAN',tip:'Cross the catwalk gap and destroy the guardian to unlock the super jump.',guard:3}],
  enemies:[{kind:'chum',x:23,y:0,range:1.9},{kind:'lobber',x:43,y:7},
   {kind:'rival',x:59,y:7.65,range:2.3},{kind:'boss',x:74,y:7.65,range:2.5}]},
 {name:'09 · Four Corners',square:true,start:{x:0,y:0},
  platforms:[
   [-12,0,24,1.4],
   [-12,8,4.8,8,'wall',1],[7.2,11,4.8,11,'wall',1],
   [7.2,13,4.8,13,'wall',-1],[-12,9.5,4.8,9.5,'wall',-1],
   [-3.2,1.2,2.8,.55,null,null,9.4,3.2],
   [-6.4,1.2,2.8,.55,null,null,6.2,3.2]
  ],
  puzzles:[
   {x:-9.6,y:8,name:'01 / NEAR-LEFT TOWER',tip:'Head left. Paint up the wall facing the center, then swim to the top.'},
   {x:-9.6,y:9.5,name:'02 / FAR-LEFT TOWER',tip:'From the tower top, turn the room a quarter turn and cross toward the far corner. Paint and climb the next wall.'},
   {x:9.6,y:13,name:'03 / FAR-RIGHT TOWER',tip:'Turn again and cross to the tallest tower to reach the launch pad. The near-right tower is open for practice.'}
  ],enemies:[]},
 // The Spiral Test Chamber stood in a turnable room.
 {name:'10 · Four Corners 2',square:true,ghostFloor:true,start:{x:-14,y:0,z:0},
  platforms:[[-12,0,24,1.4],[-19,0,20,2,null,null,0,6],[6,0,12,2,null,null,0,6],[18,7,5,9,null,null,0,6],[7,7.6,8,1,null,null,0,6],[-2.2,9.6,6,1,null,null,0,6],[-9,13,4.5,4.2,'hostile',null,0,6],[-16.2,15,4.7,1.8,null,null,0,6],[-22.2,16.8,4,1,null,null,0,6],[-15.4,19,4.4,1,null,null,0,6],[-6,19,23,3.4,'hostile',null,0,6]],
  puzzles:[
   {x:20,y:7,name:'01 / PAINT THE TOWER',tip:'Cross the runway, paint the tower face and swim up.'},
   {x:-13.782857,y:15,name:'02 / ASCENDING SWITCHBACK',tip:'Reverse course across the rising ledges. Each landing gets narrower.'},
   {x:5,y:19,name:'03 / REFINERY GUARDIAN',tip:'Climb the last two small ledges, then defeat the guardian.',guard:1}
  ],
  enemies:[{kind:'lobber',x:-7,y:13},{kind:'boss',x:11,y:19,range:4},{kind:'smallfry',x:-1.4,y:0},{kind:'chum',x:12.2,y:0}]}
];
type RoomSource={source:number;shift:number};
const roomSources=new Map<number,RoomSource>([[9,{source:0,shift:15}]]);
/** The original level a Four Corners room was copied from, and how far left it moved. Rooms count x from their middle. */
export const roomSource=(index:number)=>roomSources.get(index);
/** Stand a side-scrolling level in a turnable room. Only x moves, and all of it equally, so every length and gap stays. */
export function roomCopy(course:Course,name:string):{course:Course;shift:number}{
 const middle=(Math.min(...course.platforms.map(p=>p[0]))+Math.max(...course.platforms.map(p=>p[0]+p[2])))/2;
 // Of the whole metres nearest the middle, take the one that puts most platforms on the block editor's 2 m grid.
 const onGrid=(shift:number)=>course.platforms.filter(([x,top,width,height])=>
  Math.abs(x-shift)%2===1&&width%2===0&&top%1===0&&height%1===0).length;
 const near=Math.round(middle),shift=onGrid(near+1)>onGrid(near)?near+1:near;
 const place=<P extends {x:number}>(point:P):P=>({...point,x:Math.round((point.x-shift)*1e6)/1e6});
 return {shift,course:{...course,name,square:true,ghostFloor:true,start:{...place(course.start),z:0},
  platforms:[[-12,0,24,1.4],...course.platforms.map(([x,top,width,height,coat]):Platform=>
   [place({x}).x,top,width,height,coat??null,null,0,6])],
  // The hidden floor comes first, so bomb targets count one further.
  puzzles:course.puzzles.map(goal=>({...place(goal),...(goal.ink?{ink:{...goal.ink,block:goal.ink.block+1}}:{})})),
  enemies:course.enemies.map(place),
  ...(course.eggs?{eggs:course.eggs.map(place)}:{}),
  ...(course.crates?{crates:course.crates.map(place)}:{}),
  ...(course.gate?{gate:place(course.gate)}:{})}};
}
// Four Corners 2 is already the copy of the first level.
for(const [source,original] of courses.slice(1,8).entries()){
 const title=original.name.replace(/^\d+ · /,''),index=courses.length;
 const {course,shift}=roomCopy(original,`${index+1} · ${title} (Four Corners)`);
 roomSources.set(index,{source:source+1,shift});
 courses.push(course);
}
export function nextCampaignCourse(levels:readonly Course[],index:number){
 return levels[index]?.square?-1:levels.findIndex((course,i)=>i>index&&!course.square);
}
export function courseBlocks(course:Course):Block[]{
 const blocks=course.platforms.map(([x,top,width,height,coat,,,,appearance])=>{
  const b=block(x,top-height,width,height,coat!=='sealed'&&coat!=='glass'&&coat!=='invisible');
  if(appearance?.uninkableFaces)b.uninkableFaces=appearance.uninkableFaces.filter((face):face is Face=>face!=='front'&&face!=='back');
  return b;
 });
 const solids=blocks.filter((_,i)=>!(i===0&&course.ghostFloor)&&course.platforms[i][4]!=='glass');
 course.platforms.forEach((platform,index)=>{
  const coat=platform[4],b=blocks[index];
  if((coat==='friendly'||coat==='hostile')&&canPaintFace(b,'top'))b.ink.top.fill(coat==='friendly'?1:2);
  const lane=platform[5];
  const neighbors=lane?blocks.filter((_,i)=>!(i===0&&course.ghostFloor)&&course.platforms[i][4]!=='glass'&&(!course.platforms[i][5]||course.platforms[i][5]===lane)):solids;
  if(coat==='wall'){if(canPaintFace(b,'top'))b.ink.top.fill(1);paint(b,'left',1,2.5,1,neighbors);paint(b,'right',1,2.5,1,neighbors);}
  // Prepainted areas also respect the surrounding geometry.
  for(const face of Object.keys(b.ink) as Face[]){
   const cells=b.ink[face];
   for(let i=0;i<cells.length;i++)if(cells[i]&&!faceExposed(b,face,faceCellCenter(b,face,i),neighbors))cells[i]=0;
  }
 });
 return blocks;
}
