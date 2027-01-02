import * as T from 'three';
import {coatShape,type CoatShape} from './ink-coating';
import {CELL,facePoint,faceCellCenter} from './physics';
import {clipTriangles,heldStretches,newestOther,type Stretch} from './ink-clip';
import {fanReach,strokeFans} from './ink-stroke';
import {faceOf,isFlat,stampPoint,viewOf,type InkStamp,type Side} from './ink-stamp';
import {BEHIND,INK_OWNERS,type Room} from './room';
import {quarterTurn} from './quarter-turn';
import {FRIENDLY_INK,HOSTILE_INK,playerInk,SALMON_INK} from './ink-palette';

type Paint=(owner:number)=>T.Material;
/** One stroke: all its triangles in the world, how far they reach, and what is left after newer ink is cut out of them.
    `at` is where that sits in its layer. */
type Stroke={mark:InkStamp;name:string;shape:Float64Array;low:number[];high:number[];
 /** Which way its surface looks: along the first, second or third axis, forwards or back, from this far out. */
 axis:number;way:number;surface:number;
 points:Float64Array;at:number;shown:boolean;cut:string;
 /** The cut each side last needed, and the newest stroke of anybody else it was worked out from. */
 cuts:{cut:string;points:Float64Array;newest:number}[];
 /** How many times ink changed hands under it, and its shape as painted. Only views that show depth ask. */
 level:number;real?:Float64Array};
/** The strokes on one side of one block, by where their middles are along each axis, so that new ink only looks at what is
    near it. `reach` is how far the longest goes from its middle. */
type Coated={solid:number;side:Side;reach:number;near:Map<string,Set<Stroke>>};
/** How wide a stretch of the index is, in meters. */
const STRETCH=4;
const place=(axis:number,at:number)=>axis+':'+Math.floor(at/STRETCH);
const rimFaces=['top','left','right'] as const;
/** How far a stroke stands off its surface at the rim and in the middle, and in the middle on the edge nearest the camera. */
const rim=.008,middleUp=.025,raisedUp=.12;
/** Views that show depth stack the strokes in thin layers, up to this many. The ink stays this flat within its layer. */
const layerUp=.0005,mostLayers=240,flatter=.02;
const nothing=new Float64Array(0);
/** Ink that is only behind a wall shows as a flat line, as on a hidden platform. One for each owner. */
const behindInk=[FRIENDLY_INK,HOSTILE_INK,SALMON_INK].map(({top})=>new T.MeshBasicMaterial({color:top,side:T.DoubleSide,toneMapped:false}));
const edgePaint=(material:Paint):Paint=>owner=>owner&BEHIND?behindInk[(owner&~BEHIND)-1]:material(owner);
function flatShape(length:number):CoatShape{
 const half=length/2,up=.08;
 return {positions:new Float32Array([-half,-up,.07,half,-up,.07,half,up,.07,-half,up,.07]),
  normals:new Float32Array([0,0,1,0,0,1,0,0,1,0,0,1]),indices:new Uint32Array([0,1,2,0,2,3])};
}
/** A stroke with its middle raised, so it stands out from what is behind it. */
function raised({shape,axis,way,surface}:Stroke){
 const points=shape.slice(),steeper=(raisedUp-rim)/(middleUp-rim);
 for(let i=axis;i<points.length;i+=3)points[i]=surface+way*(rim+((points[i]-surface)*way-rim)*steeper);
 return points;
}

/** All strokes of one owner on one side of the world, in one mesh. New strokes go on the end; the rest of the buffer is left alone. */
class InkLayer{
 readonly mesh:T.Mesh<T.BufferGeometry,T.Material>;
 private positions!:T.BufferAttribute;
 private normals!:T.BufferAttribute;
 private readonly strokes=new Set<Stroke>();
 private used=0;
 private live=0;

 constructor(readonly owner:number,readonly side:Side,material:T.Material){
  this.mesh=new T.Mesh(new T.BufferGeometry(),material);
  this.mesh.frustumCulled=false;
  this.make(9216);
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
  // Pressed flat, it is still lit as the shape it was.
  const p=stroke.points.length&&stroke.points===stroke.real?stroke.shape:stroke.points,normals=this.normals.array;
  stroke.at=this.used;
  this.positions.array.set(stroke.points,this.used);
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
  this.trim();
 }
 remove(stroke:Stroke){
  if(!this.strokes.delete(stroke)||!stroke.points.length)return;
  this.live-=stroke.points.length;
  this.positions.array.fill(0,stroke.at,stroke.at+stroke.points.length);
  this.changed(stroke.at,stroke.points.length);
  if(this.used>65536&&this.used>2*this.live)this.pack();
  this.trim();
 }
 get size(){return this.strokes.size;}
 /** Changes many strokes at once, and writes the buffer again in one go. */
 swap(changes:readonly (readonly [Stroke,Float64Array])[]){
  for(const [stroke,points] of changes){
   if(this.strokes.has(stroke))this.live-=stroke.points.length;
   stroke.points=points;this.strokes.add(stroke);this.live+=points.length;
  }
  this.pack();this.trim();
 }
 /** Close the gaps removed strokes left, with room to grow. */
 private pack(){
  if(this.live*1.5>this.positions.array.length)this.make(Math.ceil(this.live*2/9)*9);
  this.used=0;
  for(const stroke of this.strokes)this.write(stroke);
  for(const attribute of [this.positions,this.normals])attribute.clearUpdateRanges();
  this.changed(0,this.used);
 }
 private trim(){this.mesh.geometry.setDrawRange(0,this.used/3);}
 show(wanted:boolean){this.mesh.visible=wanted&&this.live>0;}
}

type Edge={seen:Uint8Array[];drawn:Uint8Array;touched:number;revision:number;meshes:T.Mesh[]};
export class RoomInkRender{
 /** The strokes, in the world. Whatever holds this has to turn with the room. */
 readonly group=new T.Group();
 private course:Room|undefined;
 private view=-1;
 private revision=-1;
 private hideFacing=false;
 /** The edges of the ink nearest the camera, one set for each view. */
 readonly rims=new T.Group();
 private sides:{group:T.Group;edges:Edge[]}[]=[];
 private readonly layers=new Map<string,InkLayer>();
 private readonly strokes=new Map<number,Stroke>();
 private readonly coated=new Map<string,Coated>();
 /** The newest stroke taken in, and how many of the room's covered ones have been let go. */
 private newest=-1;
 private dropped=0;
 private shownFacing:boolean|undefined;
 /** Whether the strokes are shown as they were painted, and whether they were the last time. */
 private real=false;
 private wasReal=false;
 /** For each view, the newest stroke that is cut to fit it, and the ink it was last made ready for. */
 private ready:{upTo:number;revision:number}[]=[];
 /** Sides where the strokes are stacked too deep. */
 private readonly deep=new Set<Coated>();

 /** All of a stroke's triangles, in the world. */
 private stamp(arena:Room,mark:InkStamp):Stroke{
  const {block:b,z,depth}=arena.views[0].surfaces[mark.solid],at=stampPoint(mark,arena.solids[mark.solid]),flat=isFlat(mark.side);
  const least=[b.x,b.y,z-depth/2],most=[b.x+b.w,b.y+b.h,z+depth/2];
  // The brush keeps the direction it was held in when it painted, so the ragged edge stays put as the room turns.
  const held=faceOf(mark.side,mark.turn),out=quarterTurn(flat?0:held==='left'?-1:1,0,-mark.turn);
  const lift=[out.x+0,flat?(mark.side==='top'?1:-1):0,out.z+0],middle=[at.x,at.y,at.z],facing=lift.findIndex(n=>n!==0);
  const put=(to:Float64Array,n:number,u:number,v:number,off:number)=>{
   const {x,z}=quarterTurn(flat?u:0,v,-mark.turn);
   for(const [k,by] of [x,flat?0:u,z].entries())to[n+k]=Math.max(least[k],Math.min(most[k],middle[k]+by))+lift[k]*off;
  };
  const fans=strokeFans(mark),raw=new Float64Array(fans.reduce((sum,fan)=>sum+fan.sides*9,0));
  const clockwise=held==='top'||held==='left',ring=new Float64Array(63);
  let n=0;
  for(const fan of fans){
   const reach=fanReach(fan),{sides}=fan;
   for(let i=0;i<sides;i++){
    const theta=i*Math.PI*2/sides;
    put(ring,i*3,fan.u+Math.cos(theta)*fan.ru*reach[i],fan.v+Math.sin(theta)*fan.rv*reach[i],rim);
   }
   for(let i=0;i<sides;i++,n+=9){
    const a=i*3,c=(i+1)%sides*3;
    put(raw,n,fan.u,fan.v,middleUp);
    for(let k=0;k<3;k++){raw[n+3+k]=ring[(clockwise?c:a)+k];raw[n+6+k]=ring[(clockwise?a:c)+k];}
   }
  }
  // A neighbour can cover part of a wall. That is the same from every side, so it is cut out for good.
  const bands=arena.wallBands(mark),from=viewOf(mark.side),along=from%2?0:2,flip=from===2||from===3;
  const shape=bands?Float64Array.from(bands.flatMap(({start,end,spans})=>{
   const part=clipTriangles(raw,along,[flip?[-end,-start]:[start,end]]);
   return spans?clipTriangles(part,1,spans):part;
  })):raw;
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<shape.length;i++){low[i%3]=Math.min(low[i%3],shape[i]);high[i%3]=Math.max(high[i%3],shape[i]);}
  return {mark,name:mark.owner+mark.side,shape,low,high,axis:facing,way:lift[facing],surface:middle[facing],
   points:shape,at:0,shown:false,cut:'',cuts:[],level:-1};
 }

 /** The axes of the world a side runs along on screen: the two level ones for a floor, and up for a wall. */
 private index(stroke:Stroke,change:(near:Map<string,Set<Stroke>>,key:string)=>void){
  const {mark:{solid,side},low,high}=stroke,name=solid+side;
  let coated=this.coated.get(name);
  if(!coated)this.coated.set(name,coated={solid,side,reach:0,near:new Map()});
  for(const axis of isFlat(side)?[0,2]:[1]){
   coated.reach=Math.max(coated.reach,(high[axis]-low[axis])/2);
   change(coated.near,place(axis,(low[axis]+high[axis])/2));
  }
 }
 /** Takes in the strokes painted since the last time. */
 private takeIn(arena:Room){
  const {stamps}=arena,fresh:Stroke[]=[];
  // What was covered before the first look was never shown.
  if(this.newest<0)this.dropped=arena.dropped.length;
  let from=stamps.length;
  while(from>0&&stamps[from-1].id>this.newest)from--;
  for(const mark of stamps.slice(from)){
   const stroke=this.stamp(arena,mark);
   this.strokes.set(mark.id,stroke);fresh.push(stroke);
   this.index(stroke,(near,key)=>{const there=near.get(key);if(there)there.add(stroke);else near.set(key,new Set([stroke]));});
   this.newest=mark.id;
  }
  return fresh;
 }
 /** Every stroke that fresh ink may have changed in this view, oldest first. */
 private around(arena:Room,fresh:readonly Stroke[]){
  const {view}=arena,ink=arena.rimInk(),facing=arena.facingInk(),oldest=fresh[0].mark.id,found=new Set(fresh);
  const across=view%2?2:0,ranges=fresh.map(({mark})=>{
   const flat=isFlat(mark.side),{across:wide}=arena.inView(mark),at=stampPoint(mark,arena.solids[mark.solid]);
   const middle=flat?across?at.z:at.x:at.y,reach=flat?wide:mark.ru;
   return {flat,low:middle-reach,high:middle+reach};
  });
  for(const {solid,side,reach,near} of this.coated.values()){
   const face=faceOf(side,view),flat=isFlat(side),axis=flat?across:1;
   if(!face&&this.hideFacing)continue;
   // Faces that line up share their ink, so a stroke on one block can change what shows on another.
   if(((face?ink[solid].touched[face]:facing.get(solid+':'+side)?.touched)??-1)<oldest)continue;
   for(const range of ranges){
    if(range.flat!==flat)continue;
    const slack=reach+2*CELL,last=Math.floor((range.high+slack)/STRETCH);
    for(let i=Math.floor((range.low-slack)/STRETCH);i<=last;i++)
     for(const stroke of near.get(axis+':'+i)??[])found.add(stroke);
   }
  }
  return [...found].sort((a,b)=>a.mark.id-b.mark.id);
 }
 /** A stroke as it was painted, over whatever other ink was there already. That never changes, whichever way the room is
     turned. Older strokes have to be asked first. */
 private asPainted(stroke:Stroke){
  if(stroke.real)return stroke.real;
  const {mark,low,high,axis,way,surface,shape}=stroke,{near,reach}=this.coated.get(mark.solid+mark.side)!;
  const along=isFlat(mark.side)?0:1,across=3-along-axis;
  let level=0;
  for(let i=Math.floor((low[along]-reach)/STRETCH);i<=Math.floor((high[along]+reach)/STRETCH);i++)for(const old of near.get(along+':'+i)??[])
   if(old.level>=level&&old.mark.id<mark.id&&old.mark.owner!==mark.owner&&old.low[along]<high[along]&&old.high[along]>low[along]&&
    old.low[across]<high[across]&&old.high[across]>low[across])level=old.level+1;
  if(level>mostLayers)this.deep.add(this.coated.get(mark.solid+mark.side)!);
  stroke.level=Math.min(level,mostLayers);
  const points=shape.slice(),base=rim+stroke.level*layerUp;
  for(let i=axis;i<points.length;i+=3)points[i]=surface+way*(base+((points[i]-surface)*way-rim)*flatter);
  return stroke.real=points;
 }
 /** A long fight over one spot stacks up. Leaves out the strokes that newer ones cover, and stacks the rest again. */
 private restack(arena:Room){
  for(const {side,near} of this.deep){
   const strokes=[...new Set([...near.values()].flatMap(there=>[...there]))].sort((a,b)=>b.mark.id-a.mark.id);
   const flat=isFlat(side),showing:Stroke[]=[];
   for(const stroke of strokes){
    const {axis,shape,low,high}=stroke,along=flat?0:1,across=3-along-axis;
    if(stroke.shown)this.layers.get(stroke.name)!.remove(stroke);
    stroke.level=-1;stroke.real=undefined;
    const over=showing.filter(s=>s.low[along]<high[along]&&s.high[along]>low[along]&&s.low[across]<high[across]&&s.high[across]>low[across])
     .map(({mark})=>{
      const {ru,rv}=mark,{x,y,z}=stampPoint(mark,arena.solids[mark.solid]),at=[x,y,z],turned=flat&&mark.turn%2;
      return {a:at[along],b:at[across],ra:turned?rv:ru,rb:turned?ru:rv};
     });
    // The solid middle of a stroke hides whatever it covers. Its ragged edge may not.
    const hidden=(a:number,b:number)=>over.some(s=>((a-s.a)/s.ra)**2+((b-s.b)/s.rb)**2<.34);
    let shows=!over.length;
    for(let k=0;k<shape.length&&!shows;k+=9){
     const a=shape[k+along],b=shape[k+across],c=shape[k+3+along],d=shape[k+3+across];
     shows=!hidden(a,b)||!hidden((a+c)/2,(b+d)/2)||!hidden(a+(c-a)*.92,b+(d-b)*.92);
    }
    if(shows)showing.push(stroke);else stroke.real=nothing;
   }
   for(const stroke of strokes.reverse()){
    stroke.points=this.asPainted(stroke);stroke.cut='real';stroke.shown=true;
    this.layers.get(stroke.name)!.add(stroke);
   }
  }
  this.deep.clear();
 }
 private letGo(arena:Room){
  for(;this.dropped<arena.dropped.length;this.dropped++){
   const id=arena.dropped[this.dropped],stroke=this.strokes.get(id);
   if(!stroke)continue;
   if(stroke.shown)this.layers.get(stroke.name)!.remove(stroke);
   this.index(stroke,(near,key)=>near.get(key)?.delete(stroke));
   this.strokes.delete(id);
  }
 }

 private drawStrokes(arena:Room,material:Paint){
  const {real}=this,{view}=arena;
  const fresh=this.takeIn(arena),sameView=real?this.wasReal:!this.wasReal&&this.view===view&&this.shownFacing===this.hideFacing;
  this.shownFacing=this.hideFacing;this.wasReal=real;
  const changes=new Map<InkLayer,[Stroke,Float64Array][]>();
  for(const stroke of !sameView?this.strokes.values():real||!fresh.length?fresh:this.around(arena,fresh)){
   const {mark,name}=stroke;
   if(this.dropped<arena.dropped.length&&this.gone(arena,mark.id))continue;
   const face=faceOf(mark.side,view);
   if(!face&&this.hideFacing&&!real)continue;
   let layer=this.layers.get(name);
   if(!layer){this.layers.set(name,layer=new InkLayer(mark.owner,mark.side,material(mark.owner)));this.group.add(layer.mesh);}
   if(real){
    const points=this.asPainted(stroke);
    if(stroke.shown&&stroke.points===points)continue;
    if(stroke.shown)layer.remove(stroke);
    stroke.cut='real';stroke.shown=true;stroke.points=points;
    layer.add(stroke);
    continue;
   }
   const known=this.cutFor(arena,stroke);
   if(stroke.shown&&known.cut===stroke.cut)continue;
   const list=changes.get(layer);
   if(list)list.push([stroke,known.points]);else changes.set(layer,[[stroke,known.points]]);
   stroke.cut=known.cut;
  }
  for(const [layer,list] of changes){
   // A turn changes most strokes. Writing them all at once is much quicker than one at a time.
   if(list.length>32&&list.length>layer.size/8)layer.swap(list);
   else for(const [stroke,points] of list){
    if(stroke.shown)layer.remove(stroke);
    stroke.points=points;layer.add(stroke);
   }
   for(const [stroke] of list)stroke.shown=true;
  }
  this.letGo(arena);
  if(this.deep.size)this.restack(arena);
  for(const layer of this.layers.values())layer.show(real||!this.hideFacing||!!faceOf(layer.side,view));
 }
 /** Whether the room has covered a stroke that is still shown here. */
 private gone(arena:Room,id:number){return arena.dropped.includes(id,this.dropped);}

 /** A stroke as this view shows it. Leaves out what somebody else has painted over since, as far as the view can tell them apart. */
 private cutFor(arena:Room,stroke:Stroke){
  const {view}=arena,{mark}=stroke,{block:b}=arena.surfaces[mark.solid],face=faceOf(mark.side,view),flat=isFlat(mark.side);
  // Across the screen is one of the two directions of the world, one way or the other.
  const axis=flat?view%2?2:0:1,back=view===1||view===2;
  const newest=face?arena.rimInk()[mark.solid].newest[face]:arena.facingInk().get(arena.facingWall(mark)!)?.newest;
  const [low,high]=flat&&back?[-stroke.high[axis],-stroke.low[axis]]:[stroke.low[axis],stroke.high[axis]];
  const other=newest?newestOther(newest,INK_OWNERS,CELL,flat?b.x:b.y,mark.owner,low,high):-1;
  const known=stroke.cuts[view];
  return known?.newest===other?known:stroke.cuts[view]=this.cutOut(arena,mark,stroke,known,other,newest,low,high);
 }
 /** Gets the other sides ready for a turn, for up to `ms` of a frame. It changes nothing that shows. */
 prepare(arena:Room,material:Paint,ms:number){
  if(this.course!==arena||this.real||this.revision!==arena.inkRevision)return;
  const end=performance.now()+ms,more=()=>performance.now()<end;
  for(const turn of [1,3,2]){
   const view=(arena.view+turn)%4,ready=this.ready[view]??={upTo:-1,revision:-1};
   if(ready.revision===arena.inkRevision)continue;
   if(!arena.prepare(view,more)||!more())return;
   const done=arena.asSeenFrom(view,()=>{
    const {stamps}=arena;
    let from=stamps.length;
    while(from>0&&stamps[from-1].id>ready.upTo)from--;
    for(;from<stamps.length;from++){
     const stroke=this.strokes.get(stamps[from].id);
     if(stroke)this.cutFor(arena,stroke);
     ready.upTo=stamps[from].id;
     if(!more())return false;
    }
    return this.drawRims(arena,material,more);
   });
   if(!done)return;
   ready.revision=arena.inkRevision;
  }
 }

 /** What is left of a stroke in this view, once the ink others have painted over it since is taken out. */
 private cutOut(arena:Room,mark:InkStamp,stroke:Stroke,known:Stroke['cuts'][number]|undefined,newest:number,
  later:readonly number[]|undefined,low:number,high:number):Stroke['cuts'][number]{
  const {view}=arena,{block:b}=arena.surfaces[mark.solid],face=faceOf(mark.side,view),flat=isFlat(mark.side);
  const back=view===1||view===2,axis=flat?view%2?2:0:1,start=flat?b.x:b.y,length=flat?b.w:b.h;
  // The end of a block is worked out differently for each view, so leave room for rounding there.
  const held=later?heldStretches(later,INK_OWNERS,CELL,start,length,mark.id,mark.owner,low,high):undefined;
  const stretches=held?.map(([from,to]:Stretch):Stretch=>{
   if(from<=start)from-=1e-6;
   if(to>=start+length-1e-9)to+=1e-6;
   return flat&&back?[-to,-from]:[from,to];
  });
  // The edge nearest the camera is raised.
  const at=arena.inView(mark),out=face==='left'?-1:face==='right'?1:0;
  const nearest=!!face&&arena.visibleRim(b,at.x-out*.035,at.y-(flat?stroke.way:0)*.035)!==undefined;
  const cut=(nearest?'+':'')+(stretches?axis+JSON.stringify(stretches):'');
  if(known?.cut===cut)return {...known,newest};
  const points=nearest?raised(stroke):stroke.shape;
  return {cut,newest,points:stretches?Float64Array.from(clipTriangles(points,axis as 0|1|2,stretches)):points};
 }

 /** Draws the edges for a view, and returns whether it got through them all before `more` ran out. */
 private drawRims(arena:Room,material:Paint,more?:()=>boolean){
  const ink=arena.rimInk(),side=this.sides[arena.view]??={group:new T.Group(),edges:[]};
  if(!side.group.parent){side.group.visible=false;this.rims.add(side.group);}
  for(const [index,{block:b,glass,ghost,z,depth}] of arena.surfaces.entries()){
   if(glass||ghost)continue;
   const edge=side.edges[index]??={drawn:new Uint8Array(0),meshes:[],touched:-2,revision:-1,seen:rimFaces.map(face=>
    Uint8Array.from(ink[index].ink[face],(_,k)=>{
     const {x,y,nx,ny}=facePoint(b,face,faceCellCenter(b,face,k));
     return Number(arena.visibleRim(b,x-nx*.035,y-ny*.035)!==undefined);
    }))};
   const touched=Math.max(-1,...rimFaces.map(face=>ink[index].touched[face]??-1));
   // Where walls stand across it, it also depends on where she is.
   const revision=arena.isSplit(index)?arena.inkRevision:0;
   if(touched===edge.touched&&revision===edge.revision)continue;
   edge.touched=touched;edge.revision=revision;
   const owners=rimFaces.map((face,f)=>arena.edgeInk(index,face).map((owner,k)=>edge.seen[f][k]?owner:0));
   const now=Uint8Array.from(owners.flat());
   if(now.length===edge.drawn.length&&now.every((owner,i)=>owner===edge.drawn[i]))continue;
   edge.drawn=now;
   for(const mesh of edge.meshes){mesh.geometry.dispose();side.group.remove(mesh);}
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
     list.push({shape:owner&BEHIND?flatShape(length):coatShape(length,(face==='top'?b.x:b.y)+start,false,.24,face),face,x,y});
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
    const mesh=new T.Mesh(geometry,edgePaint(material)(owner));
    mesh.userData.owner=owner;
    edge.meshes.push(mesh);side.group.add(mesh);
   }
   if(more&&!more())return false;
  }
  return true;
 }

 private clear(){
  for(const {mesh} of this.layers.values())mesh.geometry.dispose();
  for(const side of this.sides)for(const edge of side?.edges??[])for(const mesh of edge?.meshes??[])mesh.geometry.dispose();
  this.layers.clear();this.strokes.clear();this.coated.clear();this.deep.clear();this.sides=[];this.ready=[];
  this.newest=-1;this.dropped=0;this.shownFacing=undefined;this.wasReal=false;
  this.group.clear();this.rims.clear();
 }

 /** `real` shows the ink as it was painted, for views that show depth. Otherwise it is the ink as the side view reads it. */
 update(arena:Room|undefined,material:Paint,hideFacing=false,real=false){
  const revision=arena?.inkRevision??-1,view=arena?.view??-1;
  if(this.course!==arena)this.clear();
  if(arena&&(this.course!==arena||this.view!==view||this.revision!==revision||this.hideFacing!==hideFacing||
   this.real!==real)){
   this.hideFacing=hideFacing;this.real=real;
   this.drawStrokes(arena,material);
   // The raised edges belong to the side view.
   if(!real){
    this.drawRims(arena,material);
    for(const [side,shown] of this.sides.entries())if(shown)shown.group.visible=side===view;
   }
  }
  this.course=arena;this.view=view;this.revision=revision;
  for(const {mesh,owner} of this.layers.values())mesh.material=material(owner);
  behindInk[0].color.set(playerInk.top);
  for(const child of this.sides[view]?.group.children??[])(child as T.Mesh).material=edgePaint(material)(child.userData.owner);
 }
}
