import * as T from 'three';
import {CELL, type State} from './physics';
import type {Room} from './room';
import {FRIENDLY_INK,HOSTILE_INK,SALMON_INK} from './ink-palette';

// Draw only where a nearer solid already occupies the depth buffer.
function hidden(color:T.ColorRepresentation,opacity:number){
 return new T.MeshBasicMaterial({color,opacity,transparent:true,depthWrite:false,
  depthFunc:T.GreaterDepth,side:T.DoubleSide,toneMapped:false,
  stencilWrite:true,stencilRef:1,stencilFunc:T.EqualStencilFunc});
}

export class SupportSilhouette{
 readonly group=new T.Group();
 private readonly tint=hidden(0x172537,.94);
 private readonly edge=hidden(0x9beee8,.8);
 private readonly shade=hidden(0x102331,.57);
 private readonly ink=[this.edge,...[FRIENDLY_INK,HOSTILE_INK,SALMON_INK].map(palette=>hidden(palette.top,1))];
 private readonly actor=new T.Group();
 private readonly deck=new T.Group();
 private readonly plane=new T.PlaneGeometry();
 private readonly copies=new WeakMap<T.Mesh,T.Mesh>();
 private lastSupport:State['ground']=null;
 private revision=-1;

 recolor(color:string){this.ink[1].color.set(color);}
 constructor(){
  this.group.add(this.actor,this.deck);
 }

 private strip(x:number,y:number,w:number,h:number,material:T.Material){
  const mesh=new T.Mesh(this.plane,material);
  mesh.position.set(x,y,0);
  mesh.scale.set(w,h,1);
  mesh.renderOrder=30;
  this.deck.add(mesh);
 }

 update(arena:Room|undefined,p:State,model:T.Group){
  this.group.visible=!!arena&&model.visible;
  if(!arena||!model.visible)return;
  const support=p.wall?.b??arena.nearbyProjectedLedge(p)??p.ground;
  const surface=arena.surfaces.find(s=>s.block===support);
  this.deck.visible=!!surface&&!surface.invisible;
  if(surface&&(support!==this.lastSupport||arena.inkRevision!==this.revision)){
   this.revision=arena.inkRevision;
   this.lastSupport=surface.block;
   const {x,y,w,h,ink}=surface.block;
   this.deck.clear();
   this.deck.position.z=surface.z+surface.depth/2+.32;
   this.strip(x+w/2,y+h/2,w,h,this.shade);
   this.strip(x+w/2,y+h,w,.06,this.edge);
   for(const face of ['top','left','right'] as const){
    const top=face==='top',length=top?w:h;
    const cells=ink[face];
    for(let i=0;i<cells.length;){
     const owner=cells[i];
     let j=i+1;
     while(j<cells.length&&cells[j]===owner)j++;
     const start=i*CELL,end=Math.min(j*CELL,length),mid=(start+end)/2;
     const thickness=owner?.16:.05;
     this.strip(top?x+mid:face==='left'?x:x+w,top?y+h:y+mid,
      top?end-start:thickness,top?thickness:end-start,this.ink[owner]??this.edge);
     i=j;
    }
   }
  }
  this.actor.clear();
  // A skinned mesh's world transform can differ from its posed vertices.
  // Skip the proxy entirely when no nearer structure overlaps the player.
  const blocked=arena.surfaces.some(({block:b,z,depth,glass,ghost,invisible})=>
   !glass&&!ghost&&!invisible&&b!==support&&z+depth/2>Math.max(arena.z,model.position.z)+.01&&
   b.x<p.x+1.6&&b.x+b.w>p.x-1.6&&b.y<p.y+2&&b.y+b.h>p.y+.01);
  if(!blocked)return;
  model.updateMatrixWorld(true);
  model.traverseVisible(source=>{
   if(!(source instanceof T.Mesh)||source.userData.outline||source.userData.weaponOverlay||source.userData.weaponForeground)return;
   let copy=this.copies.get(source);
   if(!copy){
    if(source instanceof T.SkinnedMesh){
     const skin=new T.SkinnedMesh(source.geometry,this.tint);
     skin.bind(source.skeleton,source.bindMatrix);
     copy=skin;
    }else copy=new T.Mesh(source.geometry,this.tint);
    copy.matrixAutoUpdate=false;
    copy.frustumCulled=false;
    copy.renderOrder=31;
    this.copies.set(source,copy);
   }
   this.actor.add(copy);
   copy.geometry=source.geometry;
   copy.matrix.copy(source.matrixWorld);
   // Clear the model's own depth, while still testing against the next wall.
   copy.matrix.elements[14]+=1.05;
   copy.matrixWorldNeedsUpdate=true;
  });
 }
}
