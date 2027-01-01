import * as T from 'three';
import {CELL,type Block,type State} from './physics';
import type {Room} from './room';
import {FRIENDLY_INK,HOSTILE_INK,SALMON_INK} from './ink-palette';
import {nearbyProjectedLedge} from './runner-depth';

// Draw only where a nearer solid already occupies the depth buffer.
function hidden(color:T.ColorRepresentation,opacity:number,stencilWrite=true){
 return new T.MeshBasicMaterial({color,opacity,transparent:true,depthWrite:false,
  depthFunc:T.GreaterDepth,side:T.DoubleSide,toneMapped:false,
  stencilWrite,stencilRef:1,stencilFunc:T.EqualStencilFunc});
}
const shadow=0x172537;
/** The stencil marks what is in front of her. A bomb can be in another lane, so it goes by depth alone. */
const bombTint=hidden(shadow,.94,false);

/** Marks pixels that show her or a monster, so that the shape of a hidden one never covers them. */
const SHOWN=2;
export const monsterTint=Object.assign(hidden(shadow,.94),{stencilRef:SHOWN,stencilFunc:T.NotEqualStencilFunc});
/** Marks where a model is drawn. Its look can change its materials, so this is asked again each time it matters. */
export function markShown(model:T.Object3D){
 model.traverseVisible(part=>{
  if(!(part instanceof T.Mesh))return;
  for(const material of [part.material].flat() as T.Material[])
   Object.assign(material,{stencilWrite:true,stencilRef:SHOWN,stencilFunc:T.AlwaysStencilFunc,stencilZPass:T.ReplaceStencilOp});
 });
}

/** Whether a nearer block overlaps something of about this size, standing at a spot. */
export function covered(room:Room,x:number,y:number,z:number,reach:number,height:number,except?:Block|null){
 return room.surfaces.some(({block:b,front,opaque,background})=>(opaque||background)&&b!==except&&front>z+.01&&
  b.x<x+reach&&b.x+b.w>x-reach&&b.y<y+height&&b.y+b.h>y+.01);
}

/** Shows the parts of a model that are behind something as one dark shape. */
export class HiddenShape{
 readonly group=new T.Group();
 private readonly copies=new WeakMap<T.Mesh,T.Mesh>();
 private readonly tint:T.Material;
 private readonly cutouts=new Map<T.Texture,T.Material>();
 constructor(tint:T.Material=bombTint){this.tint=tint;}
 /** A skinned mesh's world transform can differ from its posed vertices, so only ask for this when a block covers it.
     `ahead` keeps the shape clear of the model's own depth. It is not needed where `markShown` has marked the model. */
 show(model:T.Object3D,behind:boolean,ahead=1.05){
  this.group.clear();
  if(!behind)return;
  model.updateMatrixWorld(true);
  model.traverseVisible(source=>{
   if(!(source instanceof T.Mesh)||source.userData.outline)return;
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
   this.group.add(copy);
   copy.geometry=source.geometry;
   copy.material=this.tintFor(source);
   copy.matrix.copy(source.matrixWorld);
   // Still testing against the next wall.
   copy.matrix.elements[14]+=ahead;
   copy.matrixWorldNeedsUpdate=true;
  });
 }
 /** A flat picture keeps its outline. */
 private tintFor({material}:T.Mesh){
  const map=!Array.isArray(material)&&material.transparent&&(material as T.MeshBasicMaterial).map;
  if(!map)return this.tint;
  let cutout=this.cutouts.get(map);
  if(!cutout)this.cutouts.set(map,cutout=Object.assign(this.tint.clone(),{map,alphaTest:.3}));
  return cutout;
 }
}

export class SupportSilhouette{
 readonly group=new T.Group();
 private readonly edge=hidden(0x9beee8,.8);
 private readonly shade=hidden(0x102331,.57);
 private readonly ink=[this.edge,...[FRIENDLY_INK,HOSTILE_INK,SALMON_INK].map(palette=>hidden(palette.top,1))];
 private readonly actor=new HiddenShape(hidden(shadow,.94));
 private readonly deck=new T.Group();
 private readonly plane=new T.PlaneGeometry();
 private lastSupport:State['ground']=null;
 private revision=-1;

 recolor(color:string){this.ink[1].color.set(color);}
 constructor(){
  this.group.add(this.actor.group,this.deck);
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
  const support=p.wall?.b??nearbyProjectedLedge(arena,p)??p.ground;
  const surface=arena.surfaces.find(s=>s.block===support);
  this.deck.visible=!!surface&&!surface.invisible;
  if(surface&&(support!==this.lastSupport||arena.inkRevision!==this.revision)){
   this.revision=arena.inkRevision;
   this.lastSupport=surface.block;
   const {x,y,w,h,ink}=surface.block;
   this.deck.clear();
   this.deck.position.z=surface.front+.32;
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
  const depth=Math.max(p.z,model.position.z);
  this.actor.show(model,covered(arena,p.x,p.y,depth,1.6,2,support));
 }
}
