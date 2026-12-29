import * as T from 'three';
import {coatShape,type CoatShape} from './ink-coating';
import {CELL,facePoint,faceCellCenter} from './physics';
import {clipTriangles,heldStretches,type Stretch} from './ink-clip';
import {fanReach,strokeFans} from './ink-stroke';
import {INK_OWNERS,type Room,type Splat} from './room';
import {quarterTurn} from './quarter-turn';

type Paint=(owner:number)=>T.Material;
/** One stroke, its triangles before any are cut away, and where the rest sit in its layer. */
type Stroke={owner:number;shape:Float64Array;low:number;high:number;cut:string;points:Float64Array;at:number};
const rimFaces=['top','left','right'] as const;
const MUTED_RIM=INK_OWNERS;

/** All strokes of one owner in one mesh. New strokes go on the end; the rest of the buffer is left alone. */
class InkLayer{
 readonly mesh:T.Mesh<T.BufferGeometry,T.Material>;
 private positions!:T.BufferAttribute;
 private normals!:T.BufferAttribute;
 private readonly strokes=new Set<Stroke>();
 private used=0;
 private live=0;

 constructor(material:T.Material){
  this.mesh=new T.Mesh(new T.BufferGeometry(),material);
  this.mesh.frustumCulled=false;
  this.make(36864);
 }
 /** Room for whole triangles only, of nine numbers each. */
 private make(size:number){
  this.mesh.geometry.dispose();
  this.mesh.geometry=new T.BufferGeometry();
  this.positions=new T.BufferAttribute(new Float32Array(size),3).setUsage(T.DynamicDrawUsage);
  this.normals=new T.BufferAttribute(new Float32Array(size),3).setUsage(T.DynamicDrawUsage);
  this.mesh.geometry.setAttribute('position',this.positions);
  this.mesh.geometry.setAttribute('normal',this.normals);
  // Never culled, and ink is opaque, so three.js need not measure the buffer.
  this.mesh.geometry.boundingSphere=new T.Sphere();
 }
 private changed(start:number,count:number){
  for(const attribute of [this.positions,this.normals]){attribute.addUpdateRange(start,count);attribute.needsUpdate=true;}
 }
 private write(stroke:Stroke){
  const p=stroke.points,normals=this.normals.array;
  stroke.at=this.used;
  this.positions.array.set(p,this.used);
  for(let i=0;i<p.length;i+=9){
   const ux=p[i+6]-p[i+3],uy=p[i+7]-p[i+4],uz=p[i+8]-p[i+5],vx=p[i]-p[i+3],vy=p[i+1]-p[i+4],vz=p[i+2]-p[i+5];
   const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,size=Math.hypot(x,y,z)||1;
   for(let k=0;k<9;k+=3){normals[this.used+i+k]=x/size;normals[this.used+i+k+1]=y/size;normals[this.used+i+k+2]=z/size;}
  }
  this.used+=p.length;
 }
 add(stroke:Stroke){
  this.strokes.add(stroke);this.live+=stroke.points.length;
  const start=this.used;
  if(start+stroke.points.length>this.positions.array.length)this.pack();
  else{this.write(stroke);if(this.used>start)this.changed(start,this.used-start);}
  this.show();
 }
 remove(stroke:Stroke){
  if(!this.strokes.delete(stroke)||!stroke.points.length)return;
  this.live-=stroke.points.length;
  this.positions.array.fill(0,stroke.at,stroke.at+stroke.points.length);
  this.changed(stroke.at,stroke.points.length);
  if(this.used>65536&&this.used>2*this.live)this.pack();
  this.show();
 }
 /** Close the gaps removed strokes left, with room to grow. */
 private pack(){
  if(this.live*1.5>this.positions.array.length)this.make(Math.ceil(this.live*2/9)*9);
  this.used=0;
  for(const stroke of this.strokes)this.write(stroke);
  for(const attribute of [this.positions,this.normals])attribute.clearUpdateRanges();
  this.changed(0,this.used);
 }
 private show(){
  this.mesh.geometry.setDrawRange(0,this.used/3);
  this.mesh.visible=this.live>0;
 }
}

export class RoomInkRender{
 readonly group=new T.Group();
 private course:Room|undefined;
 private view=-1;
 private revision=-1;
 private hideFacing=false;
 private dimOffLaneInk=false;
 private readonly mutedRimMaterial=new T.MeshBasicMaterial({color:0x526773,toneMapped:false});
 readonly rims=new T.Group();
 private readonly layers=new Map<number,InkLayer>();
 private readonly strokes=new Map<number,Stroke>();
 /** For each platform: which rim cells the camera can see, and the owners last drawn there. */
 private edges:{seen:Uint8Array[];drawn:Uint8Array;meshes:T.Mesh[]}[]=[];

 private stamp(arena:Room,mark:Splat){
  const {block:b,z,depth}=arena.surfaces[mark.platform];
  const delta=((arena.view-mark.view)%4+4)%4;
  const horizontal=mark.face==='top'||mark.face==='bottom';
  const normal=quarterTurn(horizontal?0:mark.face==='left'?-1:1,0,delta);
  const ny=horizontal?(mark.face==='top'?1:-1):0;
  const main=quarterTurn(mark.x,mark.z,delta);
  // Raise the silhouette only for the solid on the camera side of the stack.
  const screenX=main.x-normal.x*.035,screenY=mark.y-ny*.035;
  const edgeOn=normal.z===0;
  const nearest=edgeOn&&arena.visibleRim(b,screenX,screenY)!==undefined;
  const right=b.x+b.w,top=b.y+b.h,back=z-depth/2,front=z+depth/2;
  const put=(to:Float64Array,at:number,u:number,v:number,lift:number)=>{
   const px=mark.x+(horizontal?u:0),pz=mark.z+v,py=mark.y+(horizontal?0:u);
   const x=delta===0?px:delta===1?-pz:delta===2?-px:pz,deep=delta===0?pz:delta===1?px:delta===2?-pz:-px;
   to[at]=Math.max(b.x,Math.min(right,x))+normal.x*lift;
   to[at+1]=Math.max(b.y,Math.min(top,py))+ny*lift;
   to[at+2]=Math.max(back,Math.min(front,deep))+normal.z*lift;
  };
  const fans=strokeFans(mark),shape=new Float64Array(fans.reduce((sum,fan)=>sum+fan.sides*9,0));
  const clockwise=mark.face==='top'||mark.face==='left',ring=new Float64Array(63);
  let n=0;
  for(const fan of fans){
   const reach=fanReach(fan),{sides}=fan;
   for(let i=0;i<sides;i++){
    const theta=i*Math.PI*2/sides;
    put(ring,i*3,fan.u+Math.cos(theta)*fan.ru*reach[i],fan.v+Math.sin(theta)*fan.rv*reach[i],.008);
   }
   for(let i=0;i<sides;i++,n+=9){
    const a=i*3,c=(i+1)%sides*3;
    put(shape,n,fan.u,fan.v,nearest?.12:.025);
    for(let k=0;k<3;k++){shape[n+3+k]=ring[(clockwise?c:a)+k];shape[n+6+k]=ring[(clockwise?a:c)+k];}
   }
  }
  return shape;
 }

 /** The parts of a stroke that nobody else has painted over since. */
 private held(arena:Room,mark:Splat,stroke:Stroke,ink:ReturnType<Room['rimInk']>,facing:ReturnType<Room['facingInk']>):Stretch[]|undefined{
  const {block:b}=arena.surfaces[mark.platform],horizontal=mark.face==='top'||mark.face==='bottom';
  const wall=arena.facingWall(mark),flipped=!horizontal&&Math.abs(arena.view-mark.view)===2;
  const face=flipped?(mark.face==='left'?'right':'left'):mark.face;
  const newest=wall?facing.get(wall):ink[mark.platform].newest[face];
  return newest&&heldStretches(newest,INK_OWNERS,CELL,horizontal?b.x:b.y,horizontal?b.w:b.h,mark.id,mark.owner,stroke.low,stroke.high);
 }

 private drawStrokes(arena:Room,material:Paint){
  const ink=arena.rimInk(),facing=arena.facingInk(),gone=new Map(this.strokes);
  for(const mark of arena.splats){
   if(this.hideFacing&&arena.facingWall(mark))continue;
   gone.delete(mark.id);
   let stroke=this.strokes.get(mark.id);
   const fresh=!stroke;
   if(!stroke){
    const raw=this.stamp(arena,mark),axis=mark.face==='top'||mark.face==='bottom'?0:1;
    const bands=arena.wallBands(mark);
    const delta=(arena.view-mark.view+4)%4;
    const sign=delta===1||delta===2?-1:1;
    const shape=bands?Float64Array.from(bands.flatMap(({start,end,spans})=>{
     const range:Stretch=sign===1?[start,end]:[-end,-start];
     const part=clipTriangles(Array.from(raw),delta%2?0:2,[range]);
     return spans?clipTriangles(part,1,spans):part;
    })):raw;
    let low=Infinity,high=-Infinity;
    for(let i=axis;i<shape.length;i+=3){low=Math.min(low,shape[i]);high=Math.max(high,shape[i]);}
    this.strokes.set(mark.id,stroke={owner:mark.owner,shape,low,high,cut:'',points:shape,at:0});
   }
   const stretches=this.held(arena,mark,stroke,ink,facing),cut=stretches?JSON.stringify(stretches):'';
   if(!fresh&&cut===stroke.cut)continue;
   let layer=this.layers.get(mark.owner);
   if(!layer){this.layers.set(mark.owner,layer=new InkLayer(material(mark.owner)));this.group.add(layer.mesh);}
   layer.remove(stroke);
   stroke.cut=cut;
   stroke.points=stretches?Float64Array.from(clipTriangles(Array.from(stroke.shape),mark.face==='top'||mark.face==='bottom'?0:1,stretches))
    :stroke.shape;
   layer.add(stroke);
  }
  for(const [id,stroke] of gone){this.layers.get(stroke.owner)?.remove(stroke);this.strokes.delete(id);}
 }

 private drawRims(arena:Room,material:Paint){
  const ink=arena.rimInk();
  for(const [index,{block:b,glass,ghost,z,depth}] of arena.surfaces.entries()){
   if(glass||ghost)continue;
   const edge=this.edges[index]??={drawn:new Uint8Array(0),meshes:[],seen:rimFaces.map(face=>
    Uint8Array.from(ink[index].ink[face],(_,k)=>{
     const {x,y,nx,ny}=facePoint(b,face,faceCellCenter(b,face,k));
     return Number(arena.visibleRim(b,x-nx*.035,y-ny*.035)!==undefined);
    }))};
   const owners=rimFaces.map((face,f)=>Array.from(ink[index].ink[face],(owner,k)=>{
    if(!owner||!edge.seen[f][k]||ink[index].trail?.[face]?.has(k))return 0;
    return this.dimOffLaneInk&&owner===1&&face!=='top'&&!arena.laneWallInk(b,face,k)?MUTED_RIM:owner;
   }));
   const now=Uint8Array.from(owners.flat());
   if(now.length===edge.drawn.length&&now.every((owner,i)=>owner===edge.drawn[i]))continue;
   edge.drawn=now;
   for(const mesh of edge.meshes){mesh.geometry.dispose();this.rims.remove(mesh);}
   edge.meshes=[];
   const runs=new Map<number,{shape:CoatShape;face:typeof rimFaces[number];x:number;y:number}[]>();
   for(const [f,face] of rimFaces.entries()){
    const size=face==='top'?b.w:b.h,cells=owners[f];
    for(let i=0;i<cells.length;){
     const owner=cells[i];
     if(!owner){i++;continue;}
     let j=i+1;
     while(cells[j]===owner)j++;
     const start=i*CELL,length=Math.min(size,j*CELL)-start;
     const {x,y}=facePoint(b,face,start+length/2),list=runs.get(owner)??[];
     list.push({shape:coatShape(length,(face==='top'?b.x:b.y)+start,false,.24,face),face,x,y});
     runs.set(owner,list);
     i=j;
    }
   }
   for(const [owner,list] of runs){
    const size=list.reduce((sum,run)=>sum+run.shape.positions.length,0);
    const positions=new Float32Array(size),normals=new Float32Array(size),
     indices=new Uint32Array(list.reduce((sum,run)=>sum+run.shape.indices.length,0));
    let n=0,m=0;
    for(const {shape,face,x,y} of list){
     const first=n/3,{positions:p,normals:q}=shape;
     for(const corner of shape.indices)indices[m++]=first+corner;
     // Each run lies along x. Stand the ones on the sides up.
     for(let i=0;i<p.length;i+=3,n+=3){
      const side=face==='top'?0:face==='left'?1:-1;
      positions[n]=x+(side?-side*p[i+1]:p[i]);positions[n+1]=y+(side?side*p[i]:p[i+1]);positions[n+2]=z+depth/2-.062+p[i+2];
      normals[n]=side?-side*q[i+1]:q[i];normals[n+1]=side?side*q[i]:q[i+1];normals[n+2]=q[i+2];
     }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(positions,3));
    geometry.setAttribute('normal',new T.BufferAttribute(normals,3));
    geometry.setIndex(new T.BufferAttribute(indices,1));
    const mesh=new T.Mesh(geometry,owner===MUTED_RIM?this.mutedRimMaterial:material(owner));
    mesh.userData.owner=owner;
    edge.meshes.push(mesh);this.rims.add(mesh);
   }
  }
 }

 private clear(){
  for(const {mesh} of this.layers.values())mesh.geometry.dispose();
  for(const child of this.rims.children)(child as T.Mesh).geometry.dispose();
  this.layers.clear();this.strokes.clear();this.edges=[];
  this.group.clear();this.rims.clear();
 }

 update(arena:Room|undefined,material:Paint,hideFacing=false,dimOffLaneInk=false){
  const revision=arena?.inkRevision??-1,view=arena?.view??-1;
  if(this.course!==arena||this.view!==view)this.clear();
  if(arena&&(this.course!==arena||this.view!==view||this.revision!==revision||this.hideFacing!==hideFacing||this.dimOffLaneInk!==dimOffLaneInk)){
   this.hideFacing=hideFacing;
   this.dimOffLaneInk=dimOffLaneInk;
   this.drawStrokes(arena,material);
   this.drawRims(arena,material);
  }
  this.course=arena;this.view=view;this.revision=revision;
  for(const [owner,{mesh}] of this.layers)mesh.material=material(owner);
  for(const child of this.rims.children)(child as T.Mesh).material=child.userData.owner===MUTED_RIM?this.mutedRimMaterial:material(child.userData.owner);
 }
}
