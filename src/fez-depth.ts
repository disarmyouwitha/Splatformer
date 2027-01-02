/** FEZ's first depth rule, for when FEZ depth is on: she stays visible, unless a turn of the room hid her. The view is
    flat, so a jump between lanes does not show. Only the place she arrives has to be clear. She may pass through something
    solid on the way. The second rule, a floor under her, is `staySupported`. The third is to leave her lane alone otherwise. */
import {HALF,type State} from './physics.ts';
import type {RoomShape} from './room-shape.ts';
import {acrossBody,bodyHeight,canGrip,clearTrack,floorSpans,foregroundClearance,hiderOf,laneOn,moveToLane,standOn,whyNotStand,
 type DepthRules,type Tried} from './runner-depth.ts';

/** Moves her in front of whatever hides her. Returns whether she moved. After a turn she walks out by herself.
    `taken` says where a crate or door stands. */
export function stayVisible(room:RoomShape,p:State,taken:(z:number)=>boolean,tried?:Tried,fez:DepthRules=true){
 // A drop has already picked its lane, and keeps it until she lands.
 if(p.dropFrom||p.frontDrop)return false;
 const height=bodyHeight(p);
 const hider=(z:number)=>hiderOf(room,{...p,z},height,fez,!!p.ground);

 // Background mode: after a turn she stays where she is until she shows, in the air too.
 if(p.turned&&hiderOf(room,p,height,fez))return false;
 p.turned=false;
 if(!hider(p.z))return false;

 if(!p.ground){
  const z=foregroundClearance(room,p.x-HALF+.015,p.x+HALF-.015,p.y,p.y+height);
  if(!clearTrack(room,p,undefined,p.x,z,room.surfaces,.001)||taken(z)){tried?.(z,'no room for her');return false;}
  if(p.wall&&!canGrip(room,p.wall.b,p.wall.face,{...p,z},height)){tried?.(z,'she would lose her wall');return false;}
  moveToLane(p,z);
  return true;
 }

 const support=room.surfaceOf(p.ground);
 if(!support)return false;
 const top=p.ground.y+p.ground.h;
 const floors=room.surfaces.filter(s=>s===support||s.opaque&&
  Math.abs(s.block.y+s.block.h-top)<.01&&acrossBody(s.block,p.x));
 for(const span of floorSpans(floors).sort((a,b)=>b.hi-a.hi)){
  const here=p.z>=span.lo-.001&&p.z<=span.hi+.001;
  const lane=laneOn(room,floors,span,standOn(span,p.z),z=>whyNotStand(room,p,z,fez,height,taken,.001),tried);
  if(lane){moveToLane(p,lane.z,lane.floor);return true;}
  if(here)return false;
 }
 return false;
}
