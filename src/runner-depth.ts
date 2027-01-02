/** The runner's depth: what she can touch from where she is, and the few moves that change it.
    Only walkAroundWall, tryDrop, staySupported and a turn of the room do, and `stayVisible` with FEZ depth on. */
import {quarterTurn} from './quarter-turn.ts';
import {friendlyWallContact,overlapsCeiling,MIN_SWIM_CLEARANCE,HALF,HEIGHT,SWIM_HEIGHT,type Block,type Input,type State} from './physics.ts';
import {joinSpans,type RoomShape,type Span,type Surface} from './room-shape.ts';

/** Which depth rules she follows, as `depthRules` reads them from the settings.
    - OURS (`false`): depth is real.
    - FEZ (`true`): the view is flat. Full blocks stop her at any depth, and whatever covers part of her hides her.
    - FINAL: flat as in FEZ, but she still shows while part of her does, so she can go by behind a top-only block. */
export type DepthRules=boolean|'final';
export const depthRules=(setting:number):DepthRules=>setting>=2?'final':setting>=1;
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
export const goesInFront=(s:Surface,z:number,fez:DepthRules)=>!fez&&z>=s.front+HALF-.001;
type Place=Pick<State,'x'|'y'|'z'>;
/** Whether a block is wholly nearer the camera than she is. */
const nearer=(s:Surface,z:number)=>s.back>=z+HALF-.001;
/** With depth real, blocks nearer the camera hide her once they cover all of her, standing up. Stacked ones count together.
    Measured standing, so that her form makes no difference to where she can go. */
function coversAll(room:RoomShape,{x,y,z}:Place){
 const spans=joinSpans(room.surfaces.filter(s=>s.opaque&&nearer(s,z)&&x>s.block.x+.001&&x<s.block.x+s.block.w-.001)
  .map(({block:b})=>({lo:b.y,hi:b.y+b.h})));
 return spans.some(({lo,hi})=>lo<=y+.015&&hi>=y+HEIGHT-.015);
}
/** THE rule for being hidden, for every move. Returns what hides her at a place.
    - With FEZ, any block that covers any part of her, and is nearer the camera or has her inside it.
    - With OURS and FINAL, nearer blocks that cover all of her, or one in her lane that has more than her head inside it.
    In the air, `inside` is off, as she may be on her way up through a top-only block. */
export function hiderOf(room:RoomShape,at:Place,height:number,fez:DepthRules,inside=true){
 const {x,y,z}=at,all=fez!==true&&coversAll(room,at);
 return room.surfaces.find(s=>{
  const b=s.block;
  if(!s.opaque||!(inside?s.front>z+.001:s.back>=z-.001)||!besideBody(b,y,height))return false;
  if(fez===true)return acrossBody(b,x);
  return x>b.x+.001&&x<b.x+b.w-.001&&(nearer(s,z)?all:b.y<y+height/2-.001);
 });
}
/** The top of the floor under her in her own lane, which is where a fall ends. */
const floorBelow=(room:RoomShape,p:State,x:number)=>Math.max(...room.surfaces.filter(s=>!s.ghost&&s.block!==p.dropFrom&&
 room.containsDepth(s,p.z)&&acrossBody(s.block,x)&&s.block.y+s.block.h<=p.y+.025).map(s=>s.block.y+s.block.h));
/** Whether she can go by behind a block. It has to be wholly nearer the camera, and some of her has to show, here and where
    she would come down. With FEZ the view is flat, and there is no room behind it. With FINAL there is only behind a top-only one. */
function goesBehind(room:RoomShape,s:Surface,p:State,fez:DepthRules){
 if(fez===true||fez&&!s.block.topOnly||!nearer(s,p.z))return false;
 const x=clamp(p.x,s.block.x+.02,s.block.x+s.block.w-.02);
 return [p.y,floorBelow(room,p,x)].every(y=>!coversAll(room,{x,y,z:p.z}));
}
/** Whether a top-only block stops her at its side, as a full one does: going on would put her behind it or inside it. If she
    is hidden already, after a turn, she may go on until she is out. */
function wouldHide(room:RoomShape,p:State,block:Block,height:number,fez:DepthRules,fromX:number){
 const surface=room.surfaceOf(block);
 // In front means all of her is, as for a full block. At the very edge of a floor, half of her can still be inside.
 if(!block.topOnly||!surface?.opaque||p.z>=surface.front+HALF-.001||!besideBody(block,p.y,height))return false;
 if(hiderOf(room,{...p,x:fromX},height,fez)){
  // After a turn, the next block in her own lane still stops her. From inside one, she may walk out.
  const inside=room.surfaces.some(({block:b,...s})=>s.opaque&&b!==block&&b!==p.ground&&s.back<p.z&&s.front>p.z&&
   fromX>b.x&&fromX<b.x+b.w&&besideBody(b,p.y,height));
  return !!p.turned&&!inside&&fillsLane(surface,p.z)&&block.y<p.y+height/2-.001;
 }
 if(goesBehind(room,surface,p,fez))return false;
 if(p.ground)return fez===true||nearer(surface,p.z)||block.y<p.y+height/2-.001;
 // In the air she goes past it, unless she would come down behind it or inside it.
 const inset=Math.min(HALF,block.w/2);
 return besideBody(block,floorBelow(room,p,clamp(p.x,block.x+inset,block.x+block.w-inset)),HEIGHT);
}
/** Whether a move from one place to another would hide her, when she shows now. */
export function hidesMove(room:RoomShape,p:State,fromX:number,toX:number,height:number,fez:DepthRules){
 const hidden=(x:number,y=p.y)=>!!hiderOf(room,{x,y,z:p.z},height,fez);
 if(p.ground)return hidden(toX)&&!hidden(fromX);
 // A drop has picked its lane already, so she does not steer to where it would end hidden. Any other fall looks for a place to land.
 return !!p.frontDrop&&hidden(toX,floorBelow(room,p,toX))&&!hidden(fromX,floorBelow(room,p,fromX));
}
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
const outOfWay=(room:RoomShape,s:Surface,at:Pick<State,'x'|'y'|'z'>,height:number,fez:DepthRules)=>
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
 refuse:(z:number,floor:Surface)=>string|false|undefined,tried?:Tried){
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

/** Background mode: a turn left her hidden, and she has not shown since. Until she does, only what is really at her own depth
    counts, and nothing moves her to another lane. */
export const inBackground=(room:RoomShape,p:State,fez:DepthRules)=>!!p.turned&&!!hiderOf(room,p,bodyHeight(p),fez);
/** What she can touch in background mode: the blocks in her own lane. The floor she is on comes last, as in `touchable`. */
export const laneContacts=(room:RoomShape,p:State)=>room.surfaces.filter(s=>!s.ghost&&fillsLane(s,p.z)).map(s=>s.block)
 .sort((a,b)=>Number(a===p.ground)-Number(b===p.ground));

/** Everything the runner can touch from where she is. With `fez`, a ledge at head height counts at any depth. */
export function touchable(room:RoomShape,player:State,fez:DepthRules=false){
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
export function passInFront(room:RoomShape,player:State,wall:Block,fez:DepthRules=false){
 const surface=room.surfaceOf(wall);
 return !!surface&&!surface.glass&&!surface.invisible&&!player.dropFrom&&outOfWay(room,surface,player,bodyHeight(player),fez);
}

/** Whether a block stops her at its side. A full one does unless she goes by in front of it or behind it, and a top-only one
    only where going on would hide her. */
export const stopsAtSide=(room:RoomShape,p:State,b:Block,height:number,fromX:number,fez:DepthRules)=>{
 const surface=room.surfaceOf(b);
 return b.topOnly?wouldHide(room,p,b,height,fez,fromX):!passInFront(room,p,b,fez)&&!(surface&&goesBehind(room,surface,p,fez));
};
/** Whether a block over her stops her going up. One she can stand behind holds her down even with her head behind it already.
    What she holds on a climb stops her, even behind her. */
export function stopsHead(room:RoomShape,p:State,b:Block,y:number,height:number,fez:DepthRules,held=false){
 const surface=room.surfaceOf(b),behind=surface&&goesBehind(room,surface,p,fez);
 return overlapsCeiling(p.x,y+(behind?.04:height),b)&&(held||!passInFront(room,p,b,fez));
}

const overheadLedges=(room:RoomShape,player:State)=>
 room.surfaces.filter(s=>!s.ghost&&acrossBody(s.block,player.x)&&atHeadHeight(s.block,player));

/** The ceilings that leave her no room to stand where she is. With depth real, a full block really over her, at her own depth. In
    the `flat` view of FEZ depth, a full one that shows over her at any depth, and if standing would leave her `covered`, what is
    nearer the camera too. */
export function lowCeilings(room:RoomShape,player:State,flat=false,covered?:()=>boolean){
 const ledges=room.surfaces.filter(s=>!s.ghost&&atHeadHeight(s.block,player)),over=(s:Surface)=>acrossBody(s.block,player.x,.001);
 if(!ledges.some(over))return [];
 const hidden=flat&&!!covered?.();
 const low=ledges.filter(s=>!s.block.topOnly&&(fillsLane(s,player.z)||flat&&!s.glass&&!outOfWay(room,s,player,HEIGHT,true))||
  hidden&&s.opaque&&s.front>player.z+.001);
 return low.some(over)?low.map(s=>s.block):[];
}
/** How far to the side those ceilings push her to where they end: the closest side that `walls` leave open, and where her floor
    goes on. It is 0 if there is none, as nothing pushes her off a platform. */
export function ceilingPush(room:RoomShape,player:State,low:readonly Block[],walls:readonly Block[]){
 const floors=room.surfaces.filter(s=>!s.ghost&&room.containsDepth(s,player.z)&&Math.abs(s.block.y+s.block.h-player.y)<.025).map(s=>s.block);
 /** Goes past one block after another, until nothing in the list is over or under her. */
 const past=(blocks:readonly Block[],way:number,slack:number)=>{
  let x=player.x;
  for(let b:Block|undefined;(b=blocks.find(b=>acrossBody(b,x,slack)));)x=(way>0?b.x+b.w:b.x)+way*(HALF-slack/2);
  return Math.abs(x-player.x);
 };
 const ways=[player.facing<0?-1:1,player.facing<0?1:-1].map(way=>({way,far:past(low,way,.001)}))
  .filter(({way,far})=>far<past(floors,way,.015)-.05&&!walls.some(b=>{const gap=way>0?b.x-HALF-player.x:player.x-b.x-b.w-HALF;return gap>-.02&&gap<far-.001;}));
 const best=ways.sort((a,b)=>a.far-b.far)[0];
 return best?best.way*best.far:0;
}

/** The depth to draw something at. A block that crosses its lane is beside it, or something it passes through, so whatever
    pokes past the edge shows in front of that block. Blocks wholly nearer the camera still hide it. */
export function drawnDepth(room:RoomShape,{x,y,z}:{x:number;y:number;z:number},reach:number,height:number){
 const near=room.surfaces.filter(({block:b,opaque,background})=>(opaque||background)&&
  b.x<x+reach&&b.x+b.w>x-reach&&b.y<y+height&&b.y+b.h>y+.01);
 const front=Math.max(z,...near.filter(s=>s.back<z&&s.front>z).map(s=>s.front+HALF));
 return Math.max(z,Math.min(front,...near.filter(s=>s.back>=z).map(s=>s.back-.05)));
}
/** Whether she is in the air inside a ledge, and comes down behind it. Then she is drawn in her own lane, as a silhouette, and not in
    front of it until she lands. A jump that takes her over the ledge, to `peak`, is not such a fall. */
export function landsBehind(room:RoomShape,player:State,fez:DepthRules,peak:number,reach:number,height:number){
 if(player.ground||player.wall)return false;
 const {x,y,z}=player;
 const inside=room.surfaces.filter(({block:b,opaque,back,front})=>opaque&&back<z&&front>z&&b.y+b.h>peak&&
  b.x<x+reach&&b.x+b.w>x-reach&&b.y<y+height&&b.y+b.h>y+.01);
 if(!inside.length)return false;
 const floors=room.surfaces.filter(s=>!s.ghost&&s.block!==player.dropFrom&&acrossBody(s.block,x)&&s.block.y+s.block.h<=y+.025&&
  canLand(room,s.block,player)&&landsOnFloor(room,player,s.block,fez,true)).sort((a,b)=>b.block.y+b.block.h-a.block.y-a.block.h);
 if(!floors[0])return false;
 const {block}=floors[0],there={...player,y:block.y+block.h,ground:block};
 staySupported(room,there,undefined,fez,true);
 return inside.some(s=>nearer(s,there.z));
}

/** Presentation depth for surfacing under a ledge she cannot stand up behind. The gameplay lane stays put. With something in
    front of her body as it is now, she stays a silhouette. */
export function emergeDepth(room:RoomShape,player:State,fez:DepthRules=false){
 if(room.surfaces.some(s=>s.opaque&&nearer(s,player.z)&&acrossBody(s.block,player.x)&&besideBody(s.block,player.y,bodyHeight(player))))return;
 const cover=overheadLedges(room,player).filter(s=>!s.block.topOnly&&!s.glass&&!s.invisible&&s.front>player.z+.01&&
  !goesBehind(room,s,player,fez));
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

/** What a walk needs to know to get past a corner, in front or behind: which edges she is about to meet, and the floor there. */
function cornerAhead(room:RoomShape,{y}:State,fromX:number,toX:number,height:number){
 const dir=toX>fromX?1:-1;
 const edge=({block:b}:Surface)=>dir===1?b.x:b.x+b.w;
 const floor=room.surfaces.filter(s=>!s.ghost&&!s.glass&&Math.abs(s.block.y+s.block.h-y)<.025);
 return {dir,floor,
  /** Check while there is still room to step sideways. At body contact the approach can already be too narrow. */
  meets:(s:Surface)=>dir*(edge(s)-fromX)>=HALF-.015&&dir*(edge(s)-toX)<=HALF+.5,
  /** Just past the edge. */
  entry:(s:Surface)=>edge(s)+dir*.025,
  spansAt:(x:number)=>floorSpans(floor.filter(({block:b})=>x>=b.x-.001&&x<=b.x+b.w+.001)),
  /** Full blocks, and top-only ones that reach below her head. */
  isWall:({block:b}:Surface)=>!b.topOnly||b.y<y+height/2-.001};
}

/** Follow a connected floor around the camera side of a wall, only just far enough to clear it. */
export function walkAroundWall(room:RoomShape,player:State,fromX:number,toX:number,height:number,
 blocked?:(entry:number,lane:number)=>boolean,tried?:Tried){
 if(!player.ground||player.dropFrom||fromX===toX)return false;
 const {dir,floor,meets,entry:past,spansAt,isWall}=cornerAhead(room,player,fromX,toX,height);
 // Top-only sides can hide the runner, so they also suggest a foreground
 // route. Only solid sides can obstruct a change of depth.
 const cover=room.surfaces.filter(s=>!s.ghost&&besideBody(s.block,player.y,height));
 const face=(s:Surface)=>s.front+HALF;
 let front=player.z,entry=fromX;
 for(const s of cover){
  if(s.glass||s.invisible||face(s)<=front+.001||!meets(s))continue;
  front=face(s);
  entry=past(s);
 }
 if(front===player.z)return false;
 // Any floor under her feet holds her, so one that only starts at the corner counts as soon as they reach it.
 const reach=(s:Surface)=>Math.max(0,dir===1?s.block.x-fromX:fromX-s.block.x-s.block.w);
 const approach=floorSpans(floor.filter(s=>acrossBody(s.block,fromX,-.03))).find(({lo,hi})=>player.z>=lo&&player.z<=hi);
 if(!approach){tried?.(front,'her own floor does not reach her lane');return false;}

 const walls=cover.filter(isWall);
 // A block that hides her counts as well, top-only or not. She stays a silhouette until she has walked out.
 const over=({opaque,block:b}:Surface)=>opaque&&fromX>b.x+.001&&fromX<b.x+b.w-.001;
 const beside=cover.filter(s=>over(s)||!s.block.topOnly&&acrossBody(s.block,fromX));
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
   const under=floor.filter(s=>room.containsDepth(s,lane)&&acrossBody(s.block,fromX,-.03));
   const step=Math.min(...under.map(reach)),start=fromX+dir*step;
   const track=joinSpans(floor.filter(s=>room.containsDepth(s,lane)).map(({block:b})=>({lo:b.x,hi:b.x+b.w})));
   if(!under.length||!track.some(({lo,hi})=>lo<=Math.min(start,entry)+.001&&hi>=Math.max(start,entry)-.001)){tried?.(lane,'the floor has a gap');continue;}
   if(step>0){
    // Put her toes on the new floor, so that it holds her from the first step.
    const on=start-dir*(HALF-.03);
    if(dir*(on-player.x)>0)player.x=on;
    moveToLane(player,lane,under.find(s=>reach(s)===step));
   }else moveToLane(player,lane);
   return true;
  }
 }
 return false;
}

/** With depth real, and no way around the front of everything: step back just far enough to pass behind a block in her lane, or
    forward into a gap between it and one nearer the camera, whichever is closer. Some of her still has to show there. It needs the
    same connected floor and clear path as a step to the front. */
export function walkBehind(room:RoomShape,player:State,fromX:number,toX:number,height:number,
 blocked?:(entry:number,lane:number)=>boolean,tried?:Tried,fez:DepthRules=false){
 if(!player.ground||player.dropFrom||fromX===toX)return false;
 const {y}=player,{meets,entry:past,spansAt,isWall}=cornerAhead(room,player,fromX,toX,height);
 const walls=room.surfaces.filter(s=>!s.ghost&&!s.glass&&!s.invisible&&besideBody(s.block,y,height)&&isWall(s));
 const wall=walls.find(s=>fillsLane(s,player.z)&&meets(s));
 // With FINAL, a full block stops her from any depth.
 if(!wall||fez&&!wall.block.topOnly)return false;
 const entry=past(wall),spanAt=(x:number)=>spansAt(x).find(({lo,hi})=>player.z>=lo-.001&&player.z<=hi+.001);
 const spans=[spanAt(fromX),spanAt(entry)];
 const lo=Math.min(fromX,entry)-HALF+.015,hi=Math.max(fromX,entry)+HALF-.015;
 const away=(z:number)=>Math.abs(z-player.z),lanes=[...walls.map(s=>s.back-HALF).filter(z=>z<player.z-.001),
  ...walls.map(s=>s.front+HALF).filter(z=>z>player.z+.001)];
 for(const lane of lanes.sort((a,b)=>away(a)-away(b)||a-b)){
  const back=Math.min(lane,player.z)-HALF+.001,front=Math.max(lane,player.z)+HALF-.001;
  const beside=walls.find(s=>acrossBody(s.block,fromX)&&s.front>back&&s.back<front)??
   walls.find(s=>fillsLane(s,lane)&&s.block.x<hi&&s.block.x+s.block.w>lo);
  const why=spans.some(s=>!s||lane<s.lo+HALF-.001||lane>s.hi-HALF+.001)?'no floor there':beside?blockName(room,beside)+' is in the way':
   coversAll(room,{x:entry,y,z:lane})?'she would be hidden completely':blocked?.(entry,lane)&&'something is in the way';
  if(why){tried?.(lane,why);continue;}
  moveToLane(player,lane);
  return true;
 }
 return false;
}

/** Everything a search for a landing needs to know. `below` is every floor under her, the highest first. */
type Drop={room:RoomShape;player:State;source:Surface;below:readonly Surface[];height:number;props:readonly Block[];tried?:Tried};
/** FEZ and OURS: off the front edge of what she stands on, or else off its back. A lower floor in front beats a higher one behind. */
function landingOffEdge({room,player,source,below,height,props,tried}:Drop,fez:boolean){
 const from=source.block,overlaps=(b:Block)=>acrossBody(b,player.x),top=(b:Block)=>b.y+b.h;
 // Whatever is above her middle now only covers her head, and she falls away from it.
 const middle=player.y+bodyHeight(player)/2;
 let landingDepth:number|undefined,backEdgeDepth:number|undefined;
 for(const target of below){
  const y=top(target.block);
  const half=Math.max(0,target.depth/2-HALF);
  const lo=target.z-half,hi=target.z+half;
  let z=clamp(player.z,lo,hi);
  // In the flat view this floor would catch her, and crush her under the one she left. Only a squid fits.
  const caught=fez&&from.y>=y+MIN_SWIM_CLEARANCE&&from.y<y+height-.001&&canLand(room,target.block,player);
  // Standing still needs headroom under a solid ledge in the current lane.
  const refuse=(why:string)=>tried?.(z,blockName(room,target)+': '+why);
  if(!from.topOnly&&from.y<y+height-.001&&(fez||room.containsDepth(source,z)&&room.containsDepth(target,player.z))){
   refuse('no headroom under her floor');
   if(caught)break;
   continue;
  }
  let exitsBackEdge=false;
  const clearDepth=foregroundClearance(room,player.x-HALF+.015,player.x+HALF-.015,y,middle,source);
  const near=Math.max(z,clearDepth,source.front+HALF);
  const back=Math.min(z,source.back-HALF);
  // The departure ledge has two edges. Either can lead to a floor on the camera side of every wall along the fall.
  // Off the far edge, the ledge itself must be high enough that she still shows.
  if(near<=hi+.001)z=near;
  else if(back>=Math.max(lo,clearDepth)-.001){
   z=back;
   exitsBackEdge=true;
  }
  else{refuse('it does not reach past what she would fall behind');continue;}
  // With depth real, a wall she stands behind is still in the way, even when her head shows over it.
  const between=!fez&&z>player.z&&room.surfaces.find(s=>s!==source&&s.opaque&&nearer(s,player.z)&&s.back<z&&
   overlaps(s.block)&&besideBody(s.block,player.y,height)&&s.block.y<middle);
  if(between){refuse(blockName(room,between)+' is in the way');continue;}
  const there={x:player.x,y,z};
  const hiding=hiderOf(room,there,height,fez);
  if(hiding){
   refuse('she would land hidden behind '+blockName(room,hiding));
   if(caught)break;
   continue;
  }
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
 return landingDepth??backEdgeDepth;
}
/** FINAL: the highest floor below where she fits and some of her shows. She falls straight through a top-only block, unless she would
    land with her head inside it. Otherwise she goes off the front, as far out as it takes, and only then off the back. She never goes
    through a wall to get there. */
function landingBelow({room,player,source,below,height,props,tried}:Drop){
 const from=source.block,overlaps=(b:Block)=>acrossBody(b,player.x),top=(b:Block)=>b.y+b.h;
 const across=room.surfaces.filter(s=>s!==source&&!s.ghost&&!s.glass&&overlaps(s.block));
 const front=Math.max(player.z,source.front+HALF),back=Math.min(player.z,source.back-HALF);
 const edges=across.flatMap(s=>[s.front+HALF,s.back-HALF]);
 for(const target of below){
  const y=top(target.block),half=Math.max(0,target.depth/2-HALF),lo=target.z-half,hi=target.z+half;
  if(!from.topOnly&&from.y<y+height-.001){tried?.(player.z,blockName(room,target)+': no headroom under her floor');continue;}
  /** What is wrong with falling to this floor in a lane, or nothing. */
  const why=(z:number)=>{
   const near=Math.min(z,player.z),far=Math.max(z,player.z),there={x:player.x,y,z};
   const wall=across.find(s=>{
    const b=s.block;
    // One she is beside now, between the two lanes. She may step out of a top-only one she is in.
    if(!fillsLane(s,player.z)&&b.y<player.y+HEIGHT/2&&besideBody(b,player.y,HEIGHT)&&s.front>near+.001&&s.back<far-.001)return true;
    if(s===target)return false;
    // One that would stop the fall, or leave no room to stand.
    if(fillsLane(s,z)&&b.y<player.y-.01&&top(b)>y+.015&&(!b.topOnly||top(b)<player.y-.025))return true;
    return !b.topOnly&&besideBody(b,y,height,.001)&&(fillsLane(s,z)||b.y>y+.015&&!covered(room,s,there,height));
   });
   if(wall||props.some(b=>!b.topOnly&&overlaps(b)&&besideBody(b,y,height,.001)))return blockName(room,wall)+' is in the way';
   const hiding=hiderOf(room,there,height,'final');
   return hiding&&'she would land hidden behind '+blockName(room,hiding);
  };
  const fits=[front,back,lo,hi,...edges].filter(z=>z>=lo-.001&&z<=hi+.001);
  const clear=[...fits.filter(z=>z>=front-.001).sort((a,b)=>a-b),...fits.filter(z=>z<=back+.001).sort((a,b)=>b-a)];
  const through=from.topOnly?[clamp(player.z,lo,hi)]:[];
  // Measured standing, as a squid stands up again.
  for(const z of from.y<y+HEIGHT-.001?[...clear,...through]:[...through,...clear]){
   const refused=why(z);
   if(!refused)return z;
   tried?.(z,blockName(room,target)+': '+refused);
  }
 }
}

/** Down + Jump picks a landing below. She has to show before the drop and where she lands.
 * A solid column cannot be tunneled through to its own base. With `fez`, the landing needs headroom as the view shows it. */
export function tryDrop(room:RoomShape,player:State,swimming:boolean,props:readonly Block[]=[],fez:DepthRules=false,tried?:Tried){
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
 const hider=hiderOf(room,player,bodyHeight(player),fez);
 if(hider){tried?.(player.z,blockName(room,hider)+' hides her');return false;}
 const drop={room,player,source,below,height,props,tried};
 const landingDepth=fez==='final'?landingBelow(drop):landingOffEdge(drop,fez);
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
export function wallSwimContacts(room:RoomShape,player:State,input:Input,bodiesAtDepth:(depth:number)=>Block[]=()=>[],fez:DepthRules=false){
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

/** What is wrong with standing at a depth, or nothing. Every search for a place to stand asks this. What they prefer is their own.
    `taken` says where a crate or door stands, and `slack` is how close to a wall still counts as just touching it. */
export function whyNotStand(room:RoomShape,p:State,z:number,fez:DepthRules,height=bodyHeight(p),taken?:(z:number)=>boolean,slack=0){
 const hiding=hiderOf(room,{...p,z},height,fez);
 return hiding?'hidden behind '+blockName(room,hiding):!clearTrack(room,p,undefined,p.x,z,room.surfaces,slack)?'a wall is in the way':
  taken?.(z)?'a crate or door is in the way':undefined;
}
/** Where she can stand on a floor at her height: her own lane if she shows there, or else the closest place in front, or else, with
    depth real, the closest place behind where some of her shows. Never inside a block, and never on air. */
export function standingSpot(room:RoomShape,p:State,fez:DepthRules,taken?:(z:number)=>boolean){
 const height=fez===true?bodyHeight(p):HEIGHT,{x,y}=p;
 const floors=room.surfaces.filter(s=>!s.ghost&&!s.glass&&Math.abs(s.block.y+s.block.h-y)<.01&&acrossBody(s.block,x));
 const at=(z:number)=>{
  const floor=floors.find(s=>room.containsDepth(s,z));
  return floor&&!whyNotStand(room,p,z,fez,height,taken)?{z,floor}:undefined;
 };
 const inFront=(z:number)=>!room.surfaces.some(s=>s.opaque&&nearer(s,z)&&acrossBody(s.block,x)&&besideBody(s.block,y,height));
 const lanes=room.surfaces.flatMap(s=>[s.front+HALF,s.back-HALF]).concat(floors.flatMap(s=>[s.front-HALF,s.back+HALF]))
  .sort((a,b)=>Math.abs(a-p.z)-Math.abs(b-p.z));
 const first=(list:number[])=>{for(const z of list){const spot=at(z);if(spot)return spot;}};
 return at(p.z)??first(lanes.filter(inFront))??(fez===true?undefined:first(lanes));
}

/** FEZ's second depth rule, with FEZ depth on or off: she never stands on air. If the floor she is on misses her lane,
    she moves onto it. Otherwise her lane stays. */
export function staySupported(room:RoomShape,player:State,tried?:Tried,fez:DepthRules=false,fromAir=false,taken?:(z:number)=>boolean){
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
 if(room.containsDepth(surface,player.z)){
  // A landing keeps her lane, unless that is behind or inside a block. Only a turn leaves her there.
  if(!fromAir||player.turned||!hiderOf(room,player,bodyHeight(player),fez))return;
  const spot=standingSpot(room,player,fez,taken);
  if(spot)moveToLane(player,spot.z,spot.floor.block===support?undefined:spot.floor);
  return;
 }
 // A projected landing can still select reachable support at another depth.
 const landed=previous!==undefined&&Math.abs(previous-top)>.01;
 const under=room.surfaces.filter(s=>s===surface||!s.ghost&&canLand(room,s.block,player)&&
  Math.abs(s.block.y+s.block.h-top)<.01&&player.x>=s.block.x-HALF&&player.x<=s.block.x+s.block.w+HALF);
 const spans=floorSpans(under);
 // Walking follows the ground the physics is standing on; landing may pick
 // any ground at this height, front first.
 const choices=landed?spans.sort((a,b)=>b.hi-a.hi):spans.filter(s=>surface.z>=s.lo&&surface.z<=s.hi);
 for(const span of choices){
  const find=(shows:boolean)=>laneOn(room,under,span,standOn(span,player.z),z=>shows
   ?whyNotStand(room,player,z,fez,undefined,taken):!clearTrack(room,player,undefined,player.x,z)&&'a wall is in the way',tried);
  // Landing never hides her. With no place on it where she shows, she keeps her lane, in front. Only a turn leaves her hidden.
  const lane=find(true)??(hiderOf(room,player,bodyHeight(player),fez)&&find(false));
  if(!lane)continue;
  moveToLane(player,lane.z,landed?lane.floor:undefined);
  return;
 }
}

/** Whether landing on this block puts her on real floor, outside every block: in her own lane, or in one it can move her to. */
export function landsOnFloor(room:RoomShape,player:State,block:Block,fez:DepthRules,fromAir=false,taken?:(z:number)=>boolean){
 const p={...player,y:block.y+block.h,ground:block};
 staySupported(room,p,undefined,fez,fromAir,taken);
 const surface=room.surfaceOf(p.ground);
 if(!surface)return true;
 return room.containsDepth(surface,p.z)&&(!fromAir||!!p.turned||!hiderOf(room,p,bodyHeight(p),fez));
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
