/** FEZ's first depth rule, for when FEZ depth is on: she stays visible, unless a turn of the room hid her. The view is
    flat, so a jump between lanes does not show. Only the place she arrives has to be clear. She may pass through something
    solid on the way. The second rule, a floor under her, is `staySupported`. The third is to leave her lane alone otherwise. */
import {HALF,type Block,type State} from './physics.ts';
import type {RoomShape} from './room-shape.ts';
import {acrossBody,besideBody,blockName,bodyHeight,canGrip,clearTrack,floorSpans,foregroundClearance,laneOn,moveToLane,standOn,
 type Tried} from './runner-depth.ts';

/** Moves her in front of whatever hides her. Returns whether she moved. After a turn she walks out by herself.
    `props` lists the crates and doors that meet her at a depth. */
export function stayVisible(room:RoomShape,p:State,props:(depth:number)=>Block[],tried?:Tried){
 // A drop has already picked its lane, and keeps it until she lands.
 if(p.dropFrom||p.frontDrop)return false;
 const height=bodyHeight(p),middle=p.y+height/2;
 // On the ground, a top-only block she stands inside covers her too. In the air she may be on her way up through it.
 const hider=(z:number)=>room.surfaces.find(({opaque,front,back,block:b})=>opaque&&(p.ground?front>z+.001:back>=z-.001)&&
  p.x>b.x+.001&&p.x<b.x+b.w-.001&&middle>b.y+.001&&middle<b.y+b.h-.001);
 const fits=(z:number)=>clearTrack(room,p,undefined,p.x,z,room.surfaces,.001)&&
  !props(z).some(b=>b!==p.ground&&acrossBody(b,p.x)&&besideBody(b,p.y,height));

 if(!hider(p.z)){p.turned=false;return false;}
 if(p.turned)return false;

 if(!p.ground){
  const z=foregroundClearance(room,p.x-HALF+.015,p.x+HALF-.015,p.y,p.y+height);
  if(!fits(z)){tried?.(z,'no room for her');return false;}
  if(p.wall&&!canGrip(room,p.wall.b,p.wall.face,{...p,z},height)){tried?.(z,'she would lose her wall');return false;}
  moveToLane(p,z);
  return true;
 }

 const support=room.surfaceOf(p.ground);
 if(!support)return false;
 const top=p.ground.y+p.ground.h;
 const floors=room.surfaces.filter(s=>s===support||s.opaque&&
  Math.abs(s.block.y+s.block.h-top)<.01&&p.x>=s.block.x&&p.x<=s.block.x+s.block.w);
 for(const span of floorSpans(floors).sort((a,b)=>b.hi-a.hi)){
  const here=p.z>=span.lo-.001&&p.z<=span.hi+.001;
  const lane=laneOn(room,floors,span,here?p.z:standOn(span),z=>{
   const hiding=hider(z);
   return hiding?'hidden behind '+blockName(room,hiding):!fits(z)&&'no room for her';
  },tried);
  if(lane){moveToLane(p,lane.z,lane.floor);return true;}
  if(here)return false;
 }
 return false;
}
