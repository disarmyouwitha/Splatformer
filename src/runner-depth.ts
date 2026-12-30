/** The runner's depth: what she can touch from where she is, and the few moves that change it.
    Only walkAroundWall, tryDrop, followSupport and a turn of the room do, and `comeForward` with FEZ depth on. */
import {quarterTurn} from './quarter-turn.ts';
import {friendlyWallContact,MIN_SWIM_CLEARANCE,HALF,HEIGHT,SWIM_HEIGHT,type Block,type Input,type State} from './physics.ts';
import {joinSpans,type RoomShape,type Span,type Surface} from './room-shape.ts';

// How far in from an edge the runner is placed when the game has to choose a
// depth. Blocks up to twice this deep centre the runner.
const standingInset=3;
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
/** Hears about each lane that was turned down, and why. Only the depth debug view listens. */
export type Tried=(z:number,why:string)=>void;
/** Blocks are known by their place in the level file. */
export const blockName=(room:RoomShape,surface?:Surface)=>surface?'block '+room.surfaces.indexOf(surface):'a crate or door';

/** Glass only counts in the runner's own lane. */
function glassInLane(room:RoomShape,surface:Surface,depth:number){
 return surface.glass&&Math.abs(depth-surface.z)<=surface.depth/2+HALF;
}

/** Standing up checks the runner's physical body depth. */
export function inStandingLane(room:RoomShape,block:Block,depth:number){
 const surface=room.surfaceOf(block);
 return !surface||Math.abs(depth-surface.z)<surface.depth/2+HALF-.001;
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
 const gripDepth=clamp(player.z,surface.z-surface.depth/2,surface.z+surface.depth/2);
 const near=Math.min(player.z,gripDepth),far=Math.max(player.z,gripDepth);
 const left=edge+(outside<0?-2*HALF:0),right=left+2*HALF;
 return !room.surfaces.some(s=>{
  if(s===surface||s.ghost||s.glass||s.invisible)return false;
  const b=s.block;
  return s.z-s.depth/2<far-.001&&s.z+s.depth/2>near+.001&&
   b.x<right-.015&&b.x+b.w>left+.015&&b.y<player.y+height-.015&&b.y+b.h>player.y+.015;
 });
}

/** Everything the runner can touch from where she is. */
export function touchable(room:RoomShape,player:State){
 const height=player.fluid?player.swimHeight??SWIM_HEIGHT:HEIGHT;
 const ground=room.surfaces.find(s=>s.block===player.ground&&!s.ghost);
 // Resolve each projected contact at the runner's height. A lower tower
 // can hide the base of a taller one without hiding its exposed upper edge.
 const aligned=room.surfaces.filter(s=>!s.ghost&&!s.glass&&!s.invisible);
 return room.surfaces.filter(surface=>{
  if(surface.ghost)return false;
  if(player.frontDrop&&!room.containsDepth(surface,player.z))return false;
  if(surface.glass)return glassInLane(room,surface,player.z);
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
   return other.z+other.depth/2>surface.z+surface.depth/2;
  }))return false;
  // An overhead platform projected from another lane must not catch
  // the runner's head while the current floor continues underneath it.
  if(ground&&b.y>player.y+.015&&b.y<player.y+height&&
   b.x<ground.block.x+ground.block.w&&b.x+b.w>ground.block.x)return false;
  // Turning behind a silhouette or standing on a lower overlapping
  // ledge must not trap the player inside a different solid.
  return !(player.x>b.x+.05&&player.x<b.x+b.w-.05&&
   player.y<b.y+b.h-.015&&player.y+height>b.y+.015);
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
  if(s===except||s.ghost||s.glass||s.invisible||b.x>=right||b.x+b.w<=left||
   b.y+b.h<=bottom+.001||b.y>=top-.001)continue;
  front=Math.max(front,s.z+s.depth/2+HALF);
 }
 return front;
}

/** Sideways movement keeps its lane and clears projected walls on the camera side. */
export function passInFront(room:RoomShape,player:State,wall:Block){
 const surface=room.surfaces.find(s=>s.block===wall&&!s.glass&&!s.invisible);
 return !!surface&&!player.dropFrom&&player.z>=surface.z+surface.depth/2+HALF-.001;
}

function overheadLedges(room:RoomShape,player:State){
 return room.surfaces.filter(s=>{
  const b=s.block;
  return !s.ghost&&b.x<player.x+HALF-.015&&b.x+b.w>player.x-HALF+.015&&
   b.y>player.y+.015&&b.y<player.y+HEIGHT-.001;
 });
}

/** Standing clearance uses the collapsed gap between the floor and the ledge. */
export function hasLowCeiling(room:RoomShape,player:State){
 return overheadLedges(room,player).some(s=>!s.block.topOnly&&(!s.glass||inStandingLane(room,s.block,player.z)));
}

/** Presentation depth for surfacing under a ledge. The gameplay lane stays put. */
export function emergeDepth(room:RoomShape,player:State){
 const cover=overheadLedges(room,player).filter(s=>!s.block.topOnly&&!s.glass&&!s.invisible&&s.z+s.depth/2>player.z+.01);
 if(cover.length)return Math.max(...cover.map(s=>s.z+s.depth/2))+.26;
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

/** Follow a connected floor around the camera side of a wall. */
export function walkAroundWall(room:RoomShape,player:State,fromX:number,toX:number,height:number,
 blocked?:(entry:number,lane:number)=>boolean,minimizeDepthShift=false,tried?:Tried){
 if(!player.ground||player.dropFrom||fromX===toX)return false;
 const dir=toX>fromX?1:-1;
 // Top-only sides can hide the runner, so they also suggest a foreground
 // route. Only solid sides can obstruct a change of depth.
 const cover=room.surfaces.filter(s=>!s.ghost&&
  s.block.y<player.y+height-.015&&s.block.y+s.block.h>player.y+.015);
 // Check the corner while there is still room to step sideways. At body
 // contact the approach can already be narrower than the camera-side lane.
 const face=(s:Surface)=>s.z+s.depth/2+HALF;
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
 const spansAt=(x:number)=>joinSpans(floor.filter(({block:b})=>x>=b.x-.001&&x<=b.x+b.w+.001)
  .map(s=>({lo:s.z-s.depth/2,hi:s.z+s.depth/2})));
 const approach=spansAt(fromX).find(({lo,hi})=>player.z>=lo&&player.z<=hi);
 if(!approach){tried?.(front,'her own floor does not reach her lane');return false;}

 const walls=cover.filter(s=>!s.block.topOnly);
 const touches=(s:Surface,x:number)=>s.block.x<x+HALF-.015&&s.block.x+s.block.w>x-HALF+.015;
 const beside=walls.filter(s=>touches(s,fromX));
 const ahead=walls.filter(({block:b})=>b.x<Math.max(fromX,entry)+HALF-.015&&b.x+b.w>Math.min(fromX,entry)-HALF+.015);
 const back=(s:Surface)=>s.z-s.depth/2-HALF;
 // Only the connected part of the approach is reachable. A wall beside
 // the runner limits how far forward she can move before rounding the corner.
 let limit=approach.hi-HALF;
 for(const s of beside){
  if(face(s)>player.z+.001)limit=Math.min(limit,back(s));
 }
 let best:number|undefined;
 const corner=spansAt(entry);
 if(!corner.length)tried?.(front,'no floor at the corner');
 for(const span of corner){
  const low=Math.max(span.lo+HALF,approach.lo+HALF,front,player.z);
  const high=Math.min(span.hi-HALF,limit);
  if(high<low-.001){
   tried?.(low,limit<span.hi-HALF?'a wall beside her is in the way':'the floor ends before the wall is cleared');
   continue;
  }
  // Both policies use the same clearance tests. The extreme reachable
  // lane can lie on a floor seam or beside another wall.
  const lanes=[high,low,...ahead.map(minimizeDepthShift?face:back),
   ...floor.map(s=>minimizeDepthShift?s.z-s.depth/2+HALF:s.z+s.depth/2-HALF)];
  for(const lane of lanes){
   if(lane<low-.001||lane>high+.001)continue;
   if(best!==undefined&&(minimizeDepthShift?lane>=best:lane<=best))continue;
   const wall=ahead.find(s=>back(s)<lane-.001&&face(s)>lane+.001);
   if(wall||blocked?.(entry,lane)){tried?.(lane,blockName(room,wall)+' is in the way');continue;}
   const track=joinSpans(floor.filter(s=>room.containsDepth(s,lane))
    .map(({block:b})=>({lo:b.x,hi:b.x+b.w})));
   if(!track.some(({lo,hi})=>lo<=Math.min(fromX,entry)&&hi>=Math.max(fromX,entry))){tried?.(lane,'the floor has a gap');continue;}
   best=lane;
  }
 }
 if(best===undefined)return false;
 player.z=best;
 return true;
}

/** Down + Jump picks a reachable landing on the runner’s side of the wall.
 * A solid column cannot be tunneled through to its own base. FEZ depth lets a hidden runner come out in `front`. */
export function tryDrop(room:RoomShape,player:State,swimming:boolean,props:readonly Block[]=[],front=false,tried?:Tried){
 const from=player.ground;
 if(!from||player.dropFrom||player.charge||player.rollTime||player.surgeFlight)return false;
 const source=room.surfaceOf(from);
 if(!source)return false;
 const overlaps=(b:Block)=>player.x+HALF>b.x+.015&&player.x-HALF<b.x+b.w-.015;
 const top=(b:Block)=>b.y+b.h;
 const height=swimming?MIN_SWIM_CLEARANCE:HEIGHT;
 // Within each route, try the highest roof first and use depth to break ties.
 const below=room.surfaces.filter(s=>!s.ghost&&!s.glass&&overlaps(s.block)&&top(s.block)<player.y-.025)
  .sort((a,b)=>top(b.block)-top(a.block)||b.z+b.depth/2-a.z-a.depth/2);
 // A wall already hiding the runner prevents changing to a lane in front
 // of it. A lower surface on the same side is still reachable.
 const hiding=front?[]:room.surfaces.filter(s=>s!==source&&!s.ghost&&!s.glass&&!s.invisible&&
  overlaps(s.block)&&s.z-s.depth/2>player.z+.001&&s.block.y<player.y+height-.001&&top(s.block)>player.y+.001);
 let landingDepth:number|undefined,backEdgeDepth:number|undefined;
 for(const target of below){
  const y=top(target.block);
  const half=Math.max(0,target.depth/2-HALF);
  const lo=target.z-half,hi=target.z+half;
  let z=clamp(player.z,lo,hi);
  // Standing still needs headroom under a solid ledge in the current lane.
  const refuse=(why:string)=>tried?.(z,blockName(room,target)+': '+why);
  if(!from.topOnly&&from.y<y+height-.001&&room.containsDepth(source,z)&&room.containsDepth(target,player.z)){
   refuse('no headroom under her floor');
   continue;
  }
  const cover=hiding.find(s=>z+HALF>s.z-s.depth/2+.001);
  if(cover){refuse(blockName(room,cover)+' hides her and is in the way');continue;}
  let exitsBackEdge=false;
  if(!hiding.length){
   const clearDepth=foregroundClearance(room,player.x-HALF+.015,player.x+HALF-.015,y,player.y+height,source);
   const near=Math.max(z,clearDepth,source.z+source.depth/2+HALF);
   const back=Math.min(z,source.z-source.depth/2-HALF);
   // The departure ledge has two edges. Either can lead to a floor on
   // the camera side of every wall along the fall.
   if(near<=hi+.001)z=near;
   else if(back>=Math.max(lo,clearDepth)-.001){
    z=back;
    exitsBackEdge=true;
   }
   else{refuse('it does not reach past what she would fall behind');continue;}
  }
  const blocked=(b:Block)=>!b.topOnly&&overlaps(b)&&b.y<y+height-.001&&top(b)>y+.001;
  const wall=room.surfaces.find(s=>s!==target&&!s.ghost&&Math.abs(s.z-z)<s.depth/2+HALF-.001&&blocked(s.block));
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
 player.z=landingDepth;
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

/** An attached squid uses the wall's lane while swimming or holding a charge. */
export function wallSwimContacts(room:RoomShape,player:State,input:Input,bodiesAtDepth:(depth:number)=>Block[]=()=>[]){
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
  const near=s.z-s.depth/2,far=s.z+s.depth/2;
  return (far>back+.001&&near<front-.001)||
   (!s.glass&&!s.invisible);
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
  .sort((a,b)=>a.z+a.depth/2-b.z-b.depth/2)
  .map(s=>s.block);
}

function blockers(room:RoomShape,player:State,track:Surface|undefined,z:number,surfaces=room.surfaces){
 const height=player.fluid?player.swimHeight??SWIM_HEIGHT:HEIGHT;
 return surfaces.filter(s=>s!==track&&!s.block.topOnly&&!s.ghost&&
  Math.abs(s.z-z)<s.depth/2+HALF&&
  s.block.y<player.y+height-.015&&s.block.y+s.block.h>player.y+.015);
}

/** Lanes worth trying on a floor, the one closest to `wanted` first. */
export function lanesOn(room:RoomShape,span:Span,wanted:number){
 return [wanted,...room.surfaces.flatMap(s=>[s.z-s.depth/2-HALF,s.z+s.depth/2+HALF]).concat(span.lo+HALF,span.hi-HALF)
  .filter(z=>z>=span.lo&&z<=span.hi).sort((a,b)=>Math.abs(a-wanted)-Math.abs(b-wanted))];
}
/** Where she stands on a floor she has just come to: near its front, but not on the edge. */
export const standOn=({lo,hi}:Span)=>hi-Math.min(standingInset,(hi-lo)/2);

export function followSupport(room:RoomShape,player:State,tried?:Tried){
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
 const spans=joinSpans(under.map(s=>({lo:s.z-s.depth/2,hi:s.z+s.depth/2})));
 const off=({lo,hi}:Span)=>Math.max(lo-player.z,player.z-hi,0);
 // Walking follows the ground the physics is standing on; landing may pick
 // any ground at this height, front first.
 const choices=landed?spans.sort((a,b)=>b.hi-a.hi):spans.filter(s=>surface.z>=s.lo&&surface.z<=s.hi);
 for(const span of choices){
  const inset=Math.min(standingInset,(span.hi-span.lo)/2);
  // Otherwise the depth only changes if the ground does not reach it.
  const wanted=landed?standOn(span):off(span)===0?player.z:clamp(player.z,span.lo+inset,span.hi-inset);
  const inside=under.filter(s=>s.z-s.depth/2<=span.hi&&s.z+s.depth/2>=span.lo);
  for(const z of lanesOn(room,span,wanted)){
   const ground=inside.find(s=>Math.abs(z-s.z)<=s.depth/2+.001);
   if(!ground||!clearTrack(room,player,ground,player.x,z)){tried?.(z,ground?'a wall is in the way':'no floor');continue;}
   player.z=z;
   if(landed)player.ground=ground.block;
   return;
  }
 }
}

export function clearTrack(room:RoomShape,player:State,track:Surface|undefined,x:number,z:number,surfaces=room.surfaces){
 return blockers(room,player,track,z,surfaces).every(({block:b})=>x<=b.x-HALF||x>=b.x+b.w+HALF);
}

export function turnLanding(room:RoomShape,player:State,dir:-1|1,ground:number,center:boolean){
 // Keep the exact world position when the same floor still supports it.
 const point=quarterTurn(player.x,player.z,dir);
 const surfaces=room.views[(room.view+dir+4)%4].surfaces;
 const track=surfaces[ground];
 if(!track)return point;
 const {block:b,z,depth}=track;
 const clear=(x:number,z:number)=>clearTrack(room,player,track,x,z,surfaces);
 const onTrack=(x:number,lane:number)=>x>=b.x&&x<=b.x+b.w&&Math.abs(lane-z)<=depth/2;
 if(center&&onTrack(point.x,point.z)&&clear(point.x,point.z))return point;
 if(center){
  // The room origin is the first deck's center, which can be between grid cells.
  const origin=quarterTurn(room.gridOrigin.x,room.gridOrigin.z,room.view+dir);
  const snap=(n:number,offset:number)=>offset+Math.round((n-offset)/room.turnCellWidth)*room.turnCellWidth;
  const x=snap(point.x,origin.x),lane=snap(point.z,origin.z);
  if(x>b.x&&x<b.x+b.w&&Math.abs(lane-z)<depth/2&&clear(x,lane))
   return {x,z:lane,centered:true};
 }
 // A clear lane behind a wall can still hide the runner. Prefer the front
 // of the same deck if it reaches past the wall at this exact screen x.
 if(!center){
  const height=player.fluid?player.swimHeight??SWIM_HEIGHT:HEIGHT;
  const front=surfaces.reduce((nearest,s)=>{
   const wall=s.block;
   if(s===track||!!s.ghost||s.glass||s.invisible||wall.topOnly||
    point.x+HALF<=wall.x||point.x-HALF>=wall.x+wall.w||
    wall.y>=player.y+height-.015||wall.y+wall.h<=player.y+.015)return nearest;
   return Math.max(nearest,s.z+s.depth/2+HALF);
  },point.z);
  if(front>point.z&&front<=z+depth/2-HALF&&clear(point.x,front))
   return {x:point.x,z:front};
 }
 if(clear(point.x,point.z)&&(!center||onTrack(point.x,point.z)))return point;
 // A 2D landing can leave the runner overhanging the support. Keep the
 // turned position on that same surface when a clear spot exists.
 const near=(value:number,lo:number,hi:number,edges:number[])=>[value,...edges,lo,hi].map(n=>clamp(n,lo,hi));
 const nearby=blockers(room,player,track,point.z,surfaces);
 const xs=near(point.x,b.x,b.x+b.w,nearby.flatMap(s=>[s.block.x-HALF,s.block.x+s.block.w+HALF]));
 const zs=near(point.z,z-depth/2,z+depth/2,nearby.flatMap(s=>[s.z-s.depth/2-HALF,s.z+s.depth/2+HALF]));
 return xs.flatMap(x=>zs.map(z=>({x,z})))
  .sort((a,b)=>Math.hypot(a.x-point.x,a.z-point.z)-Math.hypot(b.x-point.x,b.z-point.z))
  .find(({x,z})=>clear(x,z))??point;
}
