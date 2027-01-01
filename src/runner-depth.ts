/** The runner's depth: what she can touch from where she is, and the few moves that change it.
    Only walkAroundWall, tryDrop, staySupported and a turn of the room do, and `stayVisible` with FEZ depth on. */
import {quarterTurn} from './quarter-turn.ts';
import {friendlyWallContact,MIN_SWIM_CLEARANCE,HALF,HEIGHT,SWIM_HEIGHT,type Block,type Input,type State} from './physics.ts';
import {joinSpans,type RoomShape,type Span,type Surface} from './room-shape.ts';

const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));

// The questions every search for a lane asks. Each is answered here and nowhere else.

/** How tall she is now. */
export const bodyHeight=(p:State)=>p.fluid?p.swimHeight??SWIM_HEIGHT:HEIGHT;
/** Whether a block is level with some part of a body this tall, standing at `y`. Just touching does not count. */
export const besideBody=(b:Block,y:number,height:number,slack=.015)=>b.y<y+height-slack&&b.y+b.h>y+slack;
/** Whether a block is over, under or behind her on screen. */
export const acrossBody=(b:Block,x:number,slack=.015)=>x>b.x-HALF+slack&&x<b.x+b.w+HALF-slack;
/** Whether a block's depth leaves no room for her in this lane. Just touching it is fine, give or take `slack`. */
const fillsLane=(s:Surface,z:number,slack=.001)=>Math.abs(s.z-z)<s.depth/2+HALF-slack;
/** Whether something in this lane goes by in front of a block, so that the block is not in its way. This is where the two
    sets of rules part. With depth real, it does if the block is wholly behind it. With `fez` the view is flat, and nothing is. */
export const goesInFront=(s:Surface,z:number,fez:boolean)=>!fez&&z>=s.front+HALF-.001;
/** FEZ looks from the front, and only the first block that collides counts. Whether something nearer the camera covers all
    of a block that her body could meet from here. A block in her own lane is really there, and always counts. */
function covered(room:RoomShape,s:Surface,{x,y,z}:Pick<State,'x'|'y'|'z'>,height:number){
 if(!s.opaque||fillsLane(s,z))return false;
 const {block:b}=s;
 const xs=[x-HALF+.02,x,x+HALF-.02].map(n=>clamp(n,b.x+.015,b.x+b.w-.015));
 const ys=[y+.02,y+height/2,y+height-.02].map(n=>clamp(n,b.y+.015,b.y+b.h-.015));
 return xs.every(x=>ys.every(y=>room.visibleRim(b,x,y)===undefined));
}
/** Whether a block is out of her way: she goes by in front of it or, with `fez`, something covers it. */
const outOfWay=(room:RoomShape,s:Surface,at:Pick<State,'x'|'y'|'z'>,height:number,fez:boolean)=>
 goesInFront(s,at.z,fez)||fez&&covered(room,s,at,height);
/** The stretches of depth these floors cover. */
export const floorSpans=(floors:readonly Surface[])=>joinSpans(floors.map(({back:lo,front:hi})=>({lo,hi})));
/** The one place that moves her to another lane. */
export function moveToLane(p:State,z:number,floor?:Surface){
 p.z=z;
 if(floor)p.ground=floor.block;
}
/** The first good lane on a stretch of floor, starting from `wanted`. `refuse` says what is wrong with one. */
export function laneOn(room:RoomShape,floors:readonly Surface[],span:Span,wanted:number,
 refuse:(z:number,floor:Surface)=>string|false,tried?:Tried){
 // Beside every block and at both ends of the floor, the closest to `wanted` first.
 const edges=room.surfaces.flatMap(s=>[s.back-HALF,s.front+HALF]).concat(span.lo+HALF,span.hi-HALF)
  .filter(z=>z>=span.lo&&z<=span.hi).sort((a,b)=>Math.abs(a-wanted)-Math.abs(b-wanted));
 for(const z of [wanted,...edges]){
  const floor=floors.find(s=>s.back<=span.hi&&s.front>=span.lo&&Math.abs(z-s.z)<=s.depth/2+.001);
  const why=floor?refuse(z,floor):'no floor';
  if(!why)return {z,floor:floor!};
  tried?.(z,why);
 }
}

/** Hears about each lane that was turned down, and why. Only the depth debug view listens. */
export type Tried=(z:number,why:string)=>void;
/** Blocks are known by their place in the level file. */
export const blockName=(room:RoomShape,surface?:Surface)=>surface?'block '+room.surfaces.indexOf(surface):'a crate or door';

/** Standing up checks the runner's physical body depth. */
export function inStandingLane(room:RoomShape,block:Block,depth:number){
 const surface=room.surfaceOf(block);
 return !surface||fillsLane(surface,depth);
}

export function canLand(room:RoomShape,block:Block,player:Pick<State,'x'|'z'>){
 const surface=room.surfaceOf(block);
 if(!surface||room.containsDepth(surface,player.z))return true;
 const b=surface.block;
 const x=clamp(player.x,b.x+.015,b.x+b.w-.015);
 const y=b.y+b.h+.025;
 return !room.hiddenAt(x,y,surface.z,b)&&!room.hiddenAt(x,y,player.z,b);
}

export function canGrip(room:RoomShape,block:Block,face:'left'|'right',player:State,height:number){
 const surface=room.surfaceOf(block);
 if(!surface||room.containsDepth(surface,player.z))return true;
 const edge=face==='left'?block.x:block.x+block.w;
 const outside=face==='left'?-1:1;
 const x=edge-outside*.015;
 const y=(Math.max(block.y,player.y)+Math.min(block.y+block.h,player.y+height))/2;
 if(room.hiddenAt(x,y,surface.z,block)||room.hiddenAt(x,y,player.z,block)||
  room.hiddenAt(player.x,player.y+height/2,player.z,block))return false;

 // A flush block can hide the approach without covering the face in the
 // side view. Check the body space just outside the face across the gap.
 const gripDepth=clamp(player.z,surface.back,surface.front);
 const near=Math.min(player.z,gripDepth),far=Math.max(player.z,gripDepth);
 const left=edge+(outside<0?-2*HALF:0),right=left+2*HALF;
 return !room.surfaces.some(s=>{
  if(s===surface||!s.opaque)return false;
  const b=s.block;
  return s.back<far-.001&&s.front>near+.001&&
   b.x<right-.015&&b.x+b.w>left+.015&&besideBody(b,player.y,height);
 });
}

/** Everything the runner can touch from where she is. With `fez`, a ledge at head height counts at any depth. */
export function touchable(room:RoomShape,player:State,fez=false){
 const height=bodyHeight(player);
 const ground=room.surfaces.find(s=>s.block===player.ground&&!s.ghost);
 // Resolve each projected contact at the runner's height. A lower tower
 // can hide the base of a taller one without hiding its exposed upper edge.
 const aligned=room.surfaces.filter(s=>s.opaque);
 return room.surfaces.filter(surface=>{
  if(surface.ghost)return false;
  if(player.frontDrop&&!room.containsDepth(surface,player.z))return false;
  // Glass only counts in her own lane.
  if(surface.glass)return fillsLane(surface,player.z,-1e-9);
  if(room.containsDepth(surface,player.z))return true;
  const {block:b}=surface;
  if(b.topOnly)return true;
  // A side contact belongs to the first solid at the contact height.
  // Test the edge itself, including partially overlapping footprints.
  if(!surface.invisible&&aligned.some(other=>{
   if(other===surface||other.block.topOnly)return false;
   const a=other.block;
   if(a.y>=b.y+b.h||b.y>=a.y+a.h)return false;
   const edge=player.x>b.x+b.w/2?b.x+b.w:b.x;
   if(edge<a.x-.001||edge>a.x+a.w+.001)return false;
   const low=Math.max(b.y,player.y),high=Math.min(b.y+b.h,player.y+height);
   if(low>=high||a.y>low+.015||a.y+a.h<high-.015)return false;
   if(other===ground)return true;
   return other.front>surface.front;
  }))return false;
  // A ledge behind her must not catch her head while her floor goes on in front of it.
  // One nearer the camera stops her, as a wall would. She would be hidden behind it.
  if(outOfWay(room,surface,player,height,fez)&&ground&&b.y>player.y+.015&&b.y<player.y+height&&
   b.x<ground.block.x+ground.block.w&&b.x+b.w>ground.block.x)return false;
  // Turning behind a silhouette or standing on a lower overlapping
  // ledge must not trap the player inside a different solid.
  return !(player.x>b.x+.05&&player.x<b.x+b.w-.05&&
   besideBody(b,player.y,height));
 // The solver uses the last contact for coplanar surfaces.
 }).sort((a,b)=>{
  // Keep the current support last while it still overlaps the runner.
  // This breaks ties between equal-height floors without changing which
  // platforms are reachable in the shared projection.
  if(ground&&(a===ground||b===ground))return a===ground?1:-1;
  const local=Number(room.containsDepth(a,player.z))-Number(room.containsDepth(b,player.z));
  if(local)return local;
  return Number(a.glass)-Number(b.glass)||
   Math.abs(player.z-b.z)-Math.abs(player.z-a.z)||a.z-b.z;
 }).map(({block})=>block);
}

/** Minimum camera-side depth that clears the swept area. */
export function foregroundClearance(room:RoomShape,left:number,right:number,bottom:number,top:number,except?:Surface){
 let front=-Infinity;
 for(const s of room.surfaces){
  const b=s.block;
  if(s===except||!s.opaque||b.x>=right||b.x+b.w<=left||
   b.y+b.h<=bottom+.001||b.y>=top-.001)continue;
  front=Math.max(front,s.front+HALF);
 }
 return front;
}

/** Whether a block's underside is lower than her head, with room below it. */
const atHeadHeight=(b:Block,player:State)=>b.y>player.y+.015&&b.y<player.y+HEIGHT-.001;

/** Sideways movement keeps its lane and clears projected walls on the camera side. */
export function passInFront(room:RoomShape,player:State,wall:Block,fez=false){
 const surface=room.surfaceOf(wall);
 return !!surface&&!surface.glass&&!surface.invisible&&!player.dropFrom&&outOfWay(room,surface,player,bodyHeight(player),fez);
}

const overheadLedges=(room:RoomShape,player:State)=>
 room.surfaces.filter(s=>!s.ghost&&acrossBody(s.block,player.x)&&atHeadHeight(s.block,player));

/** Whether a ledge keeps her from standing up. It has to agree with `touchable` on which ledges she can walk past. */
export function hasLowCeiling(room:RoomShape,player:State,fez=false){
 return overheadLedges(room,player).some(s=>!s.block.topOnly&&!outOfWay(room,s,player,HEIGHT,fez)&&
  (!s.glass||inStandingLane(room,s.block,player.z)));
}

/** The depth to draw something at. A block that crosses its lane is beside it, or something it passes through, so whatever
    pokes past the edge shows in front of that block. Blocks wholly nearer the camera still hide it. */
export function drawnDepth(room:RoomShape,{x,y,z}:{x:number;y:number;z:number},reach:number,height:number){
 const near=room.surfaces.filter(({block:b,opaque,background})=>(opaque||background)&&
  b.x<x+reach&&b.x+b.w>x-reach&&b.y<y+height&&b.y+b.h>y+.01);
 const front=Math.max(z,...near.filter(s=>s.back<z&&s.front>z).map(s=>s.front+HALF));
 return Math.max(z,Math.min(front,...near.filter(s=>s.back>=z).map(s=>s.back-.05)));
}

/** Presentation depth for surfacing under a ledge. The gameplay lane stays put. */
export function emergeDepth(room:RoomShape,player:State){
 const cover=overheadLedges(room,player).filter(s=>!s.block.topOnly&&!s.glass&&!s.invisible&&s.front>player.z+.01);
 if(cover.length)return Math.max(...cover.map(s=>s.front))+.26;
}

/** A jump can reach a projected underside even when walking clears it. */
export function jumpCeilings(room:RoomShape,player:State){
 return room.surfaces.filter(s=>!s.ghost&&!s.block.topOnly&&!s.invisible&&
  (!s.glass||inStandingLane(room,s.block,player.z))).map(s=>s.block);
}

export function nearbyProjectedLedge(room:RoomShape,player:State){
 return room.surfaces.find(({block:b})=>b.x<player.x+1.8&&b.x+b.w>player.x-1.8&&
  b.y+b.h>player.y+.015&&b.y<player.y+2.2&&room.isProjectedLedge(b)&&
  room.visibleRim(b,b.x+b.w/2,b.y+b.h/2)===undefined)?.block;
}

/** Follow a connected floor around the camera side of a wall, only just far enough to clear it. */
export function walkAroundWall(room:RoomShape,player:State,fromX:number,toX:number,height:number,
 blocked?:(entry:number,lane:number)=>boolean,tried?:Tried){
 if(!player.ground||player.dropFrom||fromX===toX)return false;
 const dir=toX>fromX?1:-1;
 // Top-only sides can hide the runner, so they also suggest a foreground
 // route. Only solid sides can obstruct a change of depth.
 const cover=room.surfaces.filter(s=>!s.ghost&&besideBody(s.block,player.y,height));
 // Check the corner while there is still room to step sideways. At body
 // contact the approach can already be narrower than the camera-side lane.
 const face=(s:Surface)=>s.front+HALF;
 let front=player.z,entry=fromX;
 for(const s of cover){
  if(s.glass||s.invisible||face(s)<=front+.001)continue;
  const edge=dir===1?s.block.x:s.block.x+s.block.w;
  if(dir*(edge-fromX)<HALF-.015||dir*(edge-toX)>HALF+.5)continue;
  front=face(s);
  entry=edge+dir*.025;
 }
 if(front===player.z)return false;
 const floor=room.surfaces.filter(s=>!s.ghost&&!s.glass&&Math.abs(s.block.y+s.block.h-player.y)<.025);
 const spansAt=(x:number)=>floorSpans(floor.filter(({block:b})=>x>=b.x-.001&&x<=b.x+b.w+.001));
 const approach=spansAt(fromX).find(({lo,hi})=>player.z>=lo&&player.z<=hi);
 if(!approach){tried?.(front,'her own floor does not reach her lane');return false;}

 const walls=cover.filter(s=>!s.block.topOnly);
 // A block that hides her counts as well, top-only or not. She stays a silhouette until she has walked out.
 const hides=({opaque,block:b}:Surface)=>opaque&&fromX>b.x+.001&&fromX<b.x+b.w-.001;
 const beside=cover.filter(s=>hides(s)||!s.block.topOnly&&acrossBody(s.block,fromX));
 const ahead=walls.filter(({block:b})=>b.x<Math.max(fromX,entry)+HALF-.015&&b.x+b.w>Math.min(fromX,entry)-HALF+.015);
 const back=(s:Surface)=>s.back-HALF;
 // Only the connected part of the approach is reachable. A wall beside
 // the runner limits how far forward she can move before rounding the corner.
 let limit=approach.hi-HALF;
 for(const s of beside){
  if(face(s)>player.z+.001)limit=Math.min(limit,back(s));
 }
 const corner=spansAt(entry);
 if(!corner.length)tried?.(front,'no floor at the corner');
 for(const span of corner){
  const low=Math.max(span.lo+HALF,approach.lo+HALF,front,player.z);
  const high=Math.min(span.hi-HALF,limit);
  if(high<low-.001){
   tried?.(low,limit<span.hi-HALF?'a wall beside her is in the way':'the floor ends before the wall is cleared');
   continue;
  }
  // The closest clear lane can lie on a floor seam or beside another wall.
  const lanes=[low,high,...ahead.flatMap(s=>[face(s),back(s)]),...floor.flatMap(s=>[s.back,s.front-HALF])];
  for(const lane of lanes.sort((a,b)=>a-b)){
   if(lane<low-.001||lane>high+.001)continue;
   const wall=ahead.find(s=>fillsLane(s,lane));
   if(wall||blocked?.(entry,lane)){tried?.(lane,blockName(room,wall)+' is in the way');continue;}
   const track=joinSpans(floor.filter(s=>room.containsDepth(s,lane))
    .map(({block:b})=>({lo:b.x,hi:b.x+b.w})));
   if(!track.some(({lo,hi})=>lo<=Math.min(fromX,entry)&&hi>=Math.max(fromX,entry))){tried?.(lane,'the floor has a gap');continue;}
   moveToLane(player,lane);
   return true;
  }
 }
 return false;
}

/** What hides her in this lane. A block that crosses the lane does not, as she is drawn in front of it. */
const hiderOf=(room:RoomShape,{x,y,z}:Pick<State,'x'|'y'|'z'>,height:number)=>room.surfaces.find(({opaque,back,block:b})=>
 opaque&&back>=z-.001&&x>b.x+.001&&x<b.x+b.w-.001&&y+height/2>b.y+.001&&y+height/2<b.y+b.h-.001);

/** Down + Jump picks a landing below. She has to show before the drop and where she lands.
 * A solid column cannot be tunneled through to its own base. With `fez`, the landing needs headroom as the view shows it. */
export function tryDrop(room:RoomShape,player:State,swimming:boolean,props:readonly Block[]=[],fez=false,tried?:Tried){
 const from=player.ground;
 if(!from||player.dropFrom||player.charge||player.rollTime||player.surgeFlight)return false;
 const source=room.surfaceOf(from);
 if(!source)return false;
 const overlaps=(b:Block)=>acrossBody(b,player.x);
 const top=(b:Block)=>b.y+b.h;
 const height=swimming?MIN_SWIM_CLEARANCE:HEIGHT;
 // Within each route, try the highest roof first and use depth to break ties.
 const below=room.surfaces.filter(s=>!s.ghost&&!s.glass&&overlaps(s.block)&&top(s.block)<player.y-.025)
  .sort((a,b)=>top(b.block)-top(a.block)||b.front-a.front);
 const hider=hiderOf(room,player,bodyHeight(player));
 if(hider){tried?.(player.z,blockName(room,hider)+' hides her');return false;}
 let landingDepth:number|undefined,backEdgeDepth:number|undefined;
 for(const target of below){
  const y=top(target.block);
  const half=Math.max(0,target.depth/2-HALF);
  const lo=target.z-half,hi=target.z+half;
  let z=clamp(player.z,lo,hi);
  // Standing still needs headroom under a solid ledge in the current lane.
  const refuse=(why:string)=>tried?.(z,blockName(room,target)+': '+why);
  if(!from.topOnly&&from.y<y+height-.001&&(fez||room.containsDepth(source,z)&&room.containsDepth(target,player.z))){
   refuse('no headroom under her floor');
   continue;
  }
  let exitsBackEdge=false;
  const clearDepth=foregroundClearance(room,player.x-HALF+.015,player.x+HALF-.015,y,player.y+height,source);
  const near=Math.max(z,clearDepth,source.front+HALF);
  const back=Math.min(z,source.back-HALF);
  // The departure ledge has two edges. Either can lead to a floor on the camera side of every wall along the fall.
  // Off the far edge, the ledge itself must be high enough not to hide her.
  if(near<=hi+.001)z=near;
  else if(back>=Math.max(lo,clearDepth)-.001){
   if(source.opaque&&besideBody(from,y,height)){refuse('she would land hidden behind '+blockName(room,source));continue;}
   z=back;
   exitsBackEdge=true;
  }
  else{refuse('it does not reach past what she would fall behind');continue;}
  const there={x:player.x,y,z};
  const blocked=(b:Block)=>!b.topOnly&&overlaps(b)&&besideBody(b,y,height,.001);
  const wall=room.surfaces.find(s=>s!==target&&!s.ghost&&(fillsLane(s,z)||fez&&!s.glass&&s.block.y>y+.015&&!covered(room,s,there,height))&&blocked(s.block));
  if(wall||props.some(blocked)){refuse(blockName(room,wall)+' is in the way');continue;}
  // Check lower foreground roofs before falling back to the back edge.
  if(exitsBackEdge){
   backEdgeDepth??=z;
   continue;
  }
  landingDepth=z;
  break;
 }
 landingDepth??=backEdgeDepth;
 if(landingDepth===undefined)return false;
 moveToLane(player,landingDepth);
 player.dropFrom=from;
 // Keep the chosen depth through the fall so a projected roof cannot replace the landing.
 player.frontDrop=true;
 player.ground=null;
 player.wall=player.ledgeHang=player.rollWall=null;
 player.rollInput.ledgeTime=player.rollInput.lipTime=0;
 player.rollInput.lip=null;
 player.vy=-1;
 return true;
}

/** An attached squid uses the wall's lane while swimming or holding a charge. A ledge behind her is only
    there to land on, unless `fez` is on. */
export function wallSwimContacts(room:RoomShape,player:State,input:Input,bodiesAtDepth:(depth:number)=>Block[]=()=>[],fez=false){
 const grip=player.wall;
 if(!input.fluid||player.dropFrom||!grip||!friendlyWallContact(player)||
  !(input.up||input.climbUp||input.down||(input.surgeHeld??input.jump)||player.rollWall))return;
 const wall=room.surfaceOf(grip.b);
 if(!wall)return;
 const depth=room.containsDepth(wall,player.z)?player.z:wall.z;
 // Reaching across lanes needs open body space all the way to the grip.
 // In the wall's own lane this interval reduces to the runner's depth.
 const back=Math.min(player.z,depth)-HALF,front=Math.max(player.z,depth)+HALF;
 const contacts=room.surfaces.filter(s=>{
  if(!!s.ghost||s===wall)return false;
  const near=s.back,far=s.front;
  return (far>back+.001&&near<front-.001)||
   (!s.glass&&!s.invisible&&(!outOfWay(room,s,player,bodyHeight(player),fez)||player.y>=s.block.y+s.block.h-.015));
 }).map(s=>s.block);
 const props=new Set([...bodiesAtDepth(player.z),...(depth===player.z?[]:bodiesAtDepth(depth))]);
 // Where faces line up, prefer the wall the squid is already holding.
 return [...contacts,...props,wall.block];
}

// A tower hidden by a nearer wall still has a roof. Only test that roof
// on descent, so it cannot stop the jump from below or grab the runner.
export function landingRoofs(room:RoomShape,player:State,contacts:Block[]){
 if(player.vy>=0)return [];
 return room.surfaces.filter(s=>!s.ghost&&!s.glass&&!contacts.includes(s.block)&&
  s.block!==player.dropFrom&&(!player.frontDrop||room.containsDepth(s,player.z))&&
  s.block.y+s.block.h<=player.y+.025)
  .sort((a,b)=>a.front-b.front)
  .map(s=>s.block);
}

/** What is in the way at her height in this lane, apart from the floor she is on. */
function blockers(room:RoomShape,player:State,track:Surface|undefined,z:number,surfaces=room.surfaces,slack=0){
 const height=bodyHeight(player);
 return surfaces.filter(s=>s!==track&&!s.block.topOnly&&!s.ghost&&fillsLane(s,z,slack)&&besideBody(s.block,player.y,height));
}

/** Where she stands on a floor: in her own lane if it reaches that far, or else at its closest edge, with both feet on. */
export const standOn=({lo,hi}:Span,z:number)=>{
 const inset=Math.min(HALF,(hi-lo)/2);
 return z>=lo&&z<=hi?z:clamp(z,lo+inset,hi-inset);
};

/** FEZ's second depth rule, with FEZ depth on or off: she never stands on air. If the floor she is on misses her lane,
    she moves onto it. Otherwise her lane stays. */
export function staySupported(room:RoomShape,player:State,tried?:Tried){
 const support=player.ground;
 const surface=room.surfaceOf(support);
 if(!surface)return;
 const top=surface.block.y+surface.block.h,previous=player.supportTop;
 player.supportTop=top;
 // Keep the validated landing lane instead of reselecting a projected roof.
 if(player.frontDrop&&!player.dropFrom){
  player.frontDrop=false;
  return;
 }
 // A real landing keeps the current lane, including when stepping down.
 if(room.containsDepth(surface,player.z))return;
 // A projected landing can still select reachable support at another depth.
 const landed=previous!==undefined&&Math.abs(previous-top)>.01;
 const under=room.surfaces.filter(s=>s===surface||!s.ghost&&canLand(room,s.block,player)&&
  Math.abs(s.block.y+s.block.h-top)<.01&&player.x>=s.block.x-HALF&&player.x<=s.block.x+s.block.w+HALF);
 const spans=floorSpans(under);
 // Walking follows the ground the physics is standing on; landing may pick
 // any ground at this height, front first.
 const choices=landed?spans.sort((a,b)=>b.hi-a.hi):spans.filter(s=>surface.z>=s.lo&&surface.z<=s.hi);
 for(const span of choices){
  const lane=laneOn(room,under,span,standOn(span,player.z),(z,floor)=>!clearTrack(room,player,floor,player.x,z)&&'a wall is in the way',tried);
  if(!lane)continue;
  moveToLane(player,lane.z,landed?lane.floor:undefined);
  return;
 }
}

/** Whether she fits in this lane, standing at `x`. */
export const clearTrack=(room:RoomShape,player:State,track:Surface|undefined,x:number,z:number,surfaces=room.surfaces,slack=0)=>
 !blockers(room,player,track,z,surfaces,slack).some(({block})=>acrossBody(block,x,0));

/** Where a turn puts her: exactly where she was, or the nearest spot on the same floor that has room for her. */
export function turnLanding(room:RoomShape,player:State,dir:-1|1,ground:number){
 const point=quarterTurn(player.x,player.z,dir);
 const surfaces=room.views[(room.view+dir+4)%4].surfaces;
 const track=surfaces[ground];
 if(!track)return point;
 const {block:b,z,depth}=track;
 const clear=(x:number,z:number)=>clearTrack(room,player,track,x,z,surfaces);
 if(point.x>=b.x&&point.x<=b.x+b.w&&Math.abs(point.z-z)<=depth/2&&clear(point.x,point.z))return point;
 // A 2D landing can leave the runner overhanging the support. Keep the
 // turned position on that same surface when a clear spot exists.
 const near=(value:number,lo:number,hi:number,edges:number[])=>[value,...edges,lo,hi].map(n=>clamp(n,lo,hi));
 const nearby=blockers(room,player,track,point.z,surfaces);
 const xs=near(point.x,b.x,b.x+b.w,nearby.flatMap(s=>[s.block.x-HALF,s.block.x+s.block.w+HALF]));
 const zs=near(point.z,z-depth/2,z+depth/2,nearby.flatMap(s=>[s.back-HALF,s.front+HALF]));
 return xs.flatMap(x=>zs.map(z=>({x,z})))
  .sort((a,b)=>Math.hypot(a.x-point.x,a.z-point.z)-Math.hypot(b.x-point.x,b.z-point.z))
  .find(({x,z})=>clear(x,z))??point;
}
