// Where monsters stand in a Four Corners room, so they turn with their platforms.
import type {Course,PatrolLimits} from './maps.ts';
import {quarterTurn,squarePlatform} from './square-course.ts';

/** A point as the current view sees it: x runs across the screen, z toward the camera. */
export type RoomSpot={x:number;z:number};

/** The platform a spawn stands on, and its place in the first view. */
export function roomSpot(course:Course,spawn:{x:number;y:number}){
 const center=squarePlatform(course,0);
 const deck=course.platforms.findIndex(([left,top,width,,coat],i)=>!(i===0&&course.ghostFloor)&&coat!=='glass'&&
  Math.abs(top-spawn.y)<.001&&spawn.x>=left&&spawn.x<=left+width);
 return {deck,x:spawn.x-center.x,z:squarePlatform(course,Math.max(0,deck)).z-center.z};
}

export const turnSpot=(spot:RoomSpot,dir:-1|1):RoomSpot=>quarterTurn(spot.x,spot.z,dir);

/** A patrol is drawn across the first view. From behind it mirrors; from the sides it runs into depth. */
export function patrolInView(patrol:PatrolLimits,view:number):PatrolLimits{
 if(view%2)return {left:0,right:0};
 return view===2?{left:patrol.right,right:patrol.left}:{...patrol};
}
