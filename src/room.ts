import {courseBlocks,type Course,type Platform} from './maps.ts';
import {InkBurial} from './ink-burial.ts';
import {CELL_WIDE,quarterTurn} from './quarter-turn.ts';
import {friendlyWallContact,MIN_SWIM_CLEARANCE,takesInk,HALF,HEIGHT,SWIM_HEIGHT,faceCellCenter,faceExposed,facePoint,hitBlock,type Block,type Face,type Input,type State} from './physics.ts';

const cornerWidth=4.8;
const spawnDeckTolerance=.5;

// How far in from an edge the runner is placed when the game has to choose a
// depth. Blocks up to twice this deep centre the runner.
const standingInset=3;
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
type Span={lo:number;hi:number};
/** Touching or overlapping depth ranges, joined, so ground built from several boxes counts as one. */
function joinSpans(spans:Span[]){
 const joined:Span[]=[];
 for(const {lo,hi} of spans.slice().sort((a,b)=>a.lo-b.lo)){
  const last=joined[joined.length-1];
  if(last&&lo<=last.hi+.001)last.hi=Math.max(last.hi,hi);
  else joined.push({lo,hi});
 }
 return joined;
}
type Point={x:number;y:number;z:number};
type Surface={invisible:boolean;ghost?:boolean;block:Block;z:number;depth:number;glass:boolean;initial:Block['ink']};
export type Splat={id:number;view:number;platform:number;face:Face;x:number;y:number;z:number;
 radius:number;width:number;owner:number;trail:boolean;allowCovered?:true};
/** Room for every ink owner, counting from bare. */
export const INK_OWNERS=4;
/** The most strokes a room keeps. Buried ones are dropped long before this. */
export const MOST_SPLATS=640;
type Newest=Partial<Record<Face,number[]>>;
type RimBlock=Block&{newest:Newest};

// Shared by the four game views and the level editor.
export function roomPlatform(course:Course,index:number){
 const [left,top,width,height,coat,lane,z,depth]=course.platforms[index];
 const deckWidth=course.platforms[0][7]??course.platforms[0][2];
 const span=depth??(index===0?deckWidth:cornerWidth);
 return {x:left+width/2,y:top-height/2,z:z??((course.platforms[0][6]??0)+(lane??0)*(deckWidth-span)/2),
  width,height,depth:span,coat};
}

function spawnDepth(course:Course){
 const deck=roomPlatform(course,0);
 return deck.z+(deck.depth-cornerWidth)/2;
}

export function deckAt(course:Course,x:number,y:number,z?:number){
 return course.platforms.findIndex(([left,top,width,,coat],i)=>{
  if((i===0&&course.ghostFloor)||coat==='glass'||Math.abs(top-y)>=.001||x<left||x>left+width)return false;
  if(z===undefined)return true;
  const deck=roomPlatform(course,i);
  return Math.abs(deck.z-z)<=deck.depth/2;
 });
}

function resolveSpawn(course:Course){
 const {x,y}=course.start;
 const index=deckAt(course,x,y,course.start.z);
 const pad=index<0?undefined:roomPlatform(course,index);
 const z=course.start.z??(index>0&&pad?pad.z:spawnDepth(course));
 let deck=-1;
 if(pad?.coat==='invisible'){
  // A moved starter pad can sit just below a deck. Start on the deck
  // instead of putting the player inside its collision volume.
  deck=course.platforms.findIndex((platform,i)=>{
   if(i===0&&course.ghostFloor)return false;
   const rise=platform[1]-y;
   if(rise<-.015||rise>spawnDeckTolerance)return false;
   const s=roomPlatform(course,i);
   return s.coat!=='invisible'&&s.coat!=='glass'&&
    Math.abs(x-s.x)<s.width/2&&Math.abs(z-s.z)<s.depth/2;
  });
 }
 const support=deck<0?undefined:roomPlatform(course,deck);
 const buried=!!(pad&&support&&Math.abs(pad.x-support.x)+pad.width/2<=support.width/2+.15&&
  Math.abs(pad.z-support.z)+pad.depth/2<=support.depth/2+.15);
 return {x,y:deck<0?y:course.platforms[deck][1],z,pad:buried?index:-1};
}

/** Friendly blocks start inked on top and on every side. Only a part covered through its whole depth stays bare. */
function inkOpenSides(blocks:readonly Block[],course:Course,solids:readonly {coat?:Platform[4]}[],spans:readonly Span[]){
 const covers=(i:number)=>!(i===0&&course.ghostFloor)&&solids[i].coat!=='glass';
 for(const [index,block] of blocks.entries()){
  if(solids[index].coat!=='friendly'||(index===0&&course.ghostFloor))continue;
  const {lo,hi}=spans[index];
  for(const face of ['top','left','right'] as const){
   const cells=block.ink[face];
   for(let i=0;i<cells.length;i++){
    const at=faceCellCenter(block,face,i);
    const covering=spans.filter((_,n)=>n!==index&&covers(n)&&!faceExposed(block,face,at,[blocks[n]]));
    cells[i]=joinSpans(covering).some(span=>span.lo<=lo+.001&&span.hi>=hi-.001)?0:1;
   }
  }
 }
}

export class Room{
 private index=0;

 private readonly turnCellWidth:number;
 private readonly gridOrigin:{x:number;z:number};
 private level:number|undefined;
 private nextSplat=0;
 readonly splats:Splat[]=[];
 private readonly burial=new InkBurial();
 // Kept up to date stroke by stroke, and only sampled afresh when the view changes.
 private rims:RimBlock[]|undefined;
 private facing:Map<string,number[]>|undefined;
 private sampledDepth=NaN;
 inkRevision=0;
 private readonly views:{surfaces:Surface[];start:Point;puzzles:(Course['puzzles'][number]&Point&{mark?:{at:number;z:number}})[]}[];
 z=0;

 private readonly collapsedContacts:boolean;
 constructor(course:Course,collapsedContacts=true){
  this.collapsedContacts=collapsedContacts;
  const deck=roomPlatform(course,0);
  this.turnCellWidth=course.blockSize??CELL_WIDE;
  const center=course.blockSize===1?.5:0;
  this.gridOrigin={x:center-deck.x,z:center-deck.z};
  const solids=course.platforms.map((_,index)=>roomPlatform(course,index));
  const spawn=resolveSpawn(course);
  this.views=Array.from({length:4},(_,turn)=>{
   const project=(x:number,z:number)=>quarterTurn(x-deck.x,z-deck.z,turn);
   const platforms:Course['platforms']=solids.map((solid,i)=>{
    const center=project(solid.x,solid.z);
    const span=turn%2?solid.depth:solid.width;
    const authored=course.platforms[i];
    return [center.x-span/2,authored[1],span,solid.height,solid.coat,authored[5],null,null,authored[8]];
   });
   const blocks=courseBlocks({...course,platforms});
   inkOpenSides(blocks,course,solids,solids.map(({x,z,width,depth})=>{
    const middle=project(x,z).z,half=(turn%2?width:depth)/2;
    return {lo:middle-half,hi:middle+half};
   }));
   const surfaces=blocks.map((block,i)=>{
    const sealed=course.platforms[i][8]?.uninkableFaces;
    if(sealed?.length){
     const left=(['west','south','east','north'] as const)[turn];
     const right=(['east','north','west','south'] as const)[turn];
     block.sealed=(['top','bottom','left','right'] as const).filter(face=>sealed.includes(face==='left'?left:face==='right'?right:face));
     for(const face of block.sealed)block.ink[face].fill(0);
    }
    const {x,z,width,depth}=solids[i];
    return {block,invisible:solids[i].coat==='invisible',ghost:(i===0&&course.ghostFloor)||i===spawn.pad,z:project(x,z).z,
     depth:turn%2?width:depth,glass:solids[i].coat==='glass',initial:structuredClone(block.ink)};
   });
   const point=({x,y,z:authoredDepth}:{x:number;y:number;z?:number}):Point=>{
    const index=deckAt(course,x,y,authoredDepth);
    const z=authoredDepth??(index>0?solids[index].z:deck.z);
    return {...project(x,z),y};
   };
   return {surfaces,start:{...project(spawn.x,spawn.z),y:spawn.y},puzzles:course.puzzles.map(goal=>{
    if(!goal.ink)return {...goal,...point(goal)};
    // The bomb target, measured along its deck as this view shows it.
    const {block:index,at}=goal.ink,solid=solids[index];
    const spot=project(solid.x-solid.width/2+at,solid.z);
    return {...goal,...point(goal),mark:{at:spot.x-surfaces[index].block.x,z:spot.z}};
   })};
  });
 }

 get view(){return this.index;}
 get foregroundDepth(){return Math.max(...this.surfaces.map(surface=>surface.z+surface.depth/2))+.13;}

 get surfaces(){return this.views[this.index].surfaces;}
 get perpendicularSurfaces(){return this.views[(this.index+1)%4].surfaces;}
 get start(){return this.views[this.index].start;}
 get puzzles(){return this.views[this.index].puzzles;}

 private solid(surface:Surface){
  return !surface.ghost;
 }

 private inPlane(surface:Surface){
  return (!this.collapsedContacts||surface.glass)&&Math.abs(this.z-surface.z)<=surface.depth/2+HALF;
 }

 /** Standing up checks the runner's physical body depth. */
 inStandingLane(block:Block){
  const surface=this.surfaces.find(s=>s.block===block);
  return !surface||Math.abs(this.z-surface.z)<surface.depth/2+HALF-.001;
 }

 /** A projected contact is only available through an open gap in the view. */
 hiddenAt(x:number,y:number,depth:number,except?:Block){
  return this.surfaces.some(s=>!s.ghost&&!s.glass&&!s.invisible&&s.block!==except&&
   s.z-s.depth/2>=depth-.001&&s.z+s.depth/2>depth+.001&&
   x>s.block.x+.001&&x<s.block.x+s.block.w-.001&&y>s.block.y+.001&&y<s.block.y+s.block.h-.001);
 }

 canLand(block:Block,player:State){
  const surface=this.surfaces.find(s=>s.block===block);
  if(!surface||this.containsDepth(surface,this.z))return true;
  const b=surface.block;
  const x=clamp(player.x,b.x+.015,b.x+b.w-.015);
  const y=b.y+b.h+.025;
  return !this.hiddenAt(x,y,surface.z,b)&&!this.hiddenAt(x,y,this.z,b);
 }

 canGrip(block:Block,face:'left'|'right',player:State,height:number){
  const surface=this.surfaces.find(s=>s.block===block);
  if(!surface||this.containsDepth(surface,this.z))return true;
  const edge=face==='left'?block.x:block.x+block.w;
  const outside=face==='left'?-1:1;
  const x=edge-outside*.015;
  const y=(Math.max(block.y,player.y)+Math.min(block.y+block.h,player.y+height))/2;
  if(this.hiddenAt(x,y,surface.z,block)||this.hiddenAt(x,y,this.z,block)||
   this.hiddenAt(player.x,player.y+height/2,this.z,block))return false;

  // A flush block can hide the approach without covering the face in the
  // side view. Check the body space just outside the face across the gap.
  const gripDepth=clamp(this.z,surface.z-surface.depth/2,surface.z+surface.depth/2);
  const near=Math.min(this.z,gripDepth),far=Math.max(this.z,gripDepth);
  const left=edge+(outside<0?-2*HALF:0),right=left+2*HALF;
  return !this.surfaces.some(s=>{
   if(s===surface||s.ghost||s.glass||s.invisible)return false;
   const b=s.block;
   return s.z-s.depth/2<far-.001&&s.z+s.depth/2>near+.001&&
    b.x<right-.015&&b.x+b.w>left+.015&&b.y<player.y+height-.015&&b.y+b.h>player.y+.015;
  });
 }

 blocks(projected=false,player?:State,passUnder=true){
  if(!projected&&!this.collapsedContacts)return this.surfaces.filter(surface=>!surface.ghost&&this.inPlane(surface)).map(({block})=>block);
  const height=player?.fluid?player.swimHeight??SWIM_HEIGHT:HEIGHT;
  const ground=this.surfaces.find(s=>s.block===player?.ground&&!s.ghost&&(this.collapsedContacts||this.containsDepth(s,this.z)));
  // Resolve each projected contact at the runner's height. A lower tower
  // can hide the base of a taller one without hiding its exposed upper edge.
  const aligned=this.surfaces.filter(s=>!s.ghost&&!s.glass&&!s.invisible);
  return this.surfaces.filter(surface=>{
   if(surface.ghost)return false;
   if(player?.frontDrop&&!this.containsDepth(surface,this.z))return false;
   if(this.inPlane(surface))return true;
   if(surface.glass)return false;
   if(this.collapsedContacts&&player&&this.containsDepth(surface,this.z))return true;
   const {block:b}=surface;
   if(b.topOnly)return true;
   // A side contact belongs to the first solid at the contact height.
   // Test the edge itself, including partially overlapping footprints.
   if(!surface.invisible&&aligned.some(other=>{
    if(other===surface||other.block.topOnly)return false;
    const a=other.block;
    if(a.y>=b.y+b.h||b.y>=a.y+a.h)return false;
    if(!player)return this.inPlane(other)&&a.x===b.x&&a.w===b.w;
    const edge=player.x>b.x+b.w/2?b.x+b.w:b.x;
    if(edge<a.x-.001||edge>a.x+a.w+.001)return false;
    // Keep the current lane for side contacts. Roofs are tested separately.
    if(this.inPlane(other)&&a.x===b.x&&a.w===b.w)return true;
    const low=Math.max(b.y,player.y),high=Math.min(b.y+b.h,player.y+height);
    if(low>=high||a.y>low+.015||a.y+a.h<high-.015)return false;
    if(other===ground||this.inPlane(other))return true;
    return other.z+other.depth/2>surface.z+surface.depth/2;
   }))return false;
   if(!player)return true;
   // An overhead platform projected from another lane must not catch
   // the runner's head while the current floor continues underneath it.
   if(passUnder&&ground&&b.y>player.y+.015&&b.y<player.y+height&&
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
   const local=Number(this.containsDepth(a,this.z))-Number(this.containsDepth(b,this.z));
   if(local)return local;
   return Number(this.inPlane(a))-Number(this.inPlane(b))||
    Math.abs(this.z-b.z)-Math.abs(this.z-a.z)||a.z-b.z;
  }).map(({block})=>block);
 }

 /** Minimum camera-side depth that clears the swept area. */
 private foregroundClearance(left:number,right:number,bottom:number,top:number,except?:Surface){
  let front=-Infinity;
  for(const s of this.surfaces){
   const b=s.block;
   if(s===except||s.ghost||s.glass||s.invisible||b.x>=right||b.x+b.w<=left||
    b.y+b.h<=bottom+.001||b.y>=top-.001)continue;
   front=Math.max(front,s.z+s.depth/2+HALF);
  }
  return front;
 }

 /** Sideways movement keeps its lane and clears projected walls on the camera side. */
 passInFront(player:State,wall:Block){
  const surface=this.surfaces.find(s=>s.block===wall&&!s.glass&&!s.invisible);
  return !!surface&&!player.dropFrom&&this.z>=surface.z+surface.depth/2+HALF-.001;
 }

 private overheadLedges(player:State){
  return this.surfaces.filter(s=>{
   const b=s.block;
   return this.solid(s)&&b.x<player.x+HALF-.015&&b.x+b.w>player.x-HALF+.015&&
    b.y>player.y+.015&&b.y<player.y+HEIGHT-.001;
  });
 }

 /** Standing clearance uses the collapsed gap between the floor and the ledge. */
 hasLowCeiling(player:State){
  return this.overheadLedges(player).some(s=>!s.block.topOnly&&(!s.glass||this.inStandingLane(s.block)));
 }

 /** Presentation depth for surfacing under a ledge. The gameplay lane stays put. */
 emergeDepth(player:State){
  const cover=this.overheadLedges(player).filter(s=>!s.block.topOnly&&!s.glass&&!s.invisible&&s.z+s.depth/2>this.z+.01);
  if(cover.length)return Math.max(...cover.map(s=>s.z+s.depth/2))+.26;
 }

 /** A jump can reach a projected underside even when walking clears it. */
 jumpCeilings(){
  return this.surfaces.filter(s=>this.solid(s)&&!s.block.topOnly&&!s.invisible&&
   (!s.glass||this.inStandingLane(s.block))).map(s=>s.block);
 }

 /** Follow a connected floor around the camera side of a wall. */
 walkAroundWall(player:State,fromX:number,toX:number,height:number,blocked?:(entry:number,lane:number)=>boolean,minimizeDepthShift=false){
  if(!player.ground||player.dropFrom||fromX===toX)return false;
  const dir=toX>fromX?1:-1;
  // Top-only sides can hide the runner, so they also suggest a foreground
  // route. Only solid sides can obstruct a change of depth.
  const cover=this.surfaces.filter(s=>this.solid(s)&&
   s.block.y<player.y+height-.015&&s.block.y+s.block.h>player.y+.015);
  // Check the corner while there is still room to step sideways. At body
  // contact the approach can already be narrower than the camera-side lane.
  const face=(s:Surface)=>s.z+s.depth/2+HALF;
  let front=this.z,entry=fromX;
  for(const s of cover){
   if(s.glass||s.invisible||face(s)<=front+.001)continue;
   const edge=dir===1?s.block.x:s.block.x+s.block.w;
   if(dir*(edge-fromX)<HALF-.015||dir*(edge-toX)>HALF+.5)continue;
   front=face(s);
   entry=edge+dir*.025;
  }
  if(front===this.z)return false;
  const floor=this.surfaces.filter(s=>this.solid(s)&&!s.glass&&Math.abs(s.block.y+s.block.h-player.y)<.025);
  const spansAt=(x:number)=>joinSpans(floor.filter(({block:b})=>x>=b.x-.001&&x<=b.x+b.w+.001)
   .map(s=>({lo:s.z-s.depth/2,hi:s.z+s.depth/2})));
  const approach=spansAt(fromX).find(({lo,hi})=>this.z>=lo&&this.z<=hi);
  if(!approach)return false;

  const walls=cover.filter(s=>!s.block.topOnly);
  const touches=(s:Surface,x:number)=>s.block.x<x+HALF-.015&&s.block.x+s.block.w>x-HALF+.015;
  const beside=walls.filter(s=>touches(s,fromX));
  const ahead=walls.filter(({block:b})=>b.x<Math.max(fromX,entry)+HALF-.015&&b.x+b.w>Math.min(fromX,entry)-HALF+.015);
  const back=(s:Surface)=>s.z-s.depth/2-HALF;
  // Only the connected part of the approach is reachable. A wall beside
  // the runner limits how far forward she can move before rounding the corner.
  let limit=approach.hi-HALF;
  for(const s of beside){
   if(face(s)>this.z+.001)limit=Math.min(limit,back(s));
  }
  let best:number|undefined;
  for(const span of spansAt(entry)){
   const low=Math.max(span.lo+HALF,approach.lo+HALF,front,this.z);
   const high=Math.min(span.hi-HALF,limit);
   if(high<low-.001)continue;
   // Both policies use the same clearance tests. The extreme reachable
   // lane can lie on a floor seam or beside another wall.
   const lanes=[high,low,...ahead.map(minimizeDepthShift?face:back),
    ...floor.map(s=>minimizeDepthShift?s.z-s.depth/2+HALF:s.z+s.depth/2-HALF)];
   for(const lane of lanes){
    if(lane<low-.001||lane>high+.001)continue;
    if(best!==undefined&&(minimizeDepthShift?lane>=best:lane<=best))continue;
    if(ahead.some(s=>back(s)<lane-.001&&face(s)>lane+.001)||blocked?.(entry,lane))continue;
    const track=joinSpans(floor.filter(s=>this.containsDepth(s,lane))
     .map(({block:b})=>({lo:b.x,hi:b.x+b.w})));
    if(!track.some(({lo,hi})=>lo<=Math.min(fromX,entry)&&hi>=Math.max(fromX,entry)))continue;
    best=lane;
   }
  }
  if(best===undefined)return false;
  this.z=best;
  return true;
 }

 /** Down + Jump picks a reachable landing on the runner’s side of the wall.
  * A solid column cannot be tunneled through to its own base. */
 tryDrop(player:State,swimming:boolean,props:readonly Block[]=[]){
  const from=player.ground;
  if(!from||player.dropFrom||player.charge||player.rollTime||player.surgeFlight)return false;
  const source=this.surfaces.find(s=>s.block===from);
  if(!source)return false;
  const overlaps=(b:Block)=>player.x+HALF>b.x+.015&&player.x-HALF<b.x+b.w-.015;
  const top=(b:Block)=>b.y+b.h;
  const height=swimming?MIN_SWIM_CLEARANCE:HEIGHT;
  // Within each route, try the highest roof first and use depth to break ties.
  const below=this.surfaces.filter(s=>this.solid(s)&&!s.glass&&overlaps(s.block)&&top(s.block)<player.y-.025)
   .sort((a,b)=>top(b.block)-top(a.block)||b.z+b.depth/2-a.z-a.depth/2);
  // A wall already hiding the runner prevents changing to a lane in front
  // of it. A lower surface on the same side is still reachable.
  const hiding=this.surfaces.filter(s=>s!==source&&!s.ghost&&!s.glass&&!s.invisible&&
   overlaps(s.block)&&s.z-s.depth/2>this.z+.001&&s.block.y<player.y+height-.001&&top(s.block)>player.y+.001);
  let landingDepth:number|undefined,backEdgeDepth:number|undefined;
  for(const target of below){
   const y=top(target.block);
   const half=Math.max(0,target.depth/2-HALF);
   const lo=target.z-half,hi=target.z+half;
   let z=clamp(this.z,lo,hi);
   // Standing still needs headroom under a solid ledge in the current lane.
   if(!from.topOnly&&from.y<y+height-.001&&this.containsDepth(source,z)&&this.containsDepth(target,this.z))continue;
   if(hiding.some(s=>z+HALF>s.z-s.depth/2+.001))continue;
   let exitsBackEdge=false;
   if(!hiding.length){
    const clearDepth=this.foregroundClearance(player.x-HALF+.015,player.x+HALF-.015,y,player.y+height,source);
    const front=Math.max(z,clearDepth,source.z+source.depth/2+HALF);
    const back=Math.min(z,source.z-source.depth/2-HALF);
    // The departure ledge has two edges. Either can lead to a floor on
    // the camera side of every wall along the fall.
    if(front<=hi+.001)z=front;
    else if(back>=Math.max(lo,clearDepth)-.001){
     z=back;
     exitsBackEdge=true;
    }
    else continue;
   }
   const blocked=(b:Block)=>!b.topOnly&&overlaps(b)&&b.y<y+height-.001&&top(b)>y+.001;
   if(props.some(blocked))continue;
   if(this.surfaces.some(s=>s!==target&&this.solid(s)&&Math.abs(s.z-z)<s.depth/2+HALF-.001&&blocked(s.block)))continue;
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
  this.z=landingDepth;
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
 wallSwimContacts(player:State,input:Input,bodiesAtDepth:(depth:number)=>Block[]=()=>[],collapsed=false){
  const grip=player.wall;
  if(!input.fluid||player.dropFrom||!grip||!friendlyWallContact(player)||
   !(input.up||input.climbUp||input.down||(input.surgeHeld??input.jump)||player.rollWall))return;
  const wall=this.surfaces.find(s=>s.block===grip.b);
  if(!wall)return;
  const depth=this.containsDepth(wall,this.z)?this.z:wall.z;
  // Reaching across lanes needs open body space all the way to the grip.
  // In the wall's own lane this interval reduces to the runner's depth.
  const back=Math.min(this.z,depth)-HALF,front=Math.max(this.z,depth)+HALF;
  // An off-lane grip also has to stay visible from the side.
  const projected=depth!==this.z;
  const contacts=this.surfaces.filter(s=>{
   if(!this.solid(s)||s===wall)return false;
   const near=s.z-s.depth/2,far=s.z+s.depth/2;
   return (far>back+.001&&near<front-.001)||
    (!s.glass&&!s.invisible&&(collapsed||projected&&near>=this.z-.001));
  }).map(s=>s.block);
  const props=new Set([...bodiesAtDepth(this.z),...(depth===this.z?[]:bodiesAtDepth(depth))]);
  // Where faces line up, prefer the wall the squid is already holding.
  return [...contacts,...props,wall.block];
 }

 // A tower hidden by a nearer wall still has a roof. Only test that roof
 // on descent, so it cannot stop the jump from below or grab the runner.
 landingRoofs(player:State,contacts:Block[]){
  if(player.vy>=0)return [];
  return this.surfaces.filter(s=>this.solid(s)&&!s.glass&&!contacts.includes(s.block)&&
   s.block!==player.dropFrom&&(!player.frontDrop||this.containsDepth(s,this.z))&&
   s.block.y+s.block.h<=player.y+.025)
   .sort((a,b)=>a.z+a.depth/2-b.z-b.depth/2)
   .map(s=>s.block);
 }

 private blockers(player:State,track:Surface,z:number,surfaces=this.surfaces){
  const height=player.fluid?player.swimHeight??SWIM_HEIGHT:HEIGHT;
  return surfaces.filter(s=>s!==track&&!s.block.topOnly&&this.solid(s)&&
   Math.abs(s.z-z)<s.depth/2+HALF&&
   s.block.y<player.y+height-.015&&s.block.y+s.block.h>player.y+.015);
 }

 /** Put the runner on a lane outright, as on respawn. */
 moveTo(z:number){this.z=z;this.level=undefined;}

 followSupport(player:State){
  const support=player.ground;
  const surface=this.surfaces.find(s=>s.block===support);
  if(!surface)return;
  const top=surface.block.y+surface.block.h,previous=this.level;
  this.level=top;
  // Keep the validated landing lane instead of reselecting a projected roof.
  if(player.frontDrop&&!player.dropFrom){
   player.frontDrop=false;
   return;
  }
  // A real landing keeps the current lane, including when stepping down.
  if(this.containsDepth(surface,this.z))return;
  // A projected landing can still select reachable support at another depth.
  const landed=previous!==undefined&&Math.abs(previous-top)>.01;
  const under=this.surfaces.filter(s=>s===surface||this.solid(s)&&this.canLand(s.block,player)&&
   Math.abs(s.block.y+s.block.h-top)<.01&&player.x>=s.block.x-HALF&&player.x<=s.block.x+s.block.w+HALF);
  const spans=joinSpans(under.map(s=>({lo:s.z-s.depth/2,hi:s.z+s.depth/2})));
  const off=({lo,hi}:Span)=>Math.max(lo-this.z,this.z-hi,0);
  // Walking follows the ground the physics is standing on; landing may pick
  // any ground at this height, front first.
  const choices=landed?spans.sort((a,b)=>b.hi-a.hi):spans.filter(s=>surface.z>=s.lo&&surface.z<=s.hi);
  for(const span of choices){
   const inset=Math.min(standingInset,(span.hi-span.lo)/2);
   // Otherwise the depth only changes if the ground does not reach it.
   const wanted=landed?span.hi-inset:off(span)===0?this.z:clamp(this.z,span.lo+inset,span.hi-inset);
   const inside=under.filter(s=>s.z-s.depth/2<=span.hi&&s.z+s.depth/2>=span.lo);
   const edges=this.surfaces.flatMap(s=>[s.z-s.depth/2-HALF,s.z+s.depth/2+HALF]).concat(span.lo+HALF,span.hi-HALF)
    .filter(z=>z>=span.lo&&z<=span.hi).sort((a,b)=>Math.abs(a-wanted)-Math.abs(b-wanted));
   for(const z of [wanted,...edges]){
    const ground=inside.find(s=>Math.abs(z-s.z)<=s.depth/2+.001);
    if(!ground||!this.clearTrack(player,ground,player.x,z))continue;
    this.z=z;
    if(landed)player.ground=ground.block;
    return;
   }
  }
 }

 private clearTrack(player:State,track:Surface,x:number,z:number,surfaces=this.surfaces){
  return this.blockers(player,track,z,surfaces).every(({block:b})=>x<=b.x-HALF||x>=b.x+b.w+HALF);
 }

 private turnLanding(player:State,dir:-1|1,ground:number,center:boolean){
  // Keep the exact world position when the same floor still supports it.
  const point=quarterTurn(player.x,this.z,dir);
  const surfaces=this.views[(this.index+dir+4)%4].surfaces;
  const track=surfaces[ground];
  if(!track)return point;
  const {block:b,z,depth}=track;
  const clear=(x:number,z:number)=>this.clearTrack(player,track,x,z,surfaces);
  const onTrack=(x:number,lane:number)=>x>=b.x&&x<=b.x+b.w&&Math.abs(lane-z)<=depth/2;
  if(center&&onTrack(point.x,point.z)&&clear(point.x,point.z))return point;
  if(center){
   // The room origin is the first deck's center, which can be between grid cells.
   const origin=quarterTurn(this.gridOrigin.x,this.gridOrigin.z,this.index+dir);
   const snap=(n:number,offset:number)=>offset+Math.round((n-offset)/this.turnCellWidth)*this.turnCellWidth;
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
    if(s===track||!this.solid(s)||s.glass||s.invisible||wall.topOnly||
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
  const blockers=this.blockers(player,track,point.z,surfaces);
  const xs=near(point.x,b.x,b.x+b.w,blockers.flatMap(s=>[s.block.x-HALF,s.block.x+s.block.w+HALF]));
  const zs=near(point.z,z-depth/2,z+depth/2,blockers.flatMap(s=>[s.z-s.depth/2-HALF,s.z+s.depth/2+HALF]));
  return xs.flatMap(x=>zs.map(z=>({x,z})))
   .sort((a,b)=>Math.hypot(a.x-point.x,a.z-point.z)-Math.hypot(b.x-point.x,b.z-point.z))
   .find(({x,z})=>clear(x,z))??point;
 }

 faceDepth(block:Block,depth:number){
  const surface=this.surfaces.find(item=>item.block===block);
  if(!surface)return depth;
  return Math.max(surface.z-surface.depth/2,Math.min(surface.z+surface.depth/2,depth));
 }

 physicalNeighbors(block:Block){
  const surface=this.surfaces.find(item=>item.block===block);
  if(!surface)return [];
  return this.surfaces.filter(item=>!item.ghost&&Math.abs(item.z-surface.z)<(item.depth+surface.depth)/2)
   .map(item=>item.block);
 }

 goalOnSupport(support:Block,goal:Point){
  const surface=this.surfaces.find(item=>item.block===support);
  return !!surface&&Math.abs(surface.z-goal.z)<=surface.depth/2+.001&&
   goal.x>=support.x&&goal.x<=support.x+support.w&&Math.abs(goal.y-support.y-support.h)<.15;
 }

 isProjectedLedge(block:Block){
  const surface=this.surfaces.find(s=>s.block===block);
  return !!surface&&!surface.ghost&&!surface.glass&&!surface.invisible&&
   block.h<=1.4&&!this.inPlane(surface);
 }

 nearbyProjectedLedge(player:State){
  return this.surfaces.find(({block:b})=>b.x<player.x+1.8&&b.x+b.w>player.x-1.8&&
   b.y+b.h>player.y+.015&&b.y<player.y+2.2&&this.isProjectedLedge(b)&&
   this.visibleRim(b,b.x+b.w/2,b.y+b.h/2)===undefined)?.block;
 }

 inkTargets(currentBlocks:Block[],depth=this.z){
  // Resolve equal-distance impacts in the firing lane, even if the
  // runner has moved since launching the projectile.
  const local=new Set(this.surfaces.filter(s=>this.containsDepth(s,depth)).map(s=>s.block));
  const glass=this.surfaces.filter(s=>!s.ghost&&s.glass);
  const panes=new Set(glass.map(s=>s.block));
  const physical=glass.filter(s=>local.has(s.block))
   .sort((a,b)=>Math.abs(a.z-depth)-Math.abs(b.z-depth)||b.z-a.z);
  return [...physical.map(s=>s.block),...currentBlocks.filter(block=>!panes.has(block)).reverse()]
   .sort((a,b)=>Number(local.has(b))-Number(local.has(a)));
 }

 /** Shot geometry depends on the shot's lane, independently of runner contacts. */
 inkRayTargets(depth:number){
  return this.surfaces.filter(s=>!s.ghost&&(!s.glass||this.containsDepth(s,depth)))
   .sort((a,b)=>Number(this.containsDepth(b,depth))-Number(this.containsDepth(a,depth))||
    (b.z+b.depth/2)-(a.z+a.depth/2)).map(s=>s.block);
 }

 private containsDepth(surface:Surface,depth:number){
  return Math.abs(depth-surface.z)<=surface.depth/2+.0001;
 }

 /** Shots can pass under a projected ledge while still striking its side. */
 offDepth(block:Block,depth:number){
  const surface=this.surfaces.find(s=>s.block===block);
  return !!surface&&!this.containsDepth(surface,depth);
 }

 shotBlocks(depth:number){
  return this.surfaces.filter(s=>!s.ghost&&this.containsDepth(s,depth))
   .sort((a,b)=>b.z-a.z).map(s=>s.block);
 }

 visibleRim(block:Block,x:number,y:number){
  const surface=this.surfaces.find(item=>item.block===block);
  if(!surface||surface.glass||surface.ghost||surface.invisible)return undefined;
  const front=surface.z+surface.depth/2;
  return this.surfaces.some(other=>!other.ghost&&!other.glass&&!other.invisible&&other!==surface&&other.z+other.depth/2>front+.001&&
   x>other.block.x&&x<other.block.x+other.block.w&&y>other.block.y&&y<other.block.y+other.block.h)
   ?undefined:front;
 }

 authoredInk(block:Block){
  return this.surfaces.find(s=>s.block===block)?.initial??
   this.perpendicularSurfaces.find(s=>s.block===block)?.initial??block.ink;
 }

 /** Trace from the runner before accepting the model's muzzle as the origin. */
 inkLaunch(blocks:Block[],body:{x:number;y:number},muzzle:{x:number;y:number},z:number,pastLedges:boolean,blockCovered:boolean){
  const stayInLane=this.hiddenAt(body.x,body.y,z);
  const hit=this.inkHit(blocks,body.x,body.y,muzzle.x,muzzle.y,z,pastLedges,blockCovered,stayInLane);
  const origin=hit||(!stayInLane&&this.hiddenAt(muzzle.x,muzzle.y,z)?body:muzzle);
  return {origin,hit,stayInLane};
 }

 /** Ignore internal faces while tracing the shot, so it can reach the next open edge. */
 inkHit(blocks:Block[],x:number,y:number,nx:number,ny:number,z:number,pastLedges:boolean,blockCovered:boolean,stayInLane=this.hiddenAt(x,y,z)){
  const skipBottom=pastLedges?(b:Block)=>this.offDepth(b,z):undefined;
  return hitBlock(blocks,x,y,nx,ny,skipBottom,(b,face,at)=>{
   const surface=this.surfaces.find(s=>s.block===b);
   if(!surface)return false;
   const projected=!this.containsDepth(surface,z);
   if(projected){
    const point=facePoint(b,face,at);
    const px=point.x-point.nx*.015,py=point.y-point.ny*.015;
    // Front-plane ink can reach an exposed edge on either side of the firing lane.
    if(stayInLane)return true;
    if(face==='left'||face==='right'){
     if(!surface.glass&&!surface.invisible&&this.visibleRim(b,px,py)===undefined)return true;
    }else if(this.hiddenAt(px,py,surface.z,b)||this.hiddenAt(px,py,z,b))return true;
   }
   if(!blockCovered)return false;
   const depth=this.impactDepth(surface,z,face);
   if(!faceExposed(b,face,at,this.wallNeighbors(b,depth)))return true;
   if(!projected||face==='top'||face==='bottom')return false;
   // Touching structures can form one continuous edge in the side view
   // even when the shot and both faces lie in different lanes.
   const front=surface.z+surface.depth/2;
   const touching=this.surfaces.filter(s=>s!==surface&&!s.ghost&&!s.glass&&!s.invisible&&
    s.z+s.depth/2>=front-.001&&s.z-s.depth/2<=front+.001).map(s=>s.block);
   return !faceExposed(b,face,at,touching);
  });
 }

 private impactDepth(surface:Surface,z:number,face:Face,width=.6){
  if(this.containsDepth(surface,z))return this.faceDepth(surface.block,z);
  if(face==='left'||face==='right')return surface.z+surface.depth/2-Math.min(.001,surface.depth/2);
  return surface.z+surface.depth/2-Math.min(.15,width*.25);
 }

 // A projected edge can be open at the impact depth even when another
 // block fills the same space on screen.
 private wallNeighbors(block:Block,depth:number,view=this.view){
  const surfaces=this.views[view].surfaces;
  const surface=surfaces.find(s=>s.block===block)!;
  return surfaces.filter(s=>!s.ghost&&!s.glass&&s.block!==block&&
   Math.abs(s.z-surface.z)<(s.depth+surface.depth)/2-.0001&&
   Math.abs(s.z-depth)<=s.depth/2+.0001).map(s=>s.block);
 }

 /** A neighboring block can cover only part of the height and depth of a face. */
 private wallCover(mark:Splat){
  if(mark.allowCovered||mark.face==='top'||mark.face==='bottom')return [];
  const surfaces=this.views[mark.view].surfaces;
  const {block,z,depth}=surfaces[mark.platform];
  const edge=facePoint(block,mark.face,0);
  const x=edge.x+edge.nx*.001;
  return surfaces.filter(s=>!s.ghost&&!s.glass&&s.block!==block&&Math.abs(s.z-z)<(s.depth+depth)/2-.0001&&
   x>s.block.x&&x<s.block.x+s.block.w&&s.block.y<block.y+block.h&&s.block.y+s.block.h>block.y);
 }

 /** Open heights at the impact point, or at another depth across the same stroke. */
 openWallSpans(mark:Splat,depth=mark.z):[number,number][]|undefined{
  const {block}=this.views[mark.view].surfaces[mark.platform];
  const covered=joinSpans(this.wallCover(mark).filter(s=>Math.abs(s.z-depth)<=s.depth/2+.0001)
   .map(({block:b})=>({lo:b.y,hi:b.y+b.h})));
  if(!covered.length)return;
  const spans:[number,number][]=[];
  let start=block.y;
  for(const span of covered){
   if(span.lo>start)spans.push([start,span.lo]);
   start=Math.max(start,span.hi);
  }
  if(start<block.y+block.h)spans.push([start,block.y+block.h]);
  return spans;
 }

 /** Split a wall stroke where the covering geometry changes across its width. */
 wallBands(mark:Splat){
  const cover=this.wallCover(mark);
  if(!cover.length)return;
  const {z,depth}=this.views[mark.view].surfaces[mark.platform];
  const back=z-depth/2,front=z+depth/2;
  const cuts=new Set([back,front]);
  for(const s of cover){
   cuts.add(Math.max(back,s.z-s.depth/2));
   cuts.add(Math.min(front,s.z+s.depth/2));
  }
  const edges=[...cuts].sort((a,b)=>a-b);
  return edges.slice(1).map((end,i)=>({start:edges[i],end,spans:this.openWallSpans(mark,(edges[i]+end)/2)}));
 }

 splat(block:Block,face:Face,at:number,z:number,radius:number,width:number,owner:number,trail=false,blockCovered=true){
  const platform=this.surfaces.findIndex(s=>s.block===block);
  if(platform<0||!takesInk(block,face)||this.surfaces[platform].ghost||this.surfaces[platform].glass)return;
  const {x,y}=facePoint(block,face,at);
  const surface=this.surfaces[platform];
  // Use the actual impact lane when it reaches this surface. A projected
  // hit across a depth gap lands on the camera-facing edge of that solid.
  const impact=this.impactDepth(surface,z,face,width);
  if(blockCovered&&(face==='left'||face==='right')&&
   !faceExposed(block,face,at,this.wallNeighbors(block,impact)))return;
  const mark={id:this.nextSplat++,view:this.view,platform,face,x,y,z:impact,radius,width,owner,trail,...(!blockCovered&&{allowCovered:true as const})};
  this.splats.push(mark);
  const {block:box,z:middle,depth:deep}=this.views[0].surfaces[platform];
  for(const id of this.burial.add(mark,{x:box.x,w:box.w,y:box.y,h:box.h,z:middle,depth:deep}))this.drop(id);
  if(this.splats.length>MOST_SPLATS){
   const faintest=this.burial.faintest(),gone=this.splats.find(s=>s.id===faintest)??this.splats[0];
   this.burial.remove(gone);this.drop(gone.id);
   // Its cells were not all claimed by newer ink, so the room has to be sampled without it.
   if(gone.id!==faintest)this.forgetInk();
  }
  if(this.rims)this.sampleSplat(mark,this.rims);
  if(this.facing)this.addFacing(this.facing,mark);
  if(this.sampledDepth!==this.z)this.syncInk();
  else{this.sampleSplat(mark);this.inkRevision++;}
  return mark;
 }

 private drop(id:number){this.splats.splice(this.splats.findIndex(s=>s.id===id),1);}
 private forgetInk(){this.sampledDepth=NaN;this.rims=this.facing=undefined;}

 syncInk(){
  if(this.sampledDepth===this.z)return;
  this.sampledDepth=this.z;
  this.inkRevision++;
  for(const {block,initial} of this.surfaces){
   for(const face of ['top','bottom','left','right'] as const)block.ink[face]=initial[face].slice();
   block.trail=undefined;
  }
  for(const mark of this.splats)this.sampleSplat(mark);
 }

 // Side-view paint is a property of the surface, independent of the
 // depth slice used for swimming and wall contact.
 rimInk(){
  if(!this.rims){
   this.rims=this.surfaces.map(({block,initial})=>({...block,ink:structuredClone(initial),trail:undefined,newest:{}}));
   for(const mark of this.splats)this.sampleSplat(mark,this.rims);
  }
  return this.rims;
 }

 /** The newest stroke of each owner along a wall that faces the camera, by height. */
 facingInk(){
  if(!this.facing){
   this.facing=new Map();
   for(const mark of this.splats)this.addFacing(this.facing,mark);
  }
  return this.facing;
 }
 private addFacing(walls:Map<string,number[]>,mark:Splat){
  const key=this.facingWall(mark);
  if(!key)return;
  const {block}=this.surfaces[mark.platform],count=block.ink.left.length;
  let newest=walls.get(key);
  if(!newest)walls.set(key,newest=Array(count*INK_OWNERS).fill(-1));
  const exposed=this.openWallSpans(mark);
  for(let i=0;i<count;i++){
   const y=block.y+faceCellCenter(block,'left',i);
   if(Math.abs(y-mark.y)<=mark.radius&&(!exposed||exposed.some(([lo,hi])=>y>=lo&&y<=hi)))newest[i*INK_OWNERS+mark.owner]=mark.id;
  }
 }
 /** Names the wall a stroke is on, if this view sees that wall face on. */
 facingWall(mark:Splat){
  const turn=this.view-mark.view;
  if(mark.face==='top'||mark.face==='bottom'||turn%2===0)return undefined;
  return mark.platform+':'+quarterTurn(mark.face==='left'?-1:1,0,turn).z;
 }

 private sampleSplat(mark:Splat,rims?:RimBlock[]){
  const delta=this.view-mark.view;
  const horizontal=mark.face==='top'||mark.face==='bottom';
  if(!horizontal&&delta%2)return;
  const face=!horizontal&&Math.abs(delta)===2?(mark.face==='left'?'right':'left'):mark.face;
  const center=quarterTurn(mark.x,mark.z,delta);
  const projectedRadius=horizontal&&delta%2?mark.width:mark.radius;
  // Coincident edges can change which block supplies the contact as the
  // player climbs. Share coverage on the projected edge, not the 3D stamp.
  const targets=this.surfaces.flatMap((s,i)=>{
   if(s.ghost||!takesInk(s.block,face))return [];
   const edge=facePoint(s.block,face,0);
   const overlaps=horizontal
    ?Math.abs(edge.y-mark.y)<.001&&center.x+projectedRadius>=s.block.x&&center.x-projectedRadius<=s.block.x+s.block.w
    :Math.abs(edge.x-center.x)<.001&&mark.y+projectedRadius>=s.block.y&&mark.y-projectedRadius<=s.block.y+s.block.h;
   return overlaps?[{surface:s,target:rims?.[i]??s.block}]:[];
  });
  for(const {surface,target} of targets){
   const cells=target.ink[face];
   const depth=rims?surface.z+surface.depth/2:this.faceDepth(surface.block,center.z);
   const neighbors=horizontal||mark.allowCovered?[]:this.wallNeighbors(surface.block,depth);
   for(let i=0;i<cells.length;i++){
    const {x,y}=facePoint(target,face,faceCellCenter(target,face,i));
    if(Math.abs(horizontal?x-center.x:y-mark.y)>projectedRadius)continue;
    if(!horizontal&&!faceExposed(surface.block,face,y-target.y,neighbors))continue;
    cells[i]=mark.owner;
    if(rims){
     const newest=(target as RimBlock).newest;
     (newest[face]??=Array(cells.length*INK_OWNERS).fill(-1))[i*INK_OWNERS+mark.owner]=mark.id;
    }
    if(mark.trail)((target.trail??={})[face]??=new Set()).add(i);
    else target.trail?.[face]?.delete(i);
   }
  }
 }

 rotate(player:State,dir:-1|1,center=false){
  const previous=this.surfaces;
  // Antipodal views share the same physical wall faces. Horizontal ink
  // runs read in reverse along the deck when viewed from the other side.
  for(const [i,{block}] of previous.entries()){
   const other=this.views[(this.index+2)%4].surfaces[i].block;
   other.ink.left=block.ink.right.slice();
   other.ink.right=block.ink.left.slice();
   for(const face of ['top','bottom'] as const)other.ink[face]=block.ink[face].slice().reverse();
   other.trail={};
   for(const face of ['left','right','top','bottom'] as const){
    const cells=block.trail?.[face];
    if(!cells)continue;
    if(face==='left'||face==='right')other.trail[face==='left'?'right':'left']=new Set(cells);
    else other.trail[face]=new Set([...cells].map(cell=>block.ink[face].length-1-cell));
   }
  }
  const ground=previous.findIndex(({block})=>block===player.ground);
  const point=this.turnLanding(player,dir,ground,center);
  this.index=(this.index+dir+4)%4;
  this.forgetInk();
  this.z=point.z;
  player.x=point.x;
  player.vx=0;
  player.ground=this.surfaces[ground]?.block??null;
  player.dropFrom=undefined;
  player.frontDrop=false;
  player.wall=null;
  player.emergeForeground=false;
  player.coatWall=undefined;
  player.ledgeHang=player.rollWall=null;
  player.charge=player.wallCoatDelay=0;
  if(this.splats.length)this.syncInk();
  return 'centered' in point;
 }
}
