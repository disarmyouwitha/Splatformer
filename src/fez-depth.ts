/** FEZ's first depth rule, for when FEZ depth is on: she stays visible, unless a turn of the room hid her. The view is
    flat, so a jump between lanes does not show. Only the place she arrives has to be clear. She may pass through something
    solid on the way. The second rule, a floor under her, is `staySupported`. The third is to leave her lane alone otherwise. */
import {HALF,type State} from './physics.ts';
import type {RoomShape} from './room-shape.ts';
import {acrossBody,besideBody,bodyHeight,canGrip,clearTrack,floorSpans,foregroundClearance,hiderOf,laneOn,moveToLane,standOn,whyNotStand,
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
 if(!hider(p.z))return fez==='final'&&!!p.ground&&stepClear(room,p,taken,tried);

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

/** FINAL: she never stands with her head inside a top-only ledge if there is a clear place on her floor. She takes the closest one in
    front, or else the closest behind, but never goes through a wall to get there. Returns whether she moved. */
function stepClear(room:RoomShape,p:State,taken:(z:number)=>boolean,tried?:Tried){
 const support=room.surfaceOf(p.ground),height=bodyHeight(p);
 const beside=room.surfaces.filter(s=>s!==support&&acrossBody(s.block,p.x)&&besideBody(s.block,p.y,height));
 const inside=(z:number)=>beside.some(s=>s.opaque&&s.block.topOnly&&s.back<z+HALF-.001&&s.front>z-HALF+.001);
 if(!support||!inside(p.z))return false;
 const top=support.block.y+support.block.h;
 const floors=room.surfaces.filter(s=>s===support||s.opaque&&Math.abs(s.block.y+s.block.h-top)<.01&&acrossBody(s.block,p.x));
 const span=floorSpans(floors).find(({lo,hi})=>p.z>=lo-.001&&p.z<=hi+.001);
 if(!span)return false;
 const lanes=beside.flatMap(s=>[s.front+HALF,s.back-HALF]).filter(z=>z>=span.lo+HALF-.001&&z<=span.hi-HALF+.001);
 const walls=beside.filter(s=>!s.ghost&&!s.block.topOnly);
 for(const z of [...lanes.filter(z=>z>p.z).sort((a,b)=>a-b),...lanes.filter(z=>z<p.z).sort((a,b)=>b-a)]){
  const wall=walls.some(s=>s.back<Math.max(z,p.z)&&s.front>Math.min(z,p.z));
  const why=inside(z)?'inside a ledge':wall?'a wall is in between':whyNotStand(room,p,z,'final',height,taken,.001);
  const floor=floors.find(s=>room.containsDepth(s,z));
  if(why||!floor){tried?.(z,why??'no floor');continue;}
  moveToLane(p,z,floor);
  return true;
 }
 return false;
}
