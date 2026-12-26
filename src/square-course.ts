import {courseBlocks,type Course} from './maps.ts';
import {HALF,HEIGHT,SWIM_HEIGHT,type Block,type State} from './physics.ts';

const cornerWidth=4.8;
type Point={x:number;y:number;z:number};
type Surface={block:Block;z:number;depth:number};

export function quarterTurn(x:number,z:number,turn:number){
 switch((turn%4+4)%4){
  case 1:return {x:-z,z:x};
  case 2:return {x:-x,z:-z};
  case 3:return {x:z,z:-x};
  default:return {x,z};
 }
}

// Shared by the four game views and the orbiting level editor.
export function squarePlatform(course:Course,index:number){
 const [left,top,width,height,coat,lane,z,depth]=course.platforms[index];
 const deckWidth=course.platforms[0][7]??course.platforms[0][2];
 const span=depth??(index===0?deckWidth:cornerWidth);
 return {x:left+width/2,y:top-height/2,z:z??((course.platforms[0][6]??0)+(lane??0)*(deckWidth-span)/2),
  width,height,depth:span,coat};
}

export function squareSpawnDepth(course:Course){
 const deck=squarePlatform(course,0);
 return deck.z+(deck.depth-cornerWidth)/2;
}

export function squareDeckAt(course:Course,x:number,y:number){
 return course.platforms.findIndex(([left,top,width])=>Math.abs(top-y)<.001&&x>=left&&x<=left+width);
}

export class SquareCourse{
 private index=0;
 private readonly views:{surfaces:Surface[];start:Point;puzzles:(Course['puzzles'][number]&Point)[]}[];
 z=0;

 constructor(course:Course){
  const deck=squarePlatform(course,0);
  const solids=course.platforms.map((_,index)=>squarePlatform(course,index));
  this.views=Array.from({length:4},(_,turn)=>{
   const project=(x:number,z:number)=>quarterTurn(x-deck.x,z-deck.z,turn);
   const platforms:Course['platforms']=solids.map((solid,i)=>{
    const center=project(solid.x,solid.z);
    const span=turn%2?solid.depth:solid.width;
    return [center.x-span/2,course.platforms[i][1],span,solid.height,solid.coat,course.platforms[i][5]];
   });
   const surfaces=courseBlocks({...course,platforms}).map((block,i)=>{
    const {x,z,width,depth}=solids[i];
    return {block,z:project(x,z).z,depth:turn%2?width:depth};
   });
   const legacyStart=squareSpawnDepth(course);
   const point=({x,y}:{x:number;y:number},fallback=deck.z):Point=>{
    const index=squareDeckAt(course,x,y);
    const z=index>0?solids[index].z:fallback;
    return {...project(x,z),y};
   };
   return {surfaces,start:point(course.start,legacyStart),puzzles:course.puzzles.map(goal=>({...goal,...point(goal)}))};
  });
 }

 get view(){return this.index;}
 get surfaces(){return this.views[this.index].surfaces;}
 get perpendicularSurfaces(){return this.views[(this.index+1)%4].surfaces;}
 get start(){return this.views[this.index].start;}
 get puzzles(){return this.views[this.index].puzzles;}

 private inPlane(surface:Surface){
  return Math.abs(this.z-surface.z)<=surface.depth/2+HALF;
 }

 blocks(projected=false,player?:State){
  if(!projected)return this.surfaces.filter(surface=>this.inPlane(surface)).map(({block})=>block);
  const height=player?.fluid?SWIM_HEIGHT:HEIGHT;
  const local=this.surfaces.filter(surface=>this.inPlane(surface));
  return this.surfaces.filter(surface=>{
   if(this.inPlane(surface))return true;
   const {block:b}=surface;
   // An exactly overlapping tower face belongs to the tower in your lane.
   // A hidden taller twin must not block you from stepping onto its roof.
   if(local.some(({block:a})=>Math.abs(a.x-b.x)<.01&&Math.abs(a.w-b.w)<.01&&a.y<b.y+b.h&&b.y<a.y+a.h))return false;
   if(!player)return true;
   // Turning behind a silhouette or standing on a lower overlapping
   // ledge must not trap the player inside a different solid.
   return !(player.x>b.x+.05&&player.x<b.x+b.w-.05&&
    player.y<b.y+b.h-.015&&player.y+height>b.y+.015);
  }).sort((a,b)=>Math.abs(this.z-b.z)-Math.abs(this.z-a.z)||a.z-b.z).map(({block})=>block);
 }

 followSupport(player:State){
  const support=player.ground??player.wall?.b;
  const surface=this.surfaces.find(({block})=>block===support);
  if(surface&&!this.inPlane(surface))this.z=surface.z;
 }

 faceDepth(block:Block,depth:number){
  const surface=this.surfaces.find(item=>item.block===block);
  if(!surface)return depth;
  return Math.max(surface.z-surface.depth/2+.06,Math.min(surface.z+surface.depth/2-.06,depth));
 }

 physicalNeighbors(block:Block){
  const surface=this.surfaces.find(item=>item.block===block);
  if(!surface)return [];
  return this.surfaces.filter(item=>Math.abs(item.z-surface.z)<(item.depth+surface.depth)/2)
   .map(item=>item.block);
 }

 rotate(player:State,dir:-1|1){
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
  const point=quarterTurn(player.x,this.z,dir);
  this.index=(this.index+dir+4)%4;
  this.z=point.z;
  player.x=point.x;
  player.vx=0;
  const ground=previous.findIndex(({block})=>block===player.ground);
  player.ground=this.surfaces[ground]?.block??null;
  player.wall=null;
  player.coatWall=undefined;
  player.ledgeHang=player.rollWall=null;
  player.charge=player.wallCoatDelay=0;
 }
}
