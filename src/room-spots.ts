// Where monsters stand in a Four Corners room, so they turn with their platforms.
import type {Course,DrainSpawn,PatrolLimits} from './maps.ts';
import {deckAt,roomPlatform} from './room-shape.ts';
import {quarterTurn} from './quarter-turn.ts';

/** A point as the current view sees it: x runs across the screen, z toward the camera. */
export type RoomSpot={x:number;z:number};

/** The platform a spawn stands on, and its place in the first view. */
export function roomSpot(course:Course,spawn:{x:number;y:number;z?:number}){
 const center=roomPlatform(course,0);
 const deck=course.platforms.findIndex(([left,top,width,,coat],i)=>!(i===0&&course.ghostFloor)&&coat!=='glass'&&
  Math.abs(top-spawn.y)<.001&&spawn.x>=left&&spawn.x<=left+width&&
  (spawn.z===undefined||Math.abs(roomPlatform(course,i).z-spawn.z)<=roomPlatform(course,i).depth/2));
 return {deck,x:spawn.x-center.x,z:(spawn.z??roomPlatform(course,Math.max(0,deck)).z)-center.z};
}

/** Where a drain hangs in the first view: over its platform, and under any ceiling. */
export function drainSpot(course:Course,{x,y,z}:DrainSpawn){
 const center=roomPlatform(course,0),deck=deckAt(course,x,y,z);
 let mouth=y+5;
 for(const [i,[,top,,height,coat]] of course.platforms.entries()){
  if((i===0&&course.ghostFloor)||coat==='glass')continue;
  const solid=roomPlatform(course,i),under=top-height;
  if(under>y+.01&&Math.abs(solid.x-x)<solid.width/2+.7&&Math.abs(solid.z-z)<solid.depth/2+.7)mouth=Math.min(mouth,under-1.15);
 }
 return {deck,x:x-center.x,z:z-center.z,mouth:Math.max(y+1.9,mouth)};
}

export const turnSpot=(spot:RoomSpot,dir:-1|1):RoomSpot=>quarterTurn(spot.x,spot.z,dir);

/** A patrol is drawn across the first view. From behind it mirrors; from the sides it runs into depth. */
export function patrolInView(patrol:PatrolLimits,view:number):PatrolLimits{
 if(view%2)return {left:0,right:0};
 return view===2?{left:patrol.right,right:patrol.left}:{...patrol};
}

/** A box on screen: its middle and its size. */
export type Sight={x:number;y:number;width:number;height:number};
/** A monster's feet, and how much room its body takes. */
export type Body=RoomSpot&{y:number;width:number;height:number};
export type TurnLock='here'|'around'|undefined;

/** The drains whose landing spot is on screen, nearest the runner first. */
export function drainsInSight<D extends RoomSpot&{spawn:{y:number}}>(drains:readonly D[],sight:Sight,runner:RoomSpot&{y:number}):D[]{
 const away=(d:D)=>Math.hypot(d.x-runner.x,d.spawn.y-runner.y,d.z-runner.z);
 return drains.filter(d=>inSight(d.x,{x:d.x,z:d.z,y:d.spawn.y,width:0,height:1.5},sight)).sort((a,b)=>away(a)-away(b));
}

const inSight=(x:number,body:Body,sight:Sight)=>
 Math.abs(x-sight.x)<(sight.width+body.width)/2&&
 body.y<sight.y+sight.height/2&&body.y+body.height>sight.y-sight.height/2;

/** Living monsters hold the view still: any on screen, or any a turn would put beside the runner.
 * Turning either way swaps depth for screen distance, so both turns meet the same monsters. */
export function turnLock(living:readonly Body[],here:Sight,turned:Sight):TurnLock{
 if(living.some(body=>inSight(body.x,body,here)))return 'here';
 return living.some(body=>inSight(body.z,body,turned))?'around':undefined;
}
