/** How a bomb deals with depth. It moves like the runner: it passes in front of a wall behind its lane, but not
    through one in its lane or nearer the camera. A floor that shows under it catches it and gives it a new lane.
    Its blast is ink, and follows the view instead. */
import {advanceBomb,type Bomb} from './bomb.ts';
import {HALF,type Block,type Face} from './physics.ts';
import {canLand,inFrontOf,inStandingLane} from './runner-depth.ts';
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
/** Whether a wall stops a bomb: one in its lane does, and so does one that shows in front of it. */
function blocks(room:RoomShape,b:Bomb,wall:Block,face:Face,at:number){
 if(inStandingLane(room,wall,b.z))return true;
 const edge=face==='left'?wall.x+.015:wall.x+wall.w-.015;
 const front=room.visibleRim(wall,edge,wall.y+at);
 return front!==undefined&&front>b.z;
}
/** The same answers as for her: whatever is wholly behind it is not in its way, except that with `fez` a block hanging
    above the floor is. */
function passes(room:RoomShape,b:Bomb,block:Block,face:Face,at:number,fez:boolean){
 if(face==='top')return restingDepth(room,block,block.x+at,b.z)===undefined;
 // A ledge with top-only collision lets things through from the side and from below.
 if(block.topOnly)return true;
 const surface=room.surfaceOf(block);
 if(surface?.opaque&&inFrontOf(surface,b.z))return !fez||block.y<=(b.floor??-Infinity)+.015;
 return face!=='bottom'&&!blocks(room,b,block,face,at);
}
/** Moves a bomb on by one step. `solids` lists what could be in its way from a depth. `fez` is whether FEZ depth is on.
    Returns whether it goes off. */
export function moveBomb(room:RoomShape,b:Bomb,solids:(z:number)=>Block[],fez=false,dt=1/120){
 const ends=advanceBomb(b,solids(b.z),dt,(block,face,at)=>passes(room,b,block,face,at,fez));
 if(b.ground){b.z=restingDepth(room,b.ground,b.x,b.z)??b.z;b.floor=b.ground.y+b.ground.h;}
 return ends;
}
