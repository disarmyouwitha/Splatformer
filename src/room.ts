/** A room as it is played: its shape, and all the ink on it. */
import {InkBurial} from './ink-burial.ts';
import {quarterTurn} from './quarter-turn.ts';
import {takesInk,faceCellCenter,faceExposed,facePoint,hitBlock,type Block,type Face,type State} from './physics.ts';
import {joinSpans,RoomShape,type Surface} from './room-shape.ts';
import {turnLanding} from './runner-depth.ts';

export type Splat={id:number;view:number;platform:number;face:Face;x:number;y:number;z:number;
 radius:number;width:number;owner:number;trail:boolean};
/** Room for every ink owner, counting from bare. */
export const INK_OWNERS=4;
/** The most strokes a room keeps. Buried ones are dropped long before this. */
export const MOST_SPLATS=640;
type Newest=Partial<Record<Face,number[]>>;
type RimBlock=Block&{newest:Newest};

export class Room extends RoomShape{
 private nextSplat=0;
 readonly splats:Splat[]=[];
 private readonly burial=new InkBurial();
 // Kept up to date stroke by stroke, and only sampled afresh when the view changes.
 private rims:RimBlock[]|undefined;
 private facing:Map<string,number[]>|undefined;
 private stale=false;
 inkRevision=0;

 /** Trace from the runner before accepting the model's muzzle as the origin. */
 inkLaunch(blocks:Block[],body:{x:number;y:number},muzzle:{x:number;y:number},z:number){
  const stayInLane=this.hiddenAt(body.x,body.y,z);
  const hit=this.inkHit(blocks,body.x,body.y,muzzle.x,muzzle.y,z,stayInLane);
  const origin=hit||(!stayInLane&&this.hiddenAt(muzzle.x,muzzle.y,z)?body:muzzle);
  return {origin,hit,stayInLane};
 }

 /** If it looks like a hit, it is one, whatever the depth. Ink only passes a face that is covered in this view,
     and ink that starts out of sight behind something stays in its lane. */
 inkHit(blocks:Block[],x:number,y:number,nx:number,ny:number,z:number,stayInLane=this.hiddenAt(x,y,z)){
  return hitBlock(blocks,x,y,nx,ny,(b,face,at)=>{
   const surface=this.surfaceOf(b);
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
  if(mark.face==='top'||mark.face==='bottom')return [];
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

 splat(block:Block,face:Face,at:number,z:number,radius:number,width:number,owner:number,trail=false){
  const platform=this.surfaces.findIndex(s=>s.block===block);
  if(platform<0||!takesInk(block,face)||this.surfaces[platform].ghost||this.surfaces[platform].glass)return;
  const {x,y}=facePoint(block,face,at);
  const surface=this.surfaces[platform];
  // Use the actual impact lane when it reaches this surface. A projected
  // hit across a depth gap lands on the camera-facing edge of that solid.
  const impact=this.impactDepth(surface,z,face,width);
  if((face==='left'||face==='right')&&
   !faceExposed(block,face,at,this.wallNeighbors(block,impact)))return;
  const mark={id:this.nextSplat++,view:this.view,platform,face,x,y,z:impact,radius,width,owner,trail};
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
  if(this.stale)this.sampleInk();
  else{this.sampleSplat(mark);this.inkRevision++;}
  return mark;
 }

 private drop(id:number){this.splats.splice(this.splats.findIndex(s=>s.id===id),1);}

 private forgetInk(){this.stale=true;this.rims=this.facing=undefined;}

 /** Reads every stroke afresh onto the blocks of this view. */
 private sampleInk(){
  this.stale=false;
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
   const neighbors=horizontal?[]:this.wallNeighbors(surface.block,depth);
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
  const ground=this.surfaces.findIndex(({block})=>block===player.ground);
  const point=turnLanding(this,player,dir,ground,center);
  this.index=(this.index+dir+4)%4;
  this.forgetInk();
  player.z=point.z;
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
  this.sampleInk();
  return 'centered' in point;
 }
}
