/** Ink in the world. A stroke belongs to one side of one block, wherever it was painted from. */
import type {Face} from './physics.ts';
import {quarterTurn} from './quarter-turn.ts';

/** The six sides of a block. South faces the camera in the first view. */
export type Side='top'|'bottom'|'north'|'south'|'east'|'west';
/** A block of the level, measured in the first view. `id` is its place in the level file. */
export type Solid={id:number;center:{x:number;y:number;z:number};size:{x:number;y:number;z:number}};
/** `id` says which came later, and gives the stroke its ragged shape. */
export type InkStamp={id:number;solid:number;side:Side;
 /** Where it is, from the middle of its side. On a top or bottom, `u` runs east and `v` south.
     On a wall, `u` runs up, and `v` runs south, or east on the north and south sides. */
 u:number;v:number;
 /** Its reach along the brush and across it, and the view it was painted from, which is how the brush was turned. */
 ru:number;rv:number;turn:number;
 owner:number;/** The thin splash she leaves as she climbs onto a dry wall. */trail:boolean};

const lefts=['west','south','east','north'] as const,rights=['east','north','west','south'] as const;
export const isFlat=(side:Side|Face)=>side==='top'||side==='bottom';
/** Which side of the world a view's face is. */
export const sideOf=(face:Face,view:number):Side=>face==='left'?lefts[view]:face==='right'?rights[view]:face;
/** Which face a side is in a view. A wall that looks towards the camera, or away from it, has none. */
export const faceOf=(side:Side,view:number):Face|undefined=>
 side==='top'||side==='bottom'?side:lefts[view]===side?'left':rights[view]===side?'right':undefined;
/** A view that sees this wall edge on, on the right. */
export const viewOf=(side:Side)=>isFlat(side)?0:rights.indexOf(side as typeof rights[number]);

/** The middle of a stroke, in the first view. */
export function stampPoint({side,u,v}:InkStamp,{center:c,size}:Solid){
 switch(side){
  case 'top':return {x:c.x+u,y:c.y+size.y/2,z:c.z+v};
  case 'bottom':return {x:c.x+u,y:c.y-size.y/2,z:c.z+v};
  case 'east':return {x:c.x+size.x/2,y:c.y+u,z:c.z+v};
  case 'west':return {x:c.x-size.x/2,y:c.y+u,z:c.z+v};
  case 'south':return {x:c.x+v,y:c.y+u,z:c.z+size.z/2};
  case 'north':return {x:c.x+v,y:c.y+u,z:c.z-size.z/2};
 }
}
/** Turns a spot on a side, given in the first view, into the `u` and `v` of a stroke there. */
export function onSide(side:Side,{x,y,z}:{x:number;y:number;z:number},{center:c}:Solid){
 return isFlat(side)?{u:x-c.x,v:z-c.z}:{u:y-c.y,v:side==='east'||side==='west'?z-c.z:x-c.x};
}
/** A stroke as a view sees it: where its middle is, and how far it reaches across the screen and into it. */
export function stampIn(stamp:InkStamp,solid:Solid,view:number){
 const at=stampPoint(stamp,solid),{x,z}=quarterTurn(at.x,at.z,view),turned=(view-stamp.turn)%2!==0;
 return {x,y:at.y,z,across:turned?stamp.rv:stamp.ru,deep:turned?stamp.ru:stamp.rv};
}
/** Whether a stroke covers a spot on its side. It ignores the ragged edge. */
export function stampCovers({side,u,v,ru,rv,turn}:InkStamp,at:{u:number;v:number}){
 const across=isFlat(side)&&turn%2?rv:ru,deep=isFlat(side)&&turn%2?ru:rv;
 return Math.abs(at.u-u)<=across&&Math.abs(at.v-v)<=deep;
}
