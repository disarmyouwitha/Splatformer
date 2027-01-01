import {isFlat,sideOf,viewOf,type InkStamp,type Side,type Solid} from './ink-stamp.ts';
import {faceCellCenter,takesInk,type Block,type Face} from './physics.ts';
import type {Course} from './maps.ts';
import type {Surface} from './room-shape.ts';

type Rect={left:number;right:number;bottom:number;top:number};
type Patch=Rect&{owner:number;painted:boolean};
const area=(r:Rect)=>(r.right-r.left)*(r.top-r.bottom);
function intersect(a:Rect,b:Rect){
 const left=Math.max(a.left,b.left),right=Math.min(a.right,b.right);
 const bottom=Math.max(a.bottom,b.bottom),top=Math.min(a.top,b.top);
 return left<right&&bottom<top?{left,right,bottom,top}:undefined;
}

/** Keep the parts outside a new patch as disjoint strips. */
function subtract<T extends Rect>(old:T,cut:Rect,out:T[]){
 const hit=intersect(old,cut);
 if(!hit){out.push(old);return;}
 const {left,right,bottom,top}=hit;
 if(old.left<left)out.push({...old,right:left});
 if(old.right>right)out.push({...old,left:right});
 if(old.bottom<bottom)out.push({...old,left,right,top:bottom});
 if(old.top>top)out.push({...old,left,right,bottom:top});
}

type Axis='x'|'y'|'z';
function axes(side:Side):[Axis,Axis,Axis,number]{
 if(isFlat(side))return ['x','z','y',side==='top'?1:-1];
 if(side==='east'||side==='west')return ['y','z','x',side==='east'?1:-1];
 return ['y','x','z',side==='south'?1:-1];
}

/** Physical face coordinates, independent of the view. Only touching geometry
 * can bury a piece of the face. A projected overlap has no effect here. */
function exposed(solid:Solid,side:Side,solids:readonly Solid[],surfaces:Surface[]){
 const [u,v,n,sign]=axes(side);
 const a=solid.size[u]/2,b=solid.size[v]/2;
 let open=[{left:-a,right:a,bottom:-b,top:b}];
 const plane=solid.center[n]+sign*solid.size[n]/2;
 for(const other of solids){
  const s=surfaces[other.id];
  if(other===solid||s.ghost||s.glass||s.invisible)continue;
  const distance=sign*(other.center[n]-plane);
  if(distance+other.size[n]/2<=.0001||distance-other.size[n]/2>.0001)continue;
  const x=other.center[u]-solid.center[u],y=other.center[v]-solid.center[v];
  const cut={left:x-other.size[u]/2,right:x+other.size[u]/2,
   bottom:y-other.size[v]/2,top:y+other.size[v]/2};
  const next:Rect[]=[];
  for(const part of open)subtract(part,cut,next);
  open=next;
 }
 return open;
}

function startingInk(side:Side,coat:Course['platforms'][number][4],solid:Solid,open:Rect[]):Patch[]{
 if(side==='bottom'||!coat||coat==='hostile'&&side!=='top')return [];
 if(coat!=='friendly'&&coat!=='hostile'&&coat!=='wall')return [];
 const owner=coat==='hostile'?2:1;
 const result:Patch[]=[];
 for(const part of open){
  // The wall brush coats the first 3.5 m of each upright face.
  const top=coat==='wall'&&side!=='top'?Math.min(part.right,3.5-solid.size.y/2):part.right;
  if(top>part.left)result.push({...part,right:top,owner,painted:false});
 }
 return result;
}

/** How wide a tile is, in meters. Strokes are up to a few meters across, so one touches a handful of tiles. */
const TILE=4;
type Tile={frame:Rect;open:Rect[];patches:Patch[]};
/** The ink on one side of one block. Each tile keeps its own, so painting costs the same however big the side is. A tile
 * is only made once something is painted on it. */
class SurfaceInk{
 readonly initial:Patch[];
 readonly open:Rect[];
 private readonly tiles=new Map<string,Tile>();
 private readonly left:number;
 private readonly bottom:number;
 constructor(open:Rect[],initial:Patch[],left:number,bottom:number){
  this.open=open;
  this.initial=initial;
  this.left=left;this.bottom=bottom;
 }
 private place(u:number,v:number){return [Math.floor((u-this.left)/TILE),Math.floor((v-this.bottom)/TILE)];}
 private tile(i:number,j:number){
  const key=i+','+j,made=this.tiles.get(key);
  if(made)return made;
  const left=this.left+i*TILE,bottom=this.bottom+j*TILE,frame={left,right:left+TILE,bottom,top:bottom+TILE};
  const cut=<T extends Rect>(list:T[])=>list.flatMap(part=>{
   const hit=intersect(part,frame);
   return hit?[{...part,...hit}]:[];
  });
  const tile:Tile={frame,open:cut(this.open),patches:cut(this.initial)};
  this.tiles.set(key,tile);
  return tile;
 }
 paint(mark:InkStamp){
  const turned=isFlat(mark.side)&&mark.turn%2;
  const a=turned?mark.rv:mark.ru,b=turned?mark.ru:mark.rv;
  const brush={left:mark.u-a,right:mark.u+a,bottom:mark.v-b,top:mark.v+b};
  const [i0,j0]=this.place(brush.left,brush.bottom),[i1,j1]=this.place(brush.right,brush.top);
  for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++)this.cover(this.tile(i,j),brush,mark.owner);
 }
 private cover(tile:Tile,brush:Rect,owner:number){
  const next:Patch[]=[];
  for(const old of tile.patches)subtract(old,brush,next);
  for(const part of tile.open){
   const hit=intersect(part,brush);
   if(!hit)continue;
   // Coalesce adjacent strips when doing so adds no area.
   for(let i=next.length-1;i>=0;i--){
    const old=next[i];
    if(!old.painted||old.owner!==owner)continue;
    if(old.left===hit.left&&old.right===hit.right&&(old.top===hit.bottom||old.bottom===hit.top)){
     hit.bottom=Math.min(hit.bottom,old.bottom);
     hit.top=Math.max(hit.top,old.top);
    }else if(old.bottom===hit.bottom&&old.top===hit.top&&(old.right===hit.left||old.left===hit.right)){
     hit.left=Math.min(hit.left,old.left);
     hit.right=Math.max(hit.right,old.right);
    }else continue;
    next.splice(i,1);
   }
   next.push({...hit,owner,painted:true});
  }
  tile.patches=next;
 }
 at(u:number,v:number){
  const patches=this.tiles.get(this.place(u,v).join())?.patches??this.initial;
  for(let i=patches.length-1;i>=0;i--){
   const p=patches[i];
   if(u>=p.left&&u<=p.right&&v>=p.bottom&&v<=p.top)return p.owner;
  }
  return 0;
 }
 /** How much there is to paint, and how much is in her color. Ink the level starts with counts too. */
 coverage(){
  const hers=(list:Patch[])=>list.filter(patch=>patch.owner===1);
  const started=hers(this.initial);
  let player=started.reduce((sum,patch)=>sum+area(patch),0);
  // A tile keeps its own ink, which replaces the starting ink there.
  for(const {frame,patches} of this.tiles.values()){
   for(const patch of hers(patches))player+=area(patch);
   for(const patch of started){
    const hit=intersect(patch,frame);
    if(hit)player-=area(hit);
   }
  }
  return {total:this.open.reduce((sum,p)=>sum+area(p),0),player};
 }
}

/** Whether a part of a side reaches a cell of the face this view makes of it, at any depth. */
function onCell(block:Block,face:Face,i:number,view:number){
 const flat=isFlat(face),at=faceCellCenter(block,face,i)-(flat?block.w:block.h)/2;
 const across=flat&&(view===1||view===2)?-at:at;
 return (p:Rect)=>flat&&view%2?across>=p.bottom&&across<=p.top:across>=p.left&&across<=p.right;
}
type Faces=Partial<Record<Side,SurfaceInk>>;
export class LevelInk{
 private readonly faces:Faces[];
 constructor(course:Course,solids:readonly Solid[],views:{surfaces:Surface[]}[]){
  this.faces=solids.map(solid=>{
   const faces:Faces={};
   const {id}=solid;
   const surface=views[0].surfaces[id];
   if(surface.ghost||surface.glass||surface.invisible)return faces;
   for(const side of ['top','bottom','east','west','north','south'] as const){
    const face=side==='top'||side==='bottom'?side:'right';
    const view=viewOf(side);
    if(!takesInk(views[view].surfaces[id].block,face))continue;
    const open=exposed(solid,side,solids,views[0].surfaces);
    const [u,v]=axes(side);
    faces[side]=new SurfaceInk(open,startingInk(side,course.platforms[id][4],solid,open),-solid.size[u]/2,-solid.size[v]/2);
   }
   return faces;
  });
  // Derive the starting contact cells from the same physical patches in every view.
  for(const [view,{surfaces}] of views.entries())for(const [id,surface] of surfaces.entries()){
   const {block}=surface;
   for(const face of ['top','bottom','left','right'] as const){
    const patches=this.faces[id][sideOf(face,view)]?.initial??[],cells=block.ink[face];
    for(let i=0;i<cells.length;i++)cells[i]=patches.find(onCell(block,face,i,view))?.owner??0;
   }
   surface.initial=structuredClone(block.ink);
  }
 }
 paint(mark:InkStamp){this.faces[mark.solid][mark.side]?.paint(mark);}
 at(id:number,side:Side,u:number,v:number){return this.faces[id][side]?.at(u,v)??0;}
 /** Whether a cell of a face takes ink, and is not buried all the way through. */
 isOpen(id:number,block:Block,face:Face,i:number,view:number){
  return !!this.faces[id][sideOf(face,view)]?.open.some(onCell(block,face,i,view));
 }
 coverage(){
  let total=0,player=0;
  for(const faces of this.faces)for(const face of Object.values(faces)){
   const area=face.coverage();
   total+=area.total;
   player+=area.player;
  }
  return {total,player};
 }
}
