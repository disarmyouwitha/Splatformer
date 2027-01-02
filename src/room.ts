/** A room as it is played: its shape, and all the ink on it. */
import {InkBurial} from './ink-burial.ts';
import {faceOf,isFlat,onSide,sideOf,stampIn,viewOf,type InkStamp} from './ink-stamp.ts';
import {quarterTurn} from './quarter-turn.ts';
import {CELL,takesInk,faceCellCenter,faceExposed,facePoint,hitBlock,sample,type Block,type Face,type State} from './physics.ts';
import type {Course} from './maps.ts';
import {joinSpans,RoomShape,type Surface} from './room-shape.ts';
import {moveToLane,turnLanding} from './runner-depth.ts';

/** Room for every ink owner, counting from bare. */
export const INK_OWNERS=4;
const blockFaces=['top','bottom','left','right'] as const;
type Newest=Partial<Record<Face,number[]>>;
/** `touched` is the last stroke that reached each face, so whoever draws it knows when to look again. */
type RimBlock=Block&{newest:Newest;touched:Partial<Record<Face,number>>;/** Cells where her ink is only behind a wall. */behind:Partial<Record<Face,Set<number>>>};
/** What one view has made of the ink so far, and the newest stroke each part has taken in. */
type Look={contact:number;/** The owner of each split cell, on each side of the walls there, and the depth the blocks last showed it for. */sides?:number[][];lane?:number;
 rims?:{blocks:RimBlock[];upTo:number};facing?:{walls:Map<string,Wall>;upTo:number};start?:{ink:Block['ink'][];sides:number[][]}};
/** A cell with walls across it, in depth. `gaps` are the open stretches between them. */
type Split={id:number;face:Face;i:number;gaps:Stretch[]};
type Stretch=readonly [back:number,front:number];
const sharedFaces=['top','left','right'] as const;
/** Marks ink on a front edge that is really behind a wall. */
export const BEHIND=8;
const gapAt=(gaps:readonly Stretch[],z:number)=>{
 const away=gaps.map(([back,front])=>Math.max(back-z,z-front,0));
 return away.indexOf(Math.min(...away));
};
/** The newest stroke of each owner at each height of a wall that faces the camera. */
export type Wall={newest:number[];touched:number};

export class Room extends RoomShape{
 private nextStamp=0;
 /** Stroke shapes retained for drawing and projected contact. Physical ownership lives on each surface. */
 readonly stamps:InkStamp[]=[];
 /** The strokes that newer ink has covered, in the order they went. Whoever draws the ink takes these away. */
 readonly dropped:number[]=[];
 private readonly burial=new InkBurial();
 // What each view makes of the stamps. It is only ever worked out from them, and only the new ones are added, so a turn
 // back to a side costs little. The cells on the blocks are contact ink: what she can swim in, whatever its depth.
 private looks:Look[]=[0,1,2,3].map(()=>({contact:-1}));
 inkRevision=0;
 /** How deep she is. Enemy ink only counts on her side of a wall. */
 private lane=0;
 /** Ink from a report stays as it was written. */
 written=false;
 private readonly splits:{list:Split[];/** Where each cell of a face is in the list, if it is there. */at:Map<string,(number|undefined)[]>}[]=[];

 constructor(course:Course){
  super(course);
  this.sampleInk();
 }

 /** Trace from the runner before accepting the model's muzzle as the origin. */
 inkLaunch(blocks:Block[],body:{x:number;y:number},muzzle:{x:number;y:number},z:number){
  const stayInLane=this.hiddenAt(body.x,body.y,z);
  const hit=this.inkHit(blocks,body.x,body.y,muzzle.x,muzzle.y,z,stayInLane,true);
  const origin=hit||(!stayInLane&&this.hiddenAt(muzzle.x,muzzle.y,z)?body:muzzle);
  return {origin,hit,stayInLane};
 }

 /** If it looks like a hit, it is one, whatever the depth. Ink only passes a face that is covered in this view,
     and ink that starts out of sight behind something stays in its lane. Her own ink (`hers`) goes up through the underside
     of a top-only ledge, as she does. */
 inkHit(blocks:Block[],x:number,y:number,nx:number,ny:number,z:number,stayInLane=this.hiddenAt(x,y,z),hers=false){
  return hitBlock(blocks,x,y,nx,ny,(b,face,at)=>{
   if(hers&&b.topOnly&&face==='bottom')return true;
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
   const front=surface.front;
   const touching=this.surfaces.filter(s=>s!==surface&&s.opaque&&
    s.front>=front-.001&&s.back<=front+.001).map(s=>s.block);
   return !faceExposed(b,face,at,touching);
  });
 }

 private impactDepth(surface:Surface,z:number,face:Face,width=.6){
  if(this.containsDepth(surface,z))return this.faceDepth(surface.block,z);
  if(face==='left'||face==='right')return surface.front-Math.min(.001,surface.depth/2);
  return surface.front-Math.min(.15,width*.25);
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
 private wallCover(mark:InkStamp){
  if(isFlat(mark.side))return [];
  // Every view that sees the wall edge on would say the same.
  const {surfaces}=this.views[viewOf(mark.side)];
  const {block,z,depth}=surfaces[mark.solid];
  const edge=facePoint(block,'right',0);
  const x=edge.x+edge.nx*.001;
  return surfaces.filter(s=>!s.ghost&&!s.glass&&s.block!==block&&Math.abs(s.z-z)<(s.depth+depth)/2-.0001&&
   x>s.block.x&&x<s.block.x+s.block.w&&s.block.y<block.y+block.h&&s.block.y+s.block.h>block.y);
 }

 /** Open heights at the impact point, or at another depth across the same stroke. */
 openWallSpans(mark:InkStamp,depth=stampIn(mark,this.solids[mark.solid],viewOf(mark.side)).z):[number,number][]|undefined{
  const {block}=this.views[viewOf(mark.side)].surfaces[mark.solid];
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
 wallBands(mark:InkStamp){
  const cover=this.wallCover(mark);
  if(!cover.length)return;
  const {z,depth}=this.views[viewOf(mark.side)].surfaces[mark.solid];
  const back=z-depth/2,front=z+depth/2;
  const cuts=new Set([back,front]);
  for(const s of cover){
   cuts.add(Math.max(back,s.back));
   cuts.add(Math.min(front,s.front));
  }
  const edges=[...cuts].sort((a,b)=>a-b);
  return edges.slice(1).map((end,i)=>({start:edges[i],end,spans:this.openWallSpans(mark,(edges[i]+end)/2)}));
 }

 /** Paints one stroke. It is the only way ink gets onto a block, and nothing comes back if the block refuses it. */
 splat(block:Block,face:Face,at:number,z:number,radius:number,width:number,owner:number,trail=false):InkStamp|undefined{
  const index=this.surfaces.findIndex(s=>s.block===block);
  if(index<0||!takesInk(block,face)||this.surfaces[index].ghost||this.surfaces[index].glass)return;
  const surface=this.surfaces[index],solid=this.solids[index],{x,y}=facePoint(block,face,at);
  // Use the actual impact lane when it reaches this surface. A projected
  // hit across a depth gap lands on the camera-facing edge of that solid.
  const impact=this.impactDepth(surface,z,face,width);
  if((face==='left'||face==='right')&&
   !faceExposed(block,face,at,this.wallNeighbors(block,impact)))return;
  const side=sideOf(face,this.view);
  const mark:InkStamp={id:this.nextStamp++,solid:index,side,...onSide(side,{...quarterTurn(x,impact,-this.view),y},solid),
   ru:radius,rv:width,turn:this.view,owner,trail};
  this.surfaceInk.paint(mark);
  this.stamps.push(mark);
  for(const id of this.burial.add(mark,solid))this.drop(id);
  this.sampleInk();
  return mark;
 }

 /** Does something as if the room still showed this side. Whatever flies keeps to the view it was thrown in, so a turn
     never changes where it goes. */
 asSeenFrom<Result>(view:number,act:()=>Result){
  const shown=this.index;
  if(view===shown)return act();
  const painted=this.nextStamp;
  this.index=view;
  try{return act();}
  finally{
   this.index=shown;
   if(this.nextStamp!==painted)this.sampleInk();
  }
 }

 /** Where a stroke is in this view, and how far it reaches. */
 inView(mark:InkStamp){return stampIn(mark,this.solids[mark.solid],this.view);}

 /** Whose ink is really at a spot on a block, in one lane. Nothing at another depth counts. It ignores the ragged edges of
     the strokes. */
 inkInLane(block:Block,face:Face,at:number,z:number){
  const index=this.surfaces.findIndex(s=>s.block===block);
  if(index<0)return 0;
  const side=sideOf(face,this.view),{x,y}=facePoint(block,face,at);
  const spot=onSide(side,{...quarterTurn(x,z,-this.view),y},this.solids[index]);
  return this.surfaceInk.at(index,side,spot.u,spot.v);
 }

 private drop(id:number){this.stamps.splice(this.stamps.findIndex(s=>s.id===id),1);this.dropped.push(id);}

 /** Throws away all that was worked out from the stamps. Whoever needs it next works it out again. */
 forgetLooks(){this.looks=this.looks.map(()=>({contact:-1}));}

 /** Takes in the strokes newer than `upTo`, oldest first, and returns the newest. It stops early once `more` says so. */
 private catchUp(upTo:number,take:(mark:InkStamp)=>void,more?:()=>boolean){
  let from=this.stamps.length;
  while(from>0&&this.stamps[from-1].id>upTo)from--;
  for(let i=from;i<this.stamps.length;i++){
   take(this.stamps[i]);
   if(more&&!more())return this.stamps[i].id;
  }
  return this.nextStamp-1;
 }
 /** The cells of this view that a wall crosses somewhere in depth. */
 private splitCells(){
  const known=this.splits[this.view];
  if(known)return known;
  const list:Split[]=[],at=new Map<string,(number|undefined)[]>(),walls=this.surfaces.filter(s=>s.opaque);
  for(const [id,{block,ghost}] of this.surfaces.entries())for(const face of sharedFaces){
   if(ghost||!takesInk(block,face))continue;
   for(let i=0;i<block.ink[face].length;i++){
    const {x,y,nx,ny}=facePoint(block,face,faceCellCenter(block,face,i)),px=x+nx*.02,py=y+ny*.02;
    const across=walls.filter(({block:b})=>b!==block&&px>b.x&&px<b.x+b.w&&py>b.y&&py<b.y+b.h);
    if(!across.length)continue;
    const gaps:Stretch[]=[];
    let back=-Infinity;
    for(const {lo,hi} of joinSpans(across.map(s=>({lo:s.back,hi:s.front})))){gaps.push([back,lo]);back=hi;}
    gaps.push([back,Infinity]);
    const row=at.get(id+face)??[];
    row[i]=list.length;at.set(id+face,row);list.push({id,face,i,gaps});
   }
  }
  return this.splits[this.view]={list,at};
 }
 /** Shows each split cell as it is at her depth. */
 private showLane(){
  const look=this.looks[this.view];
  if(look.lane===this.lane||!look.sides)return;
  look.lane=this.lane;
  let changed=false;
  for(const [n,{id,face,i,gaps}] of this.splitCells().list.entries()){
   const cells=this.surfaces[id].block.ink[face],owner=look.sides[n][gapAt(gaps,this.lane)];
   if(cells[i]!==owner){cells[i]=owner;changed=true;}
  }
  return changed;
 }
 /** Keeps the ink she feels up with how deep she is. */
 feelFrom(z:number){
  if(this.written||z===this.lane)return;
  this.lane=z;
  if(this.showLane())this.inkRevision++;
 }
 /** The ink this view starts with. As with strokes, edges that line up share it, whatever their depth. */
 private startInk(){
  const look=this.looks[this.view];
  if(look.start)return look.start;
  const {list,at:splitAt}=this.splitCells(),sides=list.map(({id,face,i,gaps})=>gaps.map(()=>this.surfaces[id].initial[face][i]));
  const ink=this.surfaces.map(({block,initial},i)=>{
   const ink=structuredClone(initial);
   for(const face of sharedFaces){
    if(this.surfaces[i].ghost||!takesInk(block,face))continue;
    const line=face==='top'?'y':'x',edge=facePoint(block,face,0)[line];
    const sources=this.surfaces.filter((s,j)=>j!==i&&!s.ghost&&s.initial[face].some(Boolean)&&Math.abs(facePoint(s.block,face,0)[line]-edge)<.001)
     .sort((a,b)=>b.front-a.front);
    if(!sources.length)continue;
    const neighbors=face==='top'?[]:this.wallNeighbors(block,this.surfaces[i].front);
    ink[face].forEach((owner,k)=>{
     const at=faceCellCenter(block,face,k),{x,y}=facePoint(block,face,at);
     if(owner||face!=='top'&&!faceExposed(block,face,at,neighbors))return;
     const share=(gap?:Stretch)=>{
      for(const s of sources){
       const {block:b,initial:from}=s,along=face==='top'?x-b.x:y-b.y;
       if(along<0||along>(face==='top'?b.w:b.h))continue;
       const shared=sample({...b,ink:from},face,along);
       // Enemy ink stops at walls, and at the edge of its platform.
       if(shared===1||shared&&this.samePlatform(i,this.surfaces.indexOf(s))&&(!gap||s.back<gap[1]&&s.front>gap[0]))return shared;
      }
      return 0;
     };
     const split=splitAt.get(i+face)?.[k];
     if(split===undefined){ink[face][k]=share();return;}
     const {gaps}=list[split];
     sides[split]=gaps.map(share);
     ink[face][k]=sides[split][gapAt(gaps,this.surfaces[i].front)];
    });
   }
   return ink;
  });
  return look.start={ink,sides};
 }
 /** Brings the contact ink of this view up to date. */
 private sampleInk(){
  this.inkRevision++;
  this.bringContact();
 }
 private bringContact(more?:()=>boolean){
  const look=this.looks[this.view];
  if(look.contact<0){
   const {ink,sides}=this.startInk();
   for(const [i,{block}] of this.surfaces.entries()){
    for(const face of blockFaces)block.ink[face]=ink[i][face].slice();
    block.trail=undefined;
   }
   look.sides=sides.map(owners=>owners.slice());look.lane=undefined;
  }
  look.contact=this.catchUp(look.contact,mark=>this.sampleStamp(mark),more);
  this.showLane();
 }
 /** Works out the ink of a side that does not show yet, for as long as `more` says there is time. A turn to it then has little
     left to do. Returns whether it is up to date. */
 prepare(view:number,more:()=>boolean){
  return this.asSeenFrom(view,()=>{
   this.bringContact(more);
   if(more())this.rimInk(more);
   if(more())this.facingInk(more);
   const {contact,rims,facing}=this.looks[view],newest=this.nextStamp-1;
   return contact===newest&&rims?.upTo===newest&&facing?.upTo===newest;
  });
 }

 /** How much of the floors and walls is hers to swim in, from 0 to 1. Each view counts the same. Ink counts at any depth, as it
     does when she swims. */
 projectedInk(){
  let sum=0,views=0;
  for(const view of [0,1,2,3]){
   const [all,hers]=this.asSeenFrom(view,()=>{
    this.bringContact();
    let all=0,hers=0;
    const {list,at}=this.splitCells();
    for(const [id,{block,front,back}] of this.surfaces.entries())for(const face of ['top','left','right'] as const)
     for(const [i,owner] of block.ink[face].entries()){
      if(!this.surfaceInk.isOpen(id,block,face,i,view))continue;
      // With a wall across it, each open part of the block counts the same.
      const split=at.get(id+face)?.[i],parts=split===undefined?[owner]:this.looks[view].sides![split]
       .filter((_,n)=>list[split].gaps[n][0]<front-.01&&list[split].gaps[n][1]>back+.01);
      // The last cell of a face can be a short one.
      const length=2*(faceCellCenter(block,face,i)-i*CELL);
      all+=length;
      hers+=length*parts.filter(part=>part===1).length/Math.max(1,parts.length);
     }
    return [all,hers];
   });
   if(all){sum+=hers/all;views++;}
  }
  return views?sum/views:undefined;
 }

 // Side-view paint is a property of the surface, independent of the
 // depth slice used for swimming and wall contact.
 rimInk(more?:()=>boolean){
  const look=this.looks[this.view];
  const rims=look.rims??={upTo:-1,
   blocks:this.surfaces.map(({block},i)=>({...block,ink:structuredClone(this.startInk().ink[i]),trail:undefined,newest:{},touched:{},behind:{}} as RimBlock))};
  rims.upTo=this.catchUp(rims.upTo,mark=>this.sampleStamp(mark,rims.blocks),more);
  return rims.blocks;
 }

 /** Whether walls stand across a side of a block, so that what shows at its front edge depends on where she is. */
 isSplit(index:number){const {at}=this.splitCells();return sharedFaces.some(face=>at.has(index+face));}
 /** Who owns the ink to show along the front edge of a block, cell by cell. Ink that is only behind a wall has `BEHIND` added.
     If there is different ink behind several walls, it is what she stands in, or else the nearest to the camera. */
 edgeInk(index:number,face:typeof sharedFaces[number]){
  const rim=this.rimInk()[index],row=this.splitCells().at.get(index+face),felt=this.surfaces[index].block.ink[face],{sides}=this.looks[this.view];
  return Array.from(rim.ink[face],(owner,k)=>{
   if(owner&&!rim.behind[face]?.has(k))return rim.trail?.[face]?.has(k)?0:owner;
   const split=row?.[k],hidden=split===undefined?owner:felt[k]||sides?.[split].filter(Boolean).at(-1)||owner;
   return hidden&&hidden|BEHIND;
  });
 }

 /** The newest stroke of each owner along a wall that faces the camera, by height. */
 facingInk(more?:()=>boolean){
  const look=this.looks[this.view],facing=look.facing??={upTo:-1,walls:new Map()};
  facing.upTo=this.catchUp(facing.upTo,mark=>this.addFacing(facing.walls,mark),more);
  return facing.walls;
 }

 private addFacing(walls:Map<string,Wall>,mark:InkStamp){
  const key=this.facingWall(mark);
  if(!key)return;
  const {block}=this.surfaces[mark.solid],count=block.ink.left.length;
  let wall=walls.get(key);
  if(!wall)walls.set(key,wall={newest:Array(count*INK_OWNERS).fill(-1),touched:-1});
  wall.touched=mark.id;
  const exposed=this.openWallSpans(mark),middle=this.inView(mark).y;
  for(let i=0;i<count;i++){
   const y=block.y+faceCellCenter(block,'left',i);
   if(Math.abs(y-middle)<=mark.ru&&(!exposed||exposed.some(([lo,hi])=>y>=lo&&y<=hi)))wall.newest[i*INK_OWNERS+mark.owner]=mark.id;
  }
 }

 /** Names the wall a stroke is on, if this view sees that wall face on. */
 facingWall(mark:InkStamp){return faceOf(mark.side,this.view)?undefined:mark.solid+':'+mark.side;}

 /** Adds a stroke to what this view can touch, or to `rims`, which is what it can see.
     Faces that line up in the view share a stroke, whatever their depth. That is how she climbs ink in another lane. */
 private sampleStamp(mark:InkStamp,rims?:RimBlock[]){
  const face=faceOf(mark.side,this.view);
  if(!face)return;
  const horizontal=isFlat(face),{across:reach,deep,...center}=this.inView(mark),enemy=mark.owner!==1;
  const from=this.surfaces[mark.solid],back=Math.max(from.back,center.z-deep),front=Math.min(from.front,center.z+deep);
  // Her own ink counts at any depth. Enemy ink stops at walls, and at the edge of its platform.
  const reaches=(gap:Stretch)=>!enemy||back<gap[1]&&front>gap[0];
  const {list,at:splitAt}=this.splitCells(),{sides}=this.looks[this.view];
  // Coincident edges can change which block supplies the contact as the
  // player climbs. Share coverage on the projected edge, not the 3D stamp.
  const targets=this.surfaces.flatMap((s,i)=>{
   if(s.ghost||!takesInk(s.block,face)||enemy&&!this.samePlatform(mark.solid,i))return [];
   const edge=facePoint(s.block,face,0);
   const overlaps=horizontal
    ?Math.abs(edge.y-center.y)<.001&&center.x+reach>=s.block.x&&center.x-reach<=s.block.x+s.block.w
    :Math.abs(edge.x-center.x)<.001&&center.y+reach>=s.block.y&&center.y-reach<=s.block.y+s.block.h;
   return overlaps?[{id:i,surface:s,target:rims?.[i]??s.block}]:[];
  });
  for(const {id,surface,target} of targets){
   const cells=target.ink[face],row=splitAt.get(id+face);
   if(rims)(target as RimBlock).touched[face]=mark.id;
   const depth=rims?surface.front:this.faceDepth(surface.block,center.z);
   const neighbors=horizontal?[]:this.wallNeighbors(surface.block,depth);
   for(let i=0;i<cells.length;i++){
    const {x,y}=facePoint(target,face,faceCellCenter(target,face,i));
    if(Math.abs(horizontal?x-center.x:y-center.y)>reach)continue;
    if(!horizontal&&!faceExposed(surface.block,face,y-target.y,neighbors))continue;
    const split=row?.[i];
    let hidden=false;
    if(split!==undefined){
     const {gaps}=list[split];
     if(!rims)for(const [n,gap] of gaps.entries())if(reaches(gap))sides![split][n]=mark.owner;
     // What shows at the front edge is what reaches it.
     const open=gaps[gapAt(gaps,rims?surface.front:this.lane)];
     if(!reaches(open))continue;
     hidden=front<=open[0]+.001;
    }
    if(rims){
     const behind=(target as RimBlock).behind[face]??=new Set();
     // Her ink in front of the wall still shows once there is more behind it.
     if(!hidden)behind.delete(i);
     else if(cells[i]!==mark.owner)behind.add(i);
    }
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

 rotate(player:State,dir:-1|1){
  const ground=this.surfaces.findIndex(({block})=>block===player.ground);
  const point=turnLanding(this,player,dir,ground);
  this.index=(this.index+dir+4)%4;
  moveToLane(player,point.z);
  player.x=point.x;
  player.vx=0;
  player.ground=this.surfaces[ground]?.block??null;
  player.dropFrom=undefined;
  player.frontDrop=false;
  player.turned=true;
  player.wall=null;
  player.emergeForeground=false;
  player.coatWall=undefined;
  player.ledgeHang=player.rollWall=null;
  player.charge=player.wallCoatDelay=0;
  this.lane=player.z;this.looks[this.index].lane=undefined;
  this.sampleInk();
 }
}
