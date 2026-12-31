/** The solid shape of a room in each of its four views: where every block is and how deep it goes. */
import {courseBlocks,type Course,type Platform} from './maps.ts';
import type {Solid} from './ink-stamp.ts';
import {CELL_WIDE,quarterTurn} from './quarter-turn.ts';
import {faceCellCenter,faceExposed,type Block} from './physics.ts';

const cornerWidth=4.8;
const spawnDeckTolerance=.5;
export type Span={lo:number;hi:number};
/** Touching or overlapping depth ranges, joined, so ground built from several boxes counts as one. */
export function joinSpans(spans:Span[]){
 const joined:Span[]=[];
 for(const {lo,hi} of spans.slice().sort((a,b)=>a.lo-b.lo)){
  const last=joined[joined.length-1];
  if(last&&lo<=last.hi+.001)last.hi=Math.max(last.hi,hi);
  else joined.push({lo,hi});
 }
 return joined;
}
export type Point={x:number;y:number;z:number};
/** A block as one view sees it. `front` and `back` are how near the camera it starts and ends.
    `opaque` blocks hide what is behind them. */
export type Surface={block:Block;z:number;depth:number;front:number;back:number;
 invisible:boolean;ghost?:boolean;glass:boolean;opaque:boolean;initial:Block['ink']};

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

export class RoomShape{
 protected index=0;
 readonly turnCellWidth:number;
 readonly gridOrigin:{x:number;z:number};
 /** The blocks as they really are, which no turn changes. The four views are worked out from the level, and only read. */
 readonly solids:readonly Solid[];
 readonly views:{surfaces:Surface[];start:Point;puzzles:(Course['puzzles'][number]&Point&{mark?:{at:number;z:number}})[]}[];
 constructor(course:Course){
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
    const {x,z,width,depth:deep,coat}=solids[i],middle=project(x,z).z,depth=turn%2?width:deep;
    const invisible=coat==='invisible',glass=coat==='glass',ghost=(i===0&&course.ghostFloor)||i===spawn.pad;
    return {block,invisible,glass,ghost,opaque:!invisible&&!glass&&!ghost,z:middle,depth,front:middle+depth/2,back:middle-depth/2,
     initial:structuredClone(block.ink)};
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
  this.solids=this.views[0].surfaces.map(({block:{x,y,w,h},z,depth},id)=>
   ({id,center:{x:x+w/2,y:y+h/2,z},size:{x:w,y:h,z:depth}}));
 }

 get view(){return this.index;}

 get foregroundDepth(){return Math.max(...this.surfaces.map(surface=>surface.front))+.13;}

 get surfaces(){return this.views[this.index].surfaces;}

 get perpendicularSurfaces(){return this.views[(this.index+1)%4].surfaces;}

 get start(){return this.views[this.index].start;}

 get puzzles(){return this.views[this.index].puzzles;}

 /** A projected contact is only available through an open gap in the view. */
 hiddenAt(x:number,y:number,depth:number,except?:Block){
  return this.surfaces.some(s=>s.opaque&&s.block!==except&&
   s.back>=depth-.001&&s.front>depth+.001&&
   x>s.block.x+.001&&x<s.block.x+s.block.w-.001&&y>s.block.y+.001&&y<s.block.y+s.block.h-.001);
 }

 faceDepth(block:Block,depth:number){
  const surface=this.surfaceOf(block);
  if(!surface)return depth;
  return Math.max(surface.back,Math.min(surface.front,depth));
 }

 /** Whether standing on this floor counts for a goal. With FEZ depth on, it is enough that the goal shows. */
 goalOnSupport(support:Block,goal:Point,byView=false){
  if(byView)return !this.hiddenAt(goal.x,goal.y+.5,goal.z);
  const surface=this.surfaceOf(support);
  return !!surface&&Math.abs(surface.z-goal.z)<=surface.depth/2+.001&&
   goal.x>=support.x&&goal.x<=support.x+support.w&&Math.abs(goal.y-support.y-support.h)<.15;
 }

 isProjectedLedge(block:Block){
  const surface=this.surfaceOf(block);
  return !!surface&&surface.opaque&&
   block.h<=1.4;
 }

 /** Shot geometry depends on the shot's lane, independently of runner contacts. */
 inkRayTargets(depth:number){
  return this.surfaces.filter(s=>!s.ghost&&(!s.glass||this.containsDepth(s,depth)))
   .sort((a,b)=>Number(this.containsDepth(b,depth))-Number(this.containsDepth(a,depth))||
    (b.front)-(a.front)).map(s=>s.block);
 }

 containsDepth(surface:Surface,depth:number){
  return Math.abs(depth-surface.z)<=surface.depth/2+.0001;
 }

 /** Shots can pass under a projected ledge while still striking its side. */
 offDepth(block:Block,depth:number){
  const surface=this.surfaceOf(block);
  return !!surface&&!this.containsDepth(surface,depth);
 }

 /** The solids that really stand at this depth. */
 solidsAt(depth:number){
  return this.surfaces.filter(s=>!s.ghost&&this.containsDepth(s,depth))
   .sort((a,b)=>b.z-a.z).map(s=>s.block);
 }

 visibleRim(block:Block,x:number,y:number){
  const surface=this.surfaceOf(block);
  if(!surface||!surface.opaque)return undefined;
  const front=surface.front;
  return this.surfaces.some(other=>other.opaque&&other!==surface&&other.front>front+.001&&
   x>other.block.x&&x<other.block.x+other.block.w&&y>other.block.y&&y<other.block.y+other.block.h)
   ?undefined:front;
 }

 authoredInk(block:Block){
  return this.surfaceOf(block)?.initial??
   this.perpendicularSurfaces.find(s=>s.block===block)?.initial??block.ink;
 }

 /** The block's place in this view, if it is one of the room's own. */
 surfaceOf(block:Block|null|undefined){
  return this.surfaces.find(s=>s.block===block);
 }
}
