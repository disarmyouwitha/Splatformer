import level0 from '../levels/0.json' with {type:'json'};
import level1 from '../levels/1.json' with {type:'json'};
import level2 from '../levels/2.json' with {type:'json'};
import level3 from '../levels/3.json' with {type:'json'};
import level4 from '../levels/4.json' with {type:'json'};
import level5 from '../levels/5.json' with {type:'json'};
import level6 from '../levels/6.json' with {type:'json'};
import level7 from '../levels/7.json' with {type:'json'};
import level8 from '../levels/8.json' with {type:'json'};
import level10 from '../levels/10.json' with {type:'json'};
import level11 from '../levels/11.json' with {type:'json'};
import level12 from '../levels/12.json' with {type:'json'};
import level13 from '../levels/13.json' with {type:'json'};
import level14 from '../levels/14.json' with {type:'json'};
import level15 from '../levels/15.json' with {type:'json'};
import level16 from '../levels/16.json' with {type:'json'};
import level17 from '../levels/17.json' with {type:'json'};
import level18 from '../levels/18.json' with {type:'json'};
import level19 from '../levels/19.json' with {type:'json'};
import level9 from '../levels/9.json' with {type:'json'};
import {block,paint,faceCellCenter,faceExposed,type Block,type Face} from './physics.ts';

export type EnemyKind='drone'|'rival'|'sentry'|'lobber'|'boss'|'chum'|'smallfry'|'cohock'|'goldie'|'maws'|'scrapper';
/** `z` is only needed where the platform alone does not say how deep the monster stands. */
export type EnemySpawn={kind:EnemyKind;x:number;y:number;z?:number;range?:number;patrol?:PatrolLimits};
/** How far a monster walks each way: across the first view, and into its depth, which is across the views from the side. */
export type PatrolLimits={left:number;right:number;back?:number;front?:number};
export function patrolLimits(enemy:EnemySpawn):PatrolLimits{
 const salmon=enemy.kind==='smallfry'||enemy.kind==='chum'||enemy.kind==='cohock'||enemy.kind==='goldie'||enemy.kind==='maws'
  ||enemy.kind==='scrapper';
 const range=enemy.range??(salmon?2.5:0);
 return enemy.patrol??{left:range,right:range};
}
export type Puzzle={x:number;y:number;z?:number;name:string;tip:string;stealth?:boolean;guard?:number;ink?:{block:number;at:number};
 /** Where the middle of its label is, if not above the checkpoint. */label?:{x:number;y:number;z:number}};
export const faces=['east','west','top','bottom','south','north'] as const;
export type SurfaceFace=typeof faces[number];
export type Platform=[x:number,top:number,width:number,height:number,coat?:'friendly'|'hostile'|'wall'|'sealed'|'glass'|'invisible'|'background'|null,
 lane?:-1|1|null,z?:number|null,depth?:number|null,settings?:{baked?:true;building?:number;panelIndex?:number;topOnly?:true;uninkableFaces?:SurfaceFace[]}];
/** A copied panel keeps its original artwork even when the platform order changes. */
export function panelTexture(platform:Platform,index:number,scenic:boolean){
 return platform[8]?.panelIndex??(platform[4]==='sealed'?-1:Math.max(0,index-(scenic?1:0)));
}
/** Blocks nothing can stand on or take cover behind. Glass still stops whatever is in its lane. A background block is only
    a picture: nothing touches it. */
export const unsupporting=(coat:Platform[4])=>coat==='glass'||coat==='background';
export const crateSize=1;
/** A `topOnly` crate works like a top-only block. */
export type CrateSpawn={x:number;y:number;z?:number;key?:boolean;topOnly?:boolean};
/** `width` runs across the room seen from the South, and `depth` away from the camera. */
export type GateSpawn={x:number;y:number;z?:number;height:number;width?:number;depth?:number};
export const gatesOf=({gates,gate}:Pick<Course,'gates'|'gate'>)=>gates??(gate?[gate]:[]);
/** Doors from before they could be stretched have no width or depth of their own. */
export const gateSize=({width=.8,depth=2.8}:GateSpawn)=>({width,depth});
/** What may come out of a sewer drain. */
export const drainKinds=['smallfry','chum','cohock','goldie','scrapper','rival'] as const satisfies readonly EnemyKind[];
/** A sewer drain over the platform at this spot. It drops its monsters after a turn. */
export type DrainSpawn={x:number;y:number;z:number;kind:typeof drainKinds[number];count:number};
/** How the side view opens on a level. `zoom` is a percentage: of the usual close view for `runner`, and of the whole room
    for `level`. */
export type LevelCamera={pivot:'runner'|'level';zoom:number};
export type Course={square:true;ghostFloor?:true;name:string;camera?:LevelCamera;start:{x:number;y:number;z?:number};platforms:Platform[];puzzles:Puzzle[];
 enemies:EnemySpawn[];eggs?:{x:number;y:number;z?:number}[];crates?:CrateSpawn[];gates?:GateSpawn[];/** The one door of a level saved before there could be several. Read it with `gatesOf`. */gate?:GateSpawn;drains?:DrainSpawn[]};
/** The campaign, bonus, and shared free-play levels, from the files in `levels`. Rooms count x from their middle, and a hidden floor comes first in their platforms.
 * Save to World on this computer writes those same files. */
export const courses=[level0,level1,level2,level3,level4,level5,level6,level7,level8,level9,level10,level11,level12,level13,level14,level15,level16,level17,level18,level19] as unknown as Course[];
/** The bonus level, after the eight of the campaign. */
export const BONUS=8;
/** How far left of its painted backdrop each campaign room stands. */
const backdropShifts=[15,42,34,53,26,4,65,38];
export const backdropShift=(index:number)=>backdropShifts[index]??0;
/** The level after this one, or -1 at the end. The bonus follows the campaign. */
export function nextCampaignCourse(levels:readonly Course[],index:number){
 return index>=BONUS||index+1>=levels.length?-1:index+1;
}
export function courseBlocks(course:Course,prepaint=true):Block[]{
 const blocks=course.platforms.map(([x,top,width,height,coat])=>
  block(x,top-height,width,height,coat!=='sealed'&&!unsupporting(coat)&&coat!=='invisible'));
 const solids=blocks.filter((_,i)=>!(i===0&&course.ghostFloor)&&!unsupporting(course.platforms[i][4]));
 course.platforms.forEach((platform,index)=>{
  const coat=platform[4],b=blocks[index];
  if(platform[8]?.topOnly)b.topOnly=true;
  if(!prepaint)return;
  if(coat==='friendly'||coat==='hostile')b.ink.top.fill(coat==='friendly'?1:2);
  const lane=platform[5];
  const neighbors=lane?blocks.filter((_,
   i)=>!(i===0&&course.ghostFloor)&&!unsupporting(course.platforms[i][4])&&(!course.platforms[i][5]||course.platforms[i][5]===lane)):solids;
  if(coat==='wall'){b.ink.top.fill(1);paint(b,'left',1,2.5,1,neighbors);paint(b,'right',1,2.5,1,neighbors);}
  // Prepainted areas also respect the surrounding geometry.
  for(const face of Object.keys(b.ink) as Face[]){
   const cells=b.ink[face];
   for(let i=0;i<cells.length;i++)if(cells[i]&&!faceExposed(b,face,faceCellCenter(b,face,i),neighbors))cells[i]=0;
  }
 });
 return blocks;
}
