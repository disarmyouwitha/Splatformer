// Block-built Four Corners: a voxel drawing that converts to and from the game's own course format.
import {roomPlatform} from './room-shape.ts';
import {gatesOf,panelTexture,unsupporting,type Course,type DrainSpawn,type GateSpawn,type Platform,type Puzzle} from './maps.ts';

/** Cells are 1 m cubes. A spot names its middle, so walls lie on whole meters. */
export const cellIndex=(world:number)=>Math.floor(world)+.5;
/** Snap to a whole 1 m footprint that fits on the selected roof. */
export function cubeRoofCenter(course:Course,index:number,x:number,z:number){
 const deck=roomPlatform(course,index);
 const snap=(n:number,center:number,span:number)=>{
  const low=Math.ceil(center-span/2-.000001)+.5;
  const high=Math.floor(center+span/2+.000001)-.5;
  return low<=high?Math.max(low,Math.min(high,cellIndex(n))):undefined;
 };
 const at=snap(x,deck.x,deck.width),depth=snap(z,deck.z,deck.depth);
 if(at!==undefined&&depth!==undefined)return {x:at,z:depth};
}
export const LIMIT={side:80,low:-6,high:40,platforms:120};
/** The types a block can have. */
export const BLOCKS={
 stone:{label:'Plain',coat:null,thin:0,color:'#8d99a8',help:'Solid, and takes ink.'},
 floor:{label:'Friendly ink',coat:'friendly',thin:0,color:'#5f7d8c',help:'Starts with your ink on top and on every open side.'},
 wall:{label:'Inked wall',coat:'wall',thin:0,color:'#a9826a',help:'Starts with your ink on top, and patches on its open sides.'},
 hostile:{label:'Enemy ink',coat:'hostile',thin:0,color:'#7952bc',help:'Starts with enemy ink on top.'},
 steel:{label:'Steel',coat:'sealed',thin:0,color:'#4a5261',help:'Never takes ink.'},
 glass:{label:'Glass',coat:'glass',thin:0,color:'#65d9ee',help:'See-through, takes no ink, and only stops what is in its own lane.'},
 background:{label:'Background',coat:'background',thin:0,color:'#4f6f86',help:'Only a picture. Nothing touches it, from any side.'},
 ledge:{label:'Ledge (half height)',coat:null,thin:.5,color:'#c9a57a',help:'Half as tall as a block, and takes ink.'},
 ghost:{label:'Hidden ledge',coat:'invisible',thin:.6,color:'#e59ee8',help:'Solid, but invisible in the game.'},
} as const;
export type Block=keyof typeof BLOCKS;
export type Spot=[i:number,j:number,k:number];
/** Spawn and checkpoints name the block they stand on. */
/** A sewer drain, by the block its monsters land on. */
export type Drain={at:Spot;kind:DrainSpawn['kind'];count:number};
export type CellSettings=NonNullable<Platform[8]>;
/** `blockSize` marks a drawing in 1 m cells. Drafts from before that was the only size have none. See `upgradeDraft`. */
export interface Drawing{blockSize:1;cells:Record<string,Block>;settings?:Record<string,CellSettings>;spawn:Spot;checkpoints:Spot[];drains?:Drain[];keep?:Kept}
/** What a course holds besides blocks. The editor shows or ignores it, and saves it back. */
export interface Kept{name:string;floor?:Platform;
 /** Platforms that are off the block grid. They are kept exactly, and only removed whole. */
 fixed?:Platform[];start:Course['start'];puzzles:Puzzle[];enemies:Course['enemies'];
 eggs?:Course['eggs'];crates?:Course['crates'];gates?:Course['gates'];
 /** Where each checkpoint's bomb target is painted, by checkpoint. */
 targets?:({x:number;y:number;z?:number}|null)[]}

export const spotKey=(s:Spot)=>s.join();
export const spotOf=(key:string)=>key.split(',').map(Number) as Spot;

function boxAttributes(options?:CellSettings){
 if(options?.panelIndex===undefined&&!options?.building&&!options?.topOnly&&!options?.uninkableFaces?.length)return;
 return JSON.stringify([options.building,options.panelIndex,!!options.topOnly,[...options.uninkableFaces??[]].sort()]);
}

/** Merge same-kind cells into as few boxes as possible; the game allows 120. */
export function boxes(cells:Drawing['cells'],settings:Drawing['settings']={}){
 // The baked flag records edit history. Only gameplay settings and deliberate boundaries split a box.
 const attributes=new Map(Object.keys(settings).map(key=>{
  const options=settings[key];
  return [key,boxAttributes(options)];
 }));
 const left=new Set(Object.keys(cells));
 const order=[...left].map(spotOf).sort((a,b)=>a[1]-b[1]||a[2]-b[2]||a[0]-b[0]);
 const out:{type:Block;settings?:CellSettings;i:number;j:number;k:number;w:number;h:number;d:number}[]=[];
 for(const [i,j,k] of order){
  if(!left.has(spotKey([i,j,k])))continue;
  const key=spotKey([i,j,k]),type=cells[key];
  const free=(a:number,b:number,c:number)=>{
   const neighbor=spotKey([a,b,c]);
   return left.has(neighbor)&&cells[neighbor]===type&&attributes.get(neighbor)===attributes.get(key);
  };
  let w=1,d=1,h=1;
  while(free(i+w,j,k))w++;
  const row=(y:number,z:number)=>Array.from({length:w},(_,n)=>free(i+n,y,z)).every(Boolean);
  while(row(j,k+d))d++;
  if(!BLOCKS[type].thin)while(Array.from({length:d},(_,n)=>row(j+h,k+n)).every(Boolean))h++;
  for(let x=0;x<w;x++)for(let y=0;y<h;y++)for(let z=0;z<d;z++)left.delete((i+x)+','+(j+y)+','+(k+z));
  const options=settings[key];
  out.push({type,i,j,k,w,h,d,settings:boxAttributes(options)?options:undefined});
 }
 // The game turns the room around its first platform: the broadest of the lowest solids.
 const deck=out.filter(b=>!unsupporting(BLOCKS[b.type].coat)&&b.type!=='ghost'&&!b.settings?.topOnly).sort((a,b)=>a.j-b.j||b.w*b.d-a.w*a.d)[0];
 if(deck)out.unshift(...out.splice(out.indexOf(deck),1));
 return out;
}

const NAMES=['CHECKPOINT ONE','CHECKPOINT TWO','LAUNCH PAD'];
export function toCourse(drawing:Drawing,name='09 · Four Corners'):Course{
 const kept=drawing.keep;
 const built=boxes(drawing.cells,drawing.settings).map(({type,i,j,k,w,h,d,settings}):Platform=>{
  const {coat,thin}=BLOCKS[type];
  const platform:Platform=[i-.5,j+(thin?1:h),w,thin||h,coat,null,k+(d-1)/2,d];
  if(settings)platform[8]=settings;
  return platform;
 });
 const platforms=[...(kept?.floor?[kept.floor]:[]),...built,...(kept?.fixed??[])];
 if(!kept?.floor&&kept?.fixed?.length){
  // Keep the room's turning origin on the broadest lowest deck after baking.
  const deck=platforms.filter(p=>!unsupporting(p[4])&&p[4]!=='invisible'&&!p[8]?.topOnly)
   .sort((a,b)=>a[1]-a[3]-b[1]+b[3]||b[2]*(b[7]??6)-a[2]*(a[7]??6))[0];
  if(deck)platforms.unshift(...platforms.splice(platforms.indexOf(deck),1));
 }
 const [si,sj,sk]=drawing.spawn;
 const enemies=keptEnemies(drawing),props=keptProps(drawing);
 const target=(n:number):Pick<Puzzle,'ink'>=>{
  const at=kept?.targets?.[n];
  if(!at)return {};
  const block=platforms.findIndex(([left,top,width,,coat,,z,depth],i)=>!(i===0&&kept?.floor)&&!unsupporting(coat)&&
   (at.z===undefined||Math.abs(at.z-(z??0))<=(depth??6)/2)&&
   Math.abs(top-at.y)<1e-6&&at.x>=left&&at.x<=left+width);
  return block<0?{}:{ink:{block,at:Math.round((at.x-platforms[block][0])*1e6)/1e6}};
 };
 return {name:kept?.name??name,square:true,...(kept?.floor?{ghostFloor:true as const}:{}),
  start:{x:si,y:height(sj),z:sk},platforms,
  puzzles:drawing.checkpoints.map(([i,j,k],n)=>{
   const old=kept?.puzzles[n],guard=old?.guard===undefined?-1:enemies.indexOf(kept!.enemies[old.guard]);
   return {x:i,y:height(j),z:k,
    name:old?.name??`0${n+1} / ${n===drawing.checkpoints.length-1?'LAUNCH PAD':NAMES[n]??'CHECKPOINT '+(n+1)}`,
    tip:old?.tip??'Paint a way up, and turn the room to find it.',...(old?.stealth?{stealth:true}:{}),...(guard<0?{}:{guard}),...target(n)};
  }),
  enemies,...props,...drainsOf(drawing)};
}
/** Takes a checkpoint away. Its name, tip and bomb target go with it, and the ones after it keep theirs. */
export function removeCheckpoint(drawing:Drawing,index:number){
 drawing.checkpoints.splice(index,1);
 const {keep}=drawing;
 if(!keep)return;
 keep.puzzles=keep.puzzles.filter((_,i)=>i!==index);
 if(keep.targets)keep.targets=keep.targets.filter((_,i)=>i!==index);
}
function drainsOf(drawing:Drawing):Pick<Course,'drains'>{
 const drains=keptDrains(drawing).map(({at:[i,j,k],kind,count}):DrainSpawn=>({x:i,y:height(j),z:k,kind,count}));
 return drains.length?{drains}:{};
}
/** The drains that still have a clear block under them. */
export const keptDrains=(drawing:Drawing)=>(drawing.drains??[]).filter(({at})=>landing(drawing,at));
/** Whether monsters can land here: the top of an exact platform, or a block with nothing on it. */
export function landing(drawing:Drawing,[i,j,k]:Spot){
 const type=drawing.cells[spotKey([i,j,k])];
 if(type)return !unsupporting(BLOCKS[type].coat)&&!drawing.cells[spotKey([i,j+1,k])];
 if(Object.keys(drawing.cells).some(key=>{
  const [x,y,z]=spotOf(key);
  return j===y&&Math.abs(i-x)<=.5&&Math.abs(k-z)<=.5&&
   !unsupporting(BLOCKS[drawing.cells[key]].coat)&&!drawing.cells[spotKey([x,y+1,z])];
 }))return true;
 return !!drawing.keep?.fixed?.some(([left,top,width,,coat,,z,depth])=>!unsupporting(coat)&&Math.abs(top-height(j))<1e-6&&
  i>=left&&i<=left+width&&Math.abs(k-(z??0))<=(depth??6)/2);
}

/** The course's monsters that still have a block to stand on. */
export function keptEnemies(drawing:Drawing){
 return (drawing.keep?.enemies??[]).filter(spot=>standing(drawing,spot));
}
export const standing=(drawing:Drawing,
 {x,y,z}:{x:number;y:number;z?:number})=>pieceUnder(drawing,x,y,z)||Object.keys(drawing.cells).some(key=>{
 const [i,j,k]=spotOf(key);
 return j+1===y&&!unsupporting(BLOCKS[drawing.cells[key]].coat)&&Math.abs(i-x)<=.5&&(z===undefined||Math.abs(k-z)<=.5);
});
/** The eggs, crates and locked doors that still have a block. */
export function keptProps(drawing:Drawing):Pick<Course,'eggs'|'crates'|'gates'>{
 const {eggs,crates,gates}=drawing.keep??{};
 const left=<P extends {x:number;y:number}>(spots?:P[])=>spots?.filter(spot=>standing(drawing,spot))??[];
 const boxes=left(crates),shells=left(eggs),doors=left(gates);
 return {...(shells.length?{eggs:shells}:{}),...(boxes.length?{crates:boxes}:{}),
  ...(doors.length?{gates:doors}:{})};
}

// The top of a marker's block, without the rounding error of adding one back.
const height=(j:number)=>Math.round((j+1)*1e6)/1e6;
const pieceUnder=(drawing:Drawing,x:number,y:number,z?:number)=>!!drawing.keep?.fixed?.some(([left,top,width,,coat,,middle,depth])=>
 !unsupporting(coat)&&Math.abs(top-y)<1e-6&&x>=left-1e-6&&x<=left+width+1e-6&&(z===undefined||Math.abs(z-(middle??0))<=(depth??6)/2));
/** Whether a spawn or checkpoint still has something to stand on. */
export const supported=(drawing:Drawing,spot:Spot)=>standing(drawing,{x:spot[0],y:height(spot[1]),z:spot[2]});

/** Returns nothing when a course was not built from blocks, rather than distorting it. */
export function cellsInBox(drawing:Drawing,box:Platform){
 const [left,top,width,height,,,mid,depth]=box;
 return Object.keys(drawing.cells).filter(key=>{
  const [x,j,z]=spotOf(key),y=j+1;
  return x>left&&x<left+width&&y<=top&&y>top-height&&Math.abs(z-(mid??0))<(depth??6)/2;
 });
}

export function removeSurface(drawing:Drawing,box:Platform){
 const fixed=drawing.keep?.fixed;
 const index=fixed?.indexOf(box)??-1;
 if(fixed&&index>=0){fixed.splice(index,1);return;}
 for(const key of cellsInBox(drawing,box)){
  delete drawing.cells[key];
  if(drawing.settings)delete drawing.settings[key];
 }
}

/** Whether shapes can take a type. Thin ones only fit a single layer. */
export const canRetype=(boxes:readonly Platform[],type:Block)=>!BLOCKS[type].thin||boxes.every(box=>box[3]<=1);
/** The type of a shape. */
export function typeOf([,,,height,coat]:Platform):Block{
 const same=(Object.keys(BLOCKS) as Block[]).filter(type=>BLOCKS[type].coat===(coat??null));
 return same.find(type=>BLOCKS[type].thin===height)??same.find(type=>!BLOCKS[type].thin)??same[0]??'stone';
}
/** Gives shapes another type, and returns them. Those that now match a neighbor may have joined it. */
export function retype(drawing:Drawing,boxes:readonly Platform[],type:Block):Platform[]{
 const {coat,thin}=BLOCKS[type],fixed=drawing.keep?.fixed;
 const spots=boxes.map(box=>{
  const height=thin||(box[3]<1?1:box[3]),index=fixed?.indexOf(box)??-1;
  if(index>=0){
   const next:Platform=[...box];
   next[3]=height;next[4]=coat;fixed![index]=next;
   return next;
  }
  for(const key of cellsInBox(drawing,box))drawing.cells[key]=type;
  return box;
 });
 const shapes=toCourse(drawing).platforms;
 const now=spots.map(([x,top,width,,,,z,depth])=>shapes.find(shape=>typeOf(shape)===type&&shape[1]===top&&
  x>=shape[0]&&x+width<=shape[0]+shape[2]&&Math.abs((z??0)-(shape[6]??0))<=((shape[7]??6)-(depth??6))/2+1e-6));
 return [...new Set(now)].filter(shape=>shape!==undefined);
}

function nextBuildingId(drawing:Drawing){
 const settings=Object.values(drawing.settings??{});
 for(const box of drawing.keep?.fixed??[])if(box[8])settings.push(box[8]);
 return settings.reduce((max,value)=>Math.max(max,value.building??0),0)+1;
}

/** Copy the appearance only. Keep the source and its targets separate and stable. */
export function cloneTexture(drawing:Drawing,source:Platform,targets:Platform[],scenic:boolean){
 const course=toCourse(drawing);
 const index=course.platforms.findIndex(p=>p===source||JSON.stringify(p)===JSON.stringify(source));
 if(index<0||!targets.length)return;
 const texture=panelTexture(source,index,scenic);
 const settings=drawing.settings??={};
 let building=nextBuildingId(drawing);
 return [source,...targets].map(box=>{
  const options={...box[8],panelIndex:texture,building:box[8]?.building??building++};
  if(drawing.keep?.fixed?.includes(box)){
   box[8]=options;
   return box;
  }
  for(const key of cellsInBox(drawing,box))settings[key]=options;
  const copy:Platform=[...box];
  copy[8]=options;
  return copy;
 });
}

/** A fusion is one actual platform, including its single set of outside faces. */
export function planFusion(drawing:Drawing,selected:Platform[]){
 const [first]=selected;
 if(selected.length<2)return {error:'Select at least two objects to combine.'};
 const left=Math.min(...selected.map(p=>p[0]));
 const right=Math.max(...selected.map(p=>p[0]+p[2]));
 const bottom=Math.min(...selected.map(p=>p[1]-p[3]));
 const top=Math.max(...selected.map(p=>p[1]));
 const back=Math.min(...selected.map(p=>(p[6]??0)-(p[7]??6)/2));
 const front=Math.max(...selected.map(p=>(p[6]??0)+(p[7]??6)/2));
 const width=right-left,height=top-bottom,depth=front-back;
 if(width>150||height>100||depth>150)return {error:'The combined object exceeds the level size limit.'};
 const course=toCourse(drawing);
 const occupied=course.platforms.some((p,i)=>{
  if(i===0&&course.ghostFloor||selected.includes(p)||selected.some(box=>JSON.stringify(p)===JSON.stringify(box)))return false;
  return p[0]<right-1e-6&&p[0]+p[2]>left+1e-6&&p[1]>bottom+1e-6&&p[1]-p[3]<top-1e-6&&
   (p[6]??0)+(p[7]??6)/2>back+1e-6&&(p[6]??0)-(p[7]??6)/2<front-1e-6;
 });
 if(occupied)return {error:'Another object occupies this space. Include it in the selection or move it first.'};
 const box:Platform=[left,top,width,height,first[4],null,(front+back)/2,depth,
  {...first[8],baked:true,building:nextBuildingId(drawing)}];
 const volume=selected.reduce((sum,p)=>sum+p[2]*p[3]*(p[7]??6),0);
 const fill=width*height*depth>volume+1e-6;
 const different=selected.some(p=>p[4]!==first[4]||
  boxAttributes({...p[8],building:undefined})!==boxAttributes({...first[8],building:undefined}));
 return {box,fill,different};
}

export function fuseSurfaces(drawing:Drawing,selected:Platform[],box:Platform){
 const [left,top,width,height,,,z,depth]=box;
 const on=(x:number,y:number,at?:number)=>x>=left&&x<=left+width&&y>top-height&&y<top&&
  (at===undefined||Math.abs(at-(z??0))<=(depth??6)/2);
 // Markers on a lower piece move to the new roof when the seam disappears.
 for(const spot of [drawing.spawn,...drawing.checkpoints,...(drawing.drains??[]).map(d=>d.at)]){
  if(on(spot[0],spot[1]+1,spot[2]))spot[1]=top-1;
 }
 const keep=drawing.keep;
 if(keep)for(const item of [keep.start,...keep.puzzles,...keep.enemies,...(keep.eggs??[]),...(keep.crates??[]),...(keep.gates??[]),...(keep.targets??[])]){
  if(item&&on(item.x,item.y,'z' in item?item.z:undefined))item.y=top;
 }
 for(const piece of selected)removeSurface(drawing,piece);
 if(!expand(box,drawing.cells,drawing.settings??={})){
  const data=drawing.keep??={name:toCourse(drawing).name,start:{x:drawing.spawn[0],y:drawing.spawn[1]+1},puzzles:[],enemies:[]};
  (data.fixed??=[]).push(box);
 }
 return box;
}

/** Keep an explicit boundary around each separate object. */
export function separateSurfaces(drawing:Drawing,selected:Platform[]){
 const settings=drawing.settings??={};
 let id=nextBuildingId(drawing);
 const ids=new Set<number>();
 for(const box of selected){
  ids.add(id);
  if(drawing.keep?.fixed?.includes(box))box[8]={...box[8],building:id};
  else for(const key of cellsInBox(drawing,box))settings[key]={...settings[key],building:id};
  id++;
 }
 return toCourse(drawing).platforms.filter(box=>ids.has(box[8]?.building??0));
}

function blocksPlacement([left,top,width,h,,,z,depth,settings]:Platform,[x,y,w,thick,,,mid,span,other]:Platform){
 // A protruding solid ledge can intersect a taller top-only building.
 const inset=settings?.topOnly?!other?.topOnly&&top>y+1e-6:other?.topOnly&&y>top+1e-6;
 return !inset&&x<left+width-1e-6&&x+w>left+1e-6&&
  Math.abs((z??0)-(mid??0))<((depth??6)+(span??6))/2-1e-6&&y>top-h+1e-6&&y-thick<top-1e-6;
}

function shiftRoofMarkers(drawing:Drawing,box:Platform,meters:number){
 const [left,top,width,,,,z,depth]=box;
 const onRoof=(x:number,y:number,at?:number)=>y===top&&x>=left&&x<=left+width&&
  (at===undefined||Math.abs(at-(z??0))<=(depth??6)/2);
 for(const spot of [drawing.spawn,...drawing.checkpoints,...(drawing.drains??[]).map(d=>d.at)]){
  if(onRoof(spot[0],height(spot[1]),spot[2]))spot[1]+=meters;
 }
 const keep=drawing.keep;
 if(keep)for(const item of [keep.start,...keep.puzzles,...keep.enemies,...keep.eggs??[],...keep.crates??[],...(keep.gates??[]),...keep.targets??[]]){
  if(item&&onRoof(item.x,item.y,'z' in item?item.z:undefined))item.y+=meters;
 }
}

/** Convert a whole surface to grid cells, expanding its footprint to whole cells if needed. */
export function snapSurfaceToBlocks(drawing:Drawing,box:Platform){
 const fixed=drawing.keep?.fixed,index=fixed?.indexOf(box)??-1;
 if(!fixed||index<0)return;
 const down=(n:number)=>Math.floor(n+1e-6);
 const up=(n:number)=>Math.ceil(n-1e-6);
 const [x,y,w,h,coat,,z,depth]=box,span=depth??6,mid=z??0;
 const left=down(x),right=up(x+w),back=down(mid-span/2),front=up(mid+span/2);
 const thin=Object.values(BLOCKS).some(type=>type.coat===(coat??null)&&Math.abs(type.thin-h)<1e-6);
 const next:Platform=[left,Math.round(y),right-left,thin?h:Math.max(1,Math.round(h)),coat,null,(back+front)/2,front-back,
  {...box[8],baked:true,building:box[8]?.building??nextBuildingId(drawing)}];
 if(next[2]>150||next[3]>100||next[7]!>150||!expand(next,drawing.cells,drawing.settings??={}))return;
 shiftRoofMarkers(drawing,box,next[1]-y);
 fixed.splice(index,1);
 return next;
}

/** Move one face by whole grid steps, keeping its opposite face fixed. */
export function resizedSurface(box:Platform,axis:0|1|2,face:-1|1,steps:number){
 const next:Platform=[...box];
 const size=[box[2],box[3],box[7]??6][axis];
 const removable=Math.max(0,Math.ceil(size-1e-6)-1);
 const change=Math.max(-removable,steps);
 if(!change)return;
 if(axis===0){if(face<0)next[0]-=change;next[2]+=change;}
 else if(axis===1){if(face>0)next[1]+=change;next[3]+=change;}
 else{next[6]=(box[6]??0)+face*change/2;next[7]=size+change;}
 return next;
}

export function resizeSurface(drawing:Drawing,box:Platform,axis:0|1|2,face:-1|1,steps:number){
 if(!Number.isInteger(steps)||!steps)return;
 if(steps>0)return extrudeSurface(drawing,box,axis,steps*face);
 const next=resizedSurface(box,axis,face,steps);
 if(!next)return;
 const fixed=drawing.keep?.fixed,index=fixed?.indexOf(box)??-1;
 if(fixed&&index>=0){
  shiftRoofMarkers(drawing,box,next[1]-box[1]);
  if(expand(next,drawing.cells,drawing.settings??={}))fixed.splice(index,1);
  else fixed[index]=next;
  return next;
 }
 const keys=cellsInBox(drawing,box),remaining=new Set(cellsInBox(drawing,next));
 if(!remaining.size||remaining.size===keys.length)return;
 shiftRoofMarkers(drawing,box,next[1]-box[1]);
 const settings=drawing.settings??={};
 const building=box[8]?.building??nextBuildingId(drawing);
 for(const key of keys){
  if(remaining.has(key))settings[key]={...settings[key],building};
  else{delete drawing.cells[key];delete settings[key];}
 }
 return toCourse(drawing).platforms.find(p=>p[8]?.building===building&&cellsInBox(drawing,p).some(key=>remaining.has(key)));
}

function extrudeExact(drawing:Drawing,box:Platform,fixed:Platform[],index:number,axis:0|1|2,steps:number){
 const face=steps>0?1:-1;
 const next=resizedSurface(box,axis,face,Math.abs(steps));
 if(!next)return;
 const [x,y,w,h,,,z,d]=next,span=d??6;
 const bound=LIMIT.side+1;
 if(x< -bound||x+w>bound||Math.abs(z??0)+span/2>bound||y-h<LIMIT.low||y>LIMIT.high+1||
  w>150||h>100||span>150)return;
 const course=toCourse(drawing);
 if(course.platforms.some((other,i)=>other!==box&&!(i===0&&course.ghostFloor)&&blocksPlacement(next,other)))return;
 next[8]={...box[8],baked:true};
 if(axis===1&&steps>0)shiftRoofMarkers(drawing,box,steps);
 if(expand(next,drawing.cells,drawing.settings??={}))fixed.splice(index,1);
 else fixed[index]=next;
 return next;
}

/** Extend a surface by complete layers of its original cells. */
export function extrudeSurface(drawing:Drawing,box:Platform,axis:0|1|2,steps:number){
 if(!Number.isInteger(steps)||!steps)return;
 const fixed=drawing.keep?.fixed,index=fixed?.indexOf(box)??-1;
 if(fixed&&index>=0)return extrudeExact(drawing,box,fixed,index,axis,steps);
 const keys=cellsInBox(drawing,box);
 const type=drawing.cells[keys[0]];
 if(!type||axis===1&&BLOCKS[type].thin)return;
 const cells=keys.map(spotOf);
 const edge=cells.reduce((n,spot)=>steps>0?Math.max(n,spot[axis]):Math.min(n,spot[axis]),cells[0][axis]);
 const added:string[]=[];
 for(const spot of cells){
  if(spot[axis]!==edge)continue;
  for(let n=1;n<=Math.abs(steps);n++){
   const next:Spot=[...spot];
   next[axis]+=Math.sign(steps)*n;
   const [i,j,k]=next,key=spotKey(next);
   if(Math.abs(i)>LIMIT.side||Math.abs(k)>LIMIT.side||j<LIMIT.low||j>LIMIT.high||
    drawing.cells[key]||drawing.keep?.fixed?.some(([x,y,w,h,,,z,d])=>
     i+.5>x&&i-.5<x+w&&j+1>y-h&&j+1-blockHeight(type)<y&&
     Math.abs(k-(z??0))<((d??6)+1)/2))return;
   added.push(key);
  }
 }
 // Give a legacy, automatically baked surface its own identity on first extrusion.
 const settings=drawing.settings??={};
 const building=box[8]?.building??nextBuildingId(drawing);
 const options={...box[8],building};
 for(const key of [...keys,...added]){
  drawing.cells[key]=type;
  settings[key]=options;
 }
 if(axis===1&&steps>0)shiftRoofMarkers(drawing,box,steps);
 return toCourse(drawing).platforms.find(p=>p[8]?.building===building&&cellsInBox(drawing,p).includes(added[0]));
}

/** Adds copies of whole shapes, in the closest free space beside them, above them or in front of or behind them. What stands on
    them is not copied. Returns the copies, or nothing if there is no room. */
export function copySurfaces(drawing:Drawing,source:readonly Platform[],name:string):Platform[]|undefined{
 const course=toCourse(drawing,name),span=(low:number[],high:number[])=>Math.max(...high)-Math.min(...low);
 const back=(p:Platform)=>(p[6]??0)-(p[7]??6)/2,front=(p:Platform)=>(p[6]??0)+(p[7]??6)/2;
 const wide=span(source.map(p=>p[0]),source.map(p=>p[0]+p[2])),deep=span(source.map(back),source.map(front));
 const tall=Math.ceil(span(source.map(p=>p[1]-p[3]),source.map(p=>p[1]))-1e-6),bound=LIMIT.side+1;
 const free=(p:Platform)=>p[0]>=-bound&&p[0]+p[2]<=bound&&back(p)>=-bound&&front(p)<=bound&&p[1]<=LIMIT.high+1&&
  !course.platforms.some((other,i)=>!(i===0&&course.ghostFloor)&&p[0]<other[0]+other[2]-1e-6&&p[0]+p[2]>other[0]+1e-6&&
   back(p)<front(other)-1e-6&&front(p)>back(other)+1e-6&&p[1]>other[1]-other[3]+1e-6&&p[1]-p[3]<other[1]-1e-6);
 const ids=new Map<unknown,number>();
 let id=nextBuildingId(drawing);
 for(const p of source){const key=p[8]?.building??p;if(!ids.has(key))ids.set(key,id++);}
 // On the grid, a copy keeps to it.
 const step=(n:number)=>Math.ceil(n-1e-6);
 for(let n=1;n<=20;n++)for(const [dx,dy,dz] of [[step(wide),0,0],[-step(wide),0,0],[0,0,step(deep)],[0,0,-step(deep)],[0,tall,0]]){
  const copies=source.map((p):Platform=>{
   const next:Platform=[...p];
   next[0]+=dx*n;next[1]=Math.round((p[1]+dy*n)*1e6)/1e6;next[6]=(p[6]??0)+dz*n;next[7]=p[7]??6;
   next[8]={...p[8],baked:true,building:ids.get(p[8]?.building??p)};
   return next;
  });
  if(!copies.every(free))continue;
  const keep=drawing.keep??={name,start:course.start,puzzles:course.puzzles,enemies:[]};
  for(const next of copies)if(!expand(next,drawing.cells,drawing.settings??={}))(keep.fixed??=[]).push(next);
  return copies;
 }
}

/** Move whole footprints. Fractional elevations use the exact platform format. */
export function moveSurfaces(drawing:Drawing,selected:Platform[],dy:number,name:string,dx=0,dz=0){
 const course=toCourse(drawing,name);
 const moved=selected.map((box):Platform=>{
  const next:Platform=[...box];
  next[0]+=dx;
  next[1]=Math.round((box[1]+dy)*1e6)/1e6;
  if(dz)next[6]=(box[6]??0)+dz;
  next[8]={...box[8],baked:true};
  return next;
 });
 const keep=drawing.keep??={name,start:course.start,puzzles:course.puzzles,enemies:[]};
 const on=(x:number,y:number,at?:number)=>selected.some(([left,old,width,,,,z,depth])=>
  Math.abs(y-old)<1e-6&&x>=left&&x<=left+width&&(at===undefined||Math.abs(at-(z??0))<=(depth??6)/2));
 for(const spot of [drawing.spawn,...drawing.checkpoints,...(drawing.drains??[]).map(d=>d.at)]){
  if(on(spot[0],spot[1]+1,spot[2])){
   spot[0]+=dx;
   spot[1]=Math.round((spot[1]+dy)*1e6)/1e6;
   spot[2]+=dz;
  }
 }
 for(const item of [keep.start,...keep.puzzles,...keep.enemies,...(keep.eggs??[]),...(keep.crates??[]),...(keep.gates??[]),...(keep.targets??[])]){
  if(item&&on(item.x,item.y,'z' in item?item.z:undefined)){
   item.x+=dx;
   item.y=Math.round((item.y+dy)*1e6)/1e6;
   if('z' in item&&item.z!==undefined)item.z+=dz;
  }
 }
 for(const box of selected)removeSurface(drawing,box);
 for(const next of moved){
  if(!expand(next,drawing.cells,drawing.settings??={})) (keep.fixed??=[]).push(next);
 }
 return moved;
}

function expand(platform:Platform,cells:Drawing['cells'],settings:Record<string,CellSettings>){
 const whole=(n:number)=>Math.abs(n-Math.round(n))<1e-6;
 const [left,top,width,height,coat,,z,depth]=platform;
 if(z==null||depth==null){return false;}
 const type=(Object.keys(BLOCKS) as Block[]).find(t=>BLOCKS[t].coat===(coat??null)&&
  (BLOCKS[t].thin?Math.abs(BLOCKS[t].thin-height)<1e-6:whole(height)));
 const back=z-depth/2;
 if(!type||![left,width,depth,back,top].every(whole)){
  return false;
 }
 const h=BLOCKS[type].thin?1:Math.round(height);
 const keys:string[]=[];
 for(let x=0;x<width-1e-6;x++)for(let y=0;y<h;y++)for(let n=0;n<depth-1e-6;n++){
  const key=spotKey([Math.round(left)+.5+x,Math.round(top)-h+y,Math.round(back)+.5+n]);
  if(cells[key])return false;
  keys.push(key);
 }
 for(const key of keys){
  cells[key]=type;
  if(platform[8])settings[key]=platform[8];
 }
 return true;
}

// Older drafts stored edited boxes separately from the grid.
export function restoreBlocks(drawing:Drawing){
 const kept=drawing.keep;
 if(kept?.fixed)kept.fixed=kept.fixed.filter(p=>!p[8]?.baked||!expand(p,drawing.cells,drawing.settings??={}));
}

/** Drafts used to count in 2 m cells. Each becomes four 1 m ones, and markers keep the exact place they were saved with. */
export function upgradeDraft(draft:Omit<Drawing,'blockSize'>&{blockSize?:1}):Drawing{
 const old=draft.keep as Kept&{gate?:GateSpawn}|undefined;
 if(old?.gate){old.gates=[old.gate];delete old.gate;}
 if(draft.blockSize===1)return {...draft,blockSize:1};
 const cells:Drawing['cells']={},settings:Record<string,CellSettings>={};
 for(const key of Object.keys(draft.cells)){
  const [i,j,k]=spotOf(key);
  for(const x of [2*i-.5,2*i+.5])for(const z of [2*k-.5,2*k+.5]){
   const at=spotKey([x,j,z]);
   cells[at]=draft.cells[key];
   if(draft.settings?.[key])settings[at]=draft.settings[key];
  }
 }
 const place=([i,j,k]:Spot,old?:{x:number;y:number}):Spot=>
  [old&&old.y===height(j)&&Math.abs(old.x-2*i)<=1?old.x:2*i,j,2*k];
 return {...draft,blockSize:1,cells,settings,spawn:place(draft.spawn,draft.keep?.start),
  checkpoints:draft.checkpoints.map((spot,n)=>place(spot,draft.keep?.puzzles[n])),
  ...(draft.drains&&{drains:draft.drains.map(drain=>({...drain,at:place(drain.at)}))})};
}

export function fromCourse(course:Course):Drawing|undefined{
 const cells:Drawing['cells']={},settings:Record<string,CellSettings>={};
 const floor=course.ghostFloor?course.platforms[0]:undefined;
 // Whatever is off the grid stays an exact piece.
 const fixed=course.platforms.slice(floor?1:0).filter(platform=>!expand(platform,cells,settings));
 const under=({x,y}:{x:number;y:number},near:number):Spot|undefined=>{
  if(fixed.some(([left,top,width,,,,z,depth])=>top===y&&x>=left&&x<=left+width&&Math.abs(near-(z??0))<=(depth??6)/2))return [x,y-1,near];
  const away=Object.keys(cells).map(spotOf).filter(([i,j,k])=>j+1===y&&Math.abs(i-x)<=.5&&!cells[spotKey([i,j+1,k])])
   .map(([, ,k])=>k).sort((a,b)=>Math.abs(a-near)-Math.abs(b-near))[0];
  if(away!==undefined)return [x,y-1,Math.abs(away-near)<=.5?near:away];
 };
 const spawn=under(course.start,course.start.z??0);
 if(!spawn)return;
 const checkpoints:Spot[]=[];
 for(const puzzle of course.puzzles){
  const deck=course.platforms.find(([left,top,width],n)=>n>(floor?0:-1)&&top===puzzle.y&&puzzle.x>=left&&puzzle.x<=left+width)
   ??course.platforms[0];
  const spot=under(puzzle,puzzle.z??deck[6]??0);
  if(spot)checkpoints.push(spot);
 }
 const {name,start,puzzles,enemies,eggs,crates}=course,gates=gatesOf(course);
 const targets=puzzles.map(({ink})=>{
  const deck=ink&&course.platforms[ink.block];
  return deck?{x:deck[0]+ink.at,y:deck[1],...(deck[6]==null?{}:{z:deck[6]})}:null;
 });
 const drains=course.drains?.map(({x,y,z,kind,count}):Drain=>({at:[x,y-1,z],kind,count}));
 return {blockSize:1,cells,settings,spawn,checkpoints,...(drains&&{drains}),keep:{name,floor,fixed,start,puzzles,enemies,
  ...(eggs&&{eggs}),...(crates&&{crates}),...(gates.length&&{gates}),...(targets.some(Boolean)&&{targets})}};
}

/** Four Corners rebuilt in blocks. It is laid out in 2 m steps, with the tower centres 12 m out. */
export function starterDrawing():Drawing{
 const cells:Drawing['cells']={};
 const fill=(type:Block,i0:number,i1:number,j0:number,j1:number,k0:number,k1:number)=>{
  for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++)for(let k=k0;k<=k1;k++)cells[spotKey([i,j,k])]=type;
 };
 fill('floor',-7,7,-1,-1,-7,7);
 fill('stone',-7,-5,0,7,5,7);    // near left
 fill('stone',-7,-5,0,8,-7,-5);  // far left
 fill('stone',5,7,0,10,-7,-5);   // far right
 fill('wall',5,7,0,6,5,7);       // near right, ready to swim for practice
 fill('ledge',-2,-1,0,0,6,6);
 fill('ledge',-4,-3,1,1,6,6);
 fill('steel',0,1,0,2,-7,-7);
 return upgradeDraft({cells,spawn:[0,-1,6],checkpoints:[[-6,7,6],[-6,8,-6],[6,10,-6]]});
}

/** Glass and other thin blocks fill only part of their cell. */
export const blockHeight=(type:Block)=>BLOCKS[type].thin||1;
