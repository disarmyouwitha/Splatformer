/** The FEZ depth experiment: she always comes to the front. The view is flat, so a jump between lanes does not show.
    Only the place she arrives has to be clear. She may pass through something solid on the way. */
import {HALF,HEIGHT,SWIM_HEIGHT,type Block,type State} from './physics.ts';
import {joinSpans,type RoomShape} from './room-shape.ts';
import {blockName,canGrip,clearTrack,foregroundClearance,lanesOn,standOn,type Tried} from './runner-depth.ts';

/** Moves her to the nearest floor at her height, or in front of whatever hides her. Returns whether she moved.
    `props` lists the crates and doors that meet her at a depth. */
export function comeForward(room:RoomShape,p:State,props:(depth:number)=>Block[],tried?:Tried){
 // A drop has already picked its lane, and keeps it until she lands.
 if(p.dropFrom||p.frontDrop)return false;
 const height=p.fluid?p.swimHeight??SWIM_HEIGHT:HEIGHT;
 // On the ground, a top-only block she stands inside covers her too. In the air she may be on her way up through it.
 const near=p.ground?1:-1;
 const cover=(z:number)=>room.surfaces.find(s=>!s.ghost&&!s.glass&&!s.invisible&&s.z+near*s.depth/2>=z+near*.001&&
  p.x>s.block.x+.001&&p.x<s.block.x+s.block.w-.001&&p.y+height/2>s.block.y+.001&&p.y+height/2<s.block.y+s.block.h-.001);
 const fits=(z:number)=>clearTrack(room,p,undefined,p.x,z)&&!props(z).some(b=>b!==p.ground&&
  p.x+HALF>b.x+.015&&p.x-HALF<b.x+b.w-.015&&p.y+height>b.y+.015&&p.y<b.y+b.h-.015);

 if(!p.ground){
  if(!cover(p.z))return false;
  const z=foregroundClearance(room,p.x-HALF+.015,p.x+HALF-.015,p.y,p.y+height);
  if(!fits(z)){tried?.(z,'no room for her');return false;}
  if(p.wall&&!canGrip(room,p.wall.b,p.wall.face,{...p,z},height)){tried?.(z,'she would lose her wall');return false;}
  p.z=z;
  return true;
 }

 const support=room.surfaceOf(p.ground);
 if(!support)return false;
 const top=p.ground.y+p.ground.h;
 const floors=room.surfaces.filter(s=>s===support||!s.ghost&&!s.glass&&!s.invisible&&
  Math.abs(s.block.y+s.block.h-top)<.01&&p.x>=s.block.x&&p.x<=s.block.x+s.block.w);
 const spans=joinSpans(floors.map(s=>({lo:s.z-s.depth/2,hi:s.z+s.depth/2}))).sort((a,b)=>b.hi-a.hi);
 for(const span of spans){
  const here=p.z>=span.lo-.001&&p.z<=span.hi+.001;
  if(here&&!cover(p.z))return false;
  for(const z of lanesOn(room,span,here?p.z:standOn(span))){
   const floor=floors.find(s=>room.containsDepth(s,z)),hiding=cover(z);
   if(!floor||hiding||!fits(z)){
    tried?.(z,!floor?'no floor':hiding?'hidden behind '+blockName(room,hiding):'no room for her');
    continue;
   }
   p.z=z;p.ground=floor.block;
   return true;
  }
  if(here)return false;
 }
 return false;
}
