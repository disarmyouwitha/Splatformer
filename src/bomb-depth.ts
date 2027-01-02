/** How a bomb deals with depth. It moves like the runner: it passes in front of a wall behind its lane, but not
    through one in its lane or nearer the camera. A floor that shows under it catches it and gives it a new lane.
    Its blast is ink, and follows the view instead. */
import {advanceBomb,type Bomb} from './bomb.ts';
import {HALF,type Block,type Face} from './physics.ts';
import {canLand,goesInFront,inStandingLane} from './runner-depth.ts';
import type {RoomShape} from './room-shape.ts';

/** The depth at which a bomb coming down here rests on this block, or undefined if it falls past. */
function restingDepth(room:RoomShape,block:Block,x:number,z:number){
 const surface=room.surfaceOf(block);
 if(!surface||room.containsDepth(surface,z))return z;
 if(!canLand(room,block,{x,z}))return undefined;
 const reach=surface.depth/2-Math.min(HALF,surface.depth/2),near=Math.max(surface.z-reach,Math.min(surface.z+reach,z));
 const y=block.y+block.h+.025;
 // Something may stand on part of the floor. Rest beside it, not inside it.
 return [near,surface.z+reach,surface.z,surface.z-reach].find(depth=>!room.surfaces.some(s=>
  s!==surface&&!s.ghost&&room.containsDepth(s,depth)&&
  x>s.block.x+.001&&x<s.block.x+s.block.w-.001&&y>s.block.y&&y<s.block.y+s.block.h));
}
/** Whether a wall stops a bomb: one in its lane does, and so does one that shows in front of it, or anywhere with `fez`. A covered one does not. */
function blocks(room:RoomShape,b:Bomb,wall:Block,face:Face,at:number,fez:boolean){
 if(inStandingLane(room,wall,b.z))return true;
 const under=face==='bottom',x=under?wall.x+at:face==='left'?wall.x+.015:wall.x+wall.w-.015;
 const front=room.visibleRim(wall,x,wall.y+(under?.015:at));
 return front!==undefined&&(fez||front>b.z);
}
function passes(room:RoomShape,b:Bomb,block:Block,face:Face,at:number,fez:boolean){
 if(face==='top')return restingDepth(room,block,block.x+at,b.z)===undefined;
 const surface=room.surfaceOf(block);
 // A ledge with top-only collision lets things through from the side and from below. Crates and doors always stop a bomb.
 if(block.topOnly&&surface)return true;
 if(surface?.opaque&&goesInFront(surface,b.z,fez))return true;
 return (face!=='bottom'||fez&&!!surface?.opaque)&&!blocks(room,b,block,face,at,fez);
}
/** Moves a bomb on by one step. `solids` lists what could be in its way from a depth. `fez` is whether FEZ depth is on.
    Returns whether it goes off. */
export function moveBomb(room:RoomShape,b:Bomb,solids:(z:number)=>Block[],fez=false,dt=1/120){
 const ends=advanceBomb(b,solids(b.z),dt,(block,face,at)=>passes(room,b,block,face,at,fez));
 if(b.ground)b.z=restingDepth(room,b.ground,b.x,b.z)??b.z;
 return ends;
}
