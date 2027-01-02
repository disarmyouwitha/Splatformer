// Where monsters stand in a Four Corners room, so they turn with their platforms.
import {unsupporting,type Course,type DrainSpawn,type PatrolLimits} from './maps.ts';
import {deckAt,roomPlatform} from './room-shape.ts';

/** A point as the current view sees it: x runs across the screen, z toward the camera. */
export type RoomSpot={x:number;z:number};

/** The platform a spawn stands on, and its place in the first view. */
export function roomSpot(course:Course,spawn:{x:number;y:number;z?:number}){
 const center=roomPlatform(course,0);
 const deck=course.platforms.findIndex(([left,top,width,,coat],i)=>!(i===0&&course.ghostFloor)&&!unsupporting(coat)&&
  Math.abs(top-spawn.y)<.001&&spawn.x>=left&&spawn.x<=left+width&&
  (spawn.z===undefined||Math.abs(roomPlatform(course,i).z-spawn.z)<=roomPlatform(course,i).depth/2));
 return {deck,x:spawn.x-center.x,z:(spawn.z??roomPlatform(course,Math.max(0,deck)).z)-center.z};
}

/** Where a drain hangs in the first view: over its platform, and under any ceiling. */
export function drainSpot(course:Course,{x,y,z}:DrainSpawn){
 const center=roomPlatform(course,0),deck=deckAt(course,x,y,z);
 let mouth=y+5;
 for(const [i,[,top,,height,coat]] of course.platforms.entries()){
  if((i===0&&course.ghostFloor)||unsupporting(coat))continue;
  const solid=roomPlatform(course,i),under=top-height;
  if(under>y+.01&&Math.abs(solid.x-x)<solid.width/2+.7&&Math.abs(solid.z-z)<solid.depth/2+.7)mouth=Math.min(mouth,under-1.15);
 }
 return {deck,x:x-center.x,z:z-center.z,mouth:Math.max(y+1.9,mouth)};
}

/** The patrol that runs across the screen. From behind it mirrors. From the sides it is the one from back to front. */
export function patrolInView(patrol:PatrolLimits,view:number):PatrolLimits{
 const {left,right,back=0,front=0}=patrol;
 return [{left,right},{left:front,right:back},{left:right,right:left},{left:back,right:front}][view];
}
