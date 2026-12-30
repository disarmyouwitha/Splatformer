// Block-built Four Corners: a voxel drawing that converts to and from the game's own course format.
import {CELL_WIDE} from './quarter-turn.ts';
export {CELL_WIDE} from './quarter-turn.ts';
import {roomPlatform} from './room-shape.ts';
import {panelTexture,type Course,type DrainSpawn,type Platform,type Puzzle} from './maps.ts';

/** Cells are 1 m tall. Cube centers use half-integer grid indices so old walls keep their edges. */
export const cellWidth=(drawing:Drawing)=>drawing.blockSize??CELL_WIDE;
export const cellIndex=(world:number,width:number)=>width===1?Math.floor(world)+.5:Math.round(world/width);
/** Snap to a whole 1 m footprint that fits on the selected roof. */
export function cubeRoofCenter(course:Course,index:number,x:number,z:number){
 const deck=roomPlatform(course,index);
 const snap=(n:number,center:number,span:number)=>{
  const low=Math.ceil(center-span/2-.000001)+.5;
  const high=Math.floor(center+span/2+.000001)-.5;
  return low<=high?Math.max(low,Math.min(high,cellIndex(n,1))):undefined;
 };
 const at=snap(x,deck.x,deck.width),depth=snap(z,deck.z,deck.depth);
 if(at!==undefined&&depth!==undefined)return {x:at,z:depth};
}
export const LIMIT={side:40,low:-6,high:40,platforms:120};
export const BLOCKS={
 stone:{label:'Stone',coat:null,thin:0,color:'#8d99a8',help:'blank, takes ink'},
 floor:{label:'Friendly ink',coat:'friendly',thin:0,color:'#5f7d8c',help:'starts with your ink on top and on every open side'},
 wall:{label:'Inked wall',coat:'wall',thin:0,color:'#a9826a',help:'starts with friendly ink on top and patches on exposed sides'},
 hostile:{label:'Enemy ink',coat:'hostile',thin:0,color:'#7952bc',help:'starts with enemy ink on top'},
 steel:{label:'Steel',coat:'sealed',thin:0,color:'#4a5261',help:'never takes ink'},
 glass:{label:'Glass',coat:'glass',thin:0,color:'#65d9ee',help:'see-through and uninkable, with collision in its own lane in Runner grid'},
 ledge:{label:'Ledge',coat:null,thin:.5,color:'#c9a57a',help:'half-height, takes ink'},
 ghost:{label:'Hidden ledge',coat:'invisible',thin:.6,color:'#e59ee8',help:'invisible in game'},
} as const;
export type Block=keyof typeof BLOCKS;
export type Spot=[i:number,j:number,k:number];
/** Spawn and checkpoints name the block they stand on. */
/** A sewer drain, by the block its monsters land on. */
export type Drain={at:Spot;kind:DrainSpawn['kind'];count:number};
export type CellSettings=NonNullable<Platform[8]>;
export interface Drawing{blockSize?:1;cells:Record<string,Block>;settings?:Record<string,CellSettings>;spawn:Spot;checkpoints:Spot[];drains?:Drain[];keep?:Kept}
/** What a course holds besides blocks. The editor shows or ignores it, and saves it back. */
export interface Kept{name:string;floor?:Platform;
 /** Platforms that are off the block grid. They are kept exactly, and only removed whole. */
 fixed?:Platform[];start:Course['start'];puzzles:Puzzle[];enemies:Course['enemies'];
 eggs?:Course['eggs'];crates?:Course['crates'];gate?:Course['gate'];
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
 const deck=out.filter(b=>b.type!=='glass'&&b.type!=='ghost'&&!b.settings?.topOnly).sort((a,b)=>a.j-b.j||b.w*b.d-a.w*a.d)[0];
 if(deck)out.unshift(...out.splice(out.indexOf(deck),1));
 return out;
}

const NAMES=['CHECKPOINT ONE','CHECKPOINT TWO','LAUNCH PAD'];
export function toCourse(drawing:Drawing,name='09 · Four Corners'):Course{
 const kept=drawing.keep,width=cellWidth(drawing);
 const built=boxes(drawing.cells,drawing.settings).map(({type,i,j,k,w,h,d,settings}):Platform=>{
  const {coat,thin}=BLOCKS[type];
  const platform:Platform=[width*(i-.5),j+(thin?1:h),width*w,thin||h,coat,null,width*(k+(d-1)/2),width*d];
  if(settings)platform[8]=settings;
  return platform;
 });
 const platforms=[...(kept?.floor?[kept.floor]:[]),...built,...(kept?.fixed??[])];
 if(!kept?.floor&&kept?.fixed?.length){
  // Keep the room's turning origin on the broadest lowest deck after baking.
  const deck=platforms.filter(p=>p[4]!=='glass'&&p[4]!=='invisible'&&!p[8]?.topOnly)
   .sort((a,b)=>a[1]-a[3]-b[1]+b[3]||b[2]*(b[7]??6)-a[2]*(a[7]??6))[0];
  if(deck)platforms.unshift(...platforms.splice(platforms.indexOf(deck),1));
 }
 const [si,sj,sk]=drawing.spawn;
 // A marker keeps its exact place while it is still on the block it was read from.
 const exact=(x:number,y:number,old?:{x:number;y:number})=>old&&old.y===y&&Math.abs(old.x-x)<=1?old.x:x;
 const enemies=keptEnemies(drawing),props=keptProps(drawing);
 const target=(n:number):Pick<Puzzle,'ink'>=>{
  const at=kept?.targets?.[n];
  if(!at)return {};
  const block=platforms.findIndex(([left,top,width,,coat,,z,depth],i)=>!(i===0&&kept?.floor)&&coat!=='glass'&&
   (at.z===undefined||Math.abs(at.z-(z??0))<=(depth??6)/2)&&
   Math.abs(top-at.y)<1e-6&&at.x>=left&&at.x<=left+width);
  return block<0?{}:{ink:{block,at:Math.round((at.x-platforms[block][0])*1e6)/1e6}};
 };
 return {name:kept?.name??name,square:true,...(drawing.blockSize?{blockSize:drawing.blockSize}:{}),...(kept?.floor?{ghostFloor:true as const}:{}),
  start:{x:drawing.blockSize===1?si:exact(width*si,height(sj),kept?.start),y:height(sj),z:width*sk},platforms,
  puzzles:drawing.checkpoints.map(([i,j,k],n)=>{
   const old=kept?.puzzles[n],guard=old?.guard===undefined?-1:enemies.indexOf(kept!.enemies[old.guard]);
   return {x:drawing.blockSize===1?i:exact(width*i,height(j),old),y:height(j),
    ...(drawing.blockSize===1?{z:k}:old?.z!==undefined?{z:width*k}:{}),
    name:old?.name??`0${n+1} / ${n===drawing.checkpoints.length-1?'LAUNCH PAD':NAMES[n]}`,
    tip:old?.tip??'Paint a way up, and turn the room to find it.',...(old?.stealth?{stealth:true}:{}),...(guard<0?{}:{guard}),...target(n)};
  }),
  enemies,...props,...drainsOf(drawing)};
}
function drainsOf(drawing:Drawing):Pick<Course,'drains'>{
 const width=cellWidth(drawing);
 const drains=keptDrains(drawing).map(({at:[i,j,k],kind,count}):DrainSpawn=>({x:width*i,y:height(j),z:width*k,kind,count}));
 return drains.length?{drains}:{};
}
/** The drains that still have a clear block under them. */
export const keptDrains=(drawing:Drawing)=>(drawing.drains??[]).filter(({at})=>landing(drawing,at));
/** Whether monsters can land here: the top of an exact platform, or a block with nothing on it. */
export function landing(drawing:Drawing,[i,j,k]:Spot){
 const type=drawing.cells[spotKey([i,j,k])];
 if(type)return type!=='glass'&&!drawing.cells[spotKey([i,j+1,k])];
 const width=cellWidth(drawing);
 if(width===1&&Object.keys(drawing.cells).some(key=>{
  const [x,y,z]=spotOf(key);
  return j===y&&Math.abs(i-x)<=.5&&Math.abs(k-z)<=.5&&
   drawing.cells[key]!=='glass'&&!drawing.cells[spotKey([x,y+1,z])];
 }))return true;
 return !!drawing.keep?.fixed?.some(([left,top,width,,coat,,z,depth])=>coat!=='glass'&&Math.abs(top-height(j))<1e-6&&
  cellWidth(drawing)*i>=left&&cellWidth(drawing)*i<=left+width&&Math.abs(cellWidth(drawing)*k-(z??0))<=(depth??6)/2);
}

/** The course's monsters that still have a block to stand on. */
export function keptEnemies(drawing:Drawing){
 return (drawing.keep?.enemies??[]).filter(spot=>standing(drawing,spot));
}
export const standing=(drawing:Drawing,
 {x,y,z}:{x:number;y:number;z?:number})=>pieceUnder(drawing,x,y,z)||Object.keys(drawing.cells).some(key=>{
 const [i,j,k]=spotOf(key),width=cellWidth(drawing);
 return j+1===y&&Math.abs(width*i-x)<=width/2&&(z===undefined||Math.abs(width*k-z)<=width/2);
});
/** The eggs, crates and locked door that still have a block. A door goes when its key does. */
export function keptProps(drawing:Drawing):Pick<Course,'eggs'|'crates'|'gate'>{
 const {eggs,crates,gate}=drawing.keep??{};
 const left=<P extends {x:number;y:number}>(spots?:P[])=>spots?.filter(spot=>standing(drawing,spot))??[];
 const boxes=left(crates),shells=left(eggs);
 return {...(shells.length?{eggs:shells}:{}),...(boxes.length?{crates:boxes}:{}),
  ...(gate&&standing(drawing,gate)&&boxes.some(crate=>crate.key)?{gate}:{})};
}

// The top of a marker's block, without the rounding error of adding one back.
const height=(j:number)=>Math.round((j+1)*1e6)/1e6;
const pieceUnder=(drawing:Drawing,x:number,y:number,z?:number)=>!!drawing.keep?.fixed?.some(([left,top,width,,,,middle,depth])=>
 Math.abs(top-y)<1e-6&&x>=left-1e-6&&x<=left+width+1e-6&&(z===undefined||Math.abs(z-(middle??0))<=(depth??6)/2));
/** Whether a spawn or checkpoint still has something to stand on. */
export const supported=(drawing:Drawing,spot:Spot)=>!!drawing.cells[spotKey(spot)]||standing(drawing,{x:cellWidth(drawing)*spot[0],y:height(spot[1]),z:cellWidth(drawing)*spot[2]});

/** Returns nothing when a course was not built from blocks, rather than distorting it. */
export function cellsInBox(drawing:Drawing,box:Platform){
 const [left,top,width,height,,,mid,depth]=box;
 return Object.keys(drawing.cells).filter(key=>{
  const [i,j,k]=spotOf(key),unit=cellWidth(drawing),x=i*unit,y=j+1,z=k*unit;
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
  if(on(spot[0]*cellWidth(drawing),spot[1]+1,spot[2]*cellWidth(drawing)))spot[1]=top-1;
 }
 const keep=drawing.keep;
 if(keep)for(const item of [keep.start,...keep.puzzles,...keep.enemies,...(keep.eggs??[]),...(keep.crates??[]),keep.gate,...(keep.targets??[])]){
  if(item&&on(item.x,item.y,'z' in item?item.z:undefined))item.y=top;
 }
 for(const piece of selected)removeSurface(drawing,piece);
 if(!expand(box,drawing.cells,drawing.settings??={},cellWidth(drawing))){
  const data=drawing.keep??={name:toCourse(drawing).name,start:{x:drawing.spawn[0]*cellWidth(drawing),y:drawing.spawn[1]+1},puzzles:[],enemies:[]};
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
  if(onRoof(spot[0]*cellWidth(drawing),height(spot[1]),spot[2]*cellWidth(drawing)))spot[1]+=meters;
 }
 const keep=drawing.keep;
 if(keep)for(const item of [keep.start,...keep.puzzles,...keep.enemies,...keep.eggs??[],...keep.crates??[],keep.gate,...keep.targets??[]]){
  if(item&&onRoof(item.x,item.y,'z' in item?item.z:undefined))item.y+=meters;
 }
}

/** Convert a whole surface to grid cells, expanding its footprint to whole cells if needed. */
export function snapSurfaceToBlocks(drawing:Drawing,box:Platform){
 const fixed=drawing.keep?.fixed,index=fixed?.indexOf(box)??-1;
 if(!fixed||index<0)return;
 const unit=cellWidth(drawing),offset=unit===1?0:1;
 const down=(n:number)=>Math.floor((n+offset+1e-6)/unit)*unit-offset;
 const up=(n:number)=>Math.ceil((n+offset-1e-6)/unit)*unit-offset;
 const [x,y,w,h,coat,,z,depth]=box,span=depth??6,mid=z??0;
 const left=down(x),right=up(x+w),back=down(mid-span/2),front=up(mid+span/2);
 const thin=Object.values(BLOCKS).some(type=>type.coat===(coat??null)&&Math.abs(type.thin-h)<1e-6);
 const next:Platform=[left,Math.round(y),right-left,thin?h:Math.max(1,Math.round(h)),coat,null,(back+front)/2,front-back,
  {...box[8],baked:true,building:box[8]?.building??nextBuildingId(drawing)}];
 if(next[2]>150||next[3]>100||next[7]!>150||!expand(next,drawing.cells,drawing.settings??={},unit))return;
 shiftRoofMarkers(drawing,box,next[1]-y);
 fixed.splice(index,1);
 return next;
}

/** Move one face by whole grid steps, keeping its opposite face fixed. */
export function resizedSurface(box:Platform,axis:0|1|2,face:-1|1,steps:number,unit:number){
 const next:Platform=[...box];
 const increment=axis===1?1:unit;
 const size=[box[2],box[3],box[7]??6][axis];
 const removable=Math.max(0,Math.ceil(size/increment-1e-6)-1);
 const change=Math.max(-removable,steps)*increment;
 if(!change)return;
 if(axis===0){if(face<0)next[0]-=change;next[2]+=change;}
 else if(axis===1){if(face>0)next[1]+=change;next[3]+=change;}
 else{next[6]=(box[6]??0)+face*change/2;next[7]=size+change;}
 return next;
}

export function resizeSurface(drawing:Drawing,box:Platform,axis:0|1|2,face:-1|1,steps:number){
 if(!Number.isInteger(steps)||!steps)return;
 if(steps>0)return extrudeSurface(drawing,box,axis,steps*face);
 const next=resizedSurface(box,axis,face,steps,cellWidth(drawing));
 if(!next)return;
 const fixed=drawing.keep?.fixed,index=fixed?.indexOf(box)??-1;
 if(fixed&&index>=0){
  shiftRoofMarkers(drawing,box,next[1]-box[1]);
  if(expand(next,drawing.cells,drawing.settings??={},cellWidth(drawing)))fixed.splice(index,1);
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
 const extension=steps*(axis===1?1:cellWidth(drawing));
 const next=resizedSurface(box,axis,face,Math.abs(steps),cellWidth(drawing));
 if(!next)return;
 const [x,y,w,h,,,z,d]=next,span=d??6;
 const bound=(LIMIT.side+.5)*CELL_WIDE;
 if(x< -bound||x+w>bound||Math.abs(z??0)+span/2>bound||y-h<LIMIT.low||y>LIMIT.high+1||
  w>150||h>100||span>150)return;
 const course=toCourse(drawing);
 if(course.platforms.some((other,i)=>other!==box&&!(i===0&&course.ghostFloor)&&blocksPlacement(next,other)))return;
 next[8]={...box[8],baked:true};
 if(axis===1&&extension>0)shiftRoofMarkers(drawing,box,extension);
 if(expand(next,drawing.cells,drawing.settings??={},cellWidth(drawing)))fixed.splice(index,1);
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
 const width=cellWidth(drawing),cells=keys.map(spotOf);
 const edge=cells.reduce((n,spot)=>steps>0?Math.max(n,spot[axis]):Math.min(n,spot[axis]),cells[0][axis]);
 const added:string[]=[];
 for(const spot of cells){
  if(spot[axis]!==edge)continue;
  for(let n=1;n<=Math.abs(steps);n++){
   const next:Spot=[...spot];
   next[axis]+=Math.sign(steps)*n;
   const [i,j,k]=next,key=spotKey(next);
   if(Math.abs(i*width)>LIMIT.side*CELL_WIDE||Math.abs(k*width)>LIMIT.side*CELL_WIDE||j<LIMIT.low||j>LIMIT.high||
    drawing.cells[key]||drawing.keep?.fixed?.some(([x,y,w,h,,,z,d])=>
     (i+.5)*width>x&&(i-.5)*width<x+w&&j+1>y-h&&j+1-blockHeight(type)<y&&
     Math.abs(k*width-(z??0))<((d??6)+width)/2))return;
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

/** Move the whole footprint. Fractional elevations use the exact platform format. */
export function moveSurface(drawing:Drawing,box:Platform,top:number,name:string,dx=0,dz=0){
 return moveSurfaces(drawing,[box],top-box[1],name,dx,dz)[0];
}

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
  if(on(spot[0]*cellWidth(drawing),spot[1]+1,spot[2]*cellWidth(drawing))){
   spot[0]+=dx/cellWidth(drawing);
   spot[1]=Math.round((spot[1]+dy)*1e6)/1e6;
   spot[2]+=dz/cellWidth(drawing);
  }
 }
 for(const item of [keep.start,...keep.puzzles,...keep.enemies,...(keep.eggs??[]),...(keep.crates??[]),keep.gate,...(keep.targets??[])]){
  if(item&&on(item.x,item.y,'z' in item?item.z:undefined)){
   item.x+=dx;
   item.y=Math.round((item.y+dy)*1e6)/1e6;
   if('z' in item&&item.z!==undefined)item.z+=dz;
  }
 }
 for(const box of selected)removeSurface(drawing,box);
 for(const next of moved){
  if(!expand(next,drawing.cells,drawing.settings??={},cellWidth(drawing))) (keep.fixed??=[]).push(next);
 }
 return moved;
}

function expand(platform:Platform,cells:Drawing['cells'],settings:Record<string,CellSettings>,unit:number){
 const whole=(n:number)=>Math.abs(n-Math.round(n))<1e-6;
 const [left,top,width,height,coat,,z,depth]=platform;
 if(z==null||depth==null){return false;}
 const type=(Object.keys(BLOCKS) as Block[]).find(t=>BLOCKS[t].coat===(coat??null)&&
  (BLOCKS[t].thin?Math.abs(BLOCKS[t].thin-height)<1e-6:whole(height)));
 const i=left/unit+.5,w=width/unit,d=depth/unit,k=(z-depth/2)/unit+.5;
 const offset=unit===1?.5:0;
 if(!type||![i-offset,w,d,k-offset,top].every(whole)){
  return false;
 }
 const h=BLOCKS[type].thin?1:Math.round(height);
 const keys:string[]=[];
 for(let x=0;x<w;x++)for(let y=0;y<h;y++)for(let n=0;n<d;n++){
  const key=spotKey([Math.round(i-offset)+offset+x,Math.round(top)-h+y,Math.round(k-offset)+offset+n]);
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
 if(kept?.fixed)kept.fixed=kept.fixed.filter(p=>!p[8]?.baked||!expand(p,drawing.cells,drawing.settings??={},cellWidth(drawing)));
}

export function fromCourse(course:Course,width=course.blockSize??CELL_WIDE,converting=false):Drawing|undefined{
 const cells:Drawing['cells']={},settings:Record<string,CellSettings>={};
 const floor=course.ghostFloor?course.platforms[0]:undefined,fixed:Platform[]=[];
 for(const platform of course.platforms.slice(floor?1:0)){
  if(expand(platform,cells,settings,width))continue;
  if(!converting&&width!==1&&!floor&&!platform[8])return;
  if(converting&&!platform[8]){const exact:Platform=[...platform];exact[8]={baked:true};fixed.push(exact);}
  else fixed.push(platform);
 }
 const under=(p:{x:number;y:number},near:number):Spot|undefined=>{
  const found=Object.keys(cells).map(spotOf).filter(([i,j,k])=>j+1===p.y&&Math.abs(width*i-p.x)<=width/2&&
   (width!==1||Math.abs(width*k-near)<=width/2)&&!cells[spotKey([i,j+1,k])]);
  const exactPiece=fixed.some(([left,top,width,,,,z,depth])=>top===p.y&&p.x>=left&&p.x<=left+width&&Math.abs(near-(z??0))<=(depth??6)/2);
  if(exactPiece||(width===1||converting)&&found.some(([, ,k])=>Math.abs(width*k-near)<=width/2))return [p.x/width,p.y-1,near/width];
  return found.sort((a,
   b)=>Math.abs(width*a[0]-p.x)-Math.abs(width*b[0]-p.x)||Math.abs(width*a[2]-near)-Math.abs(width*b[2]-near))[0];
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
 const {name,start,puzzles,enemies,eggs,crates,gate}=course;
 const targets=puzzles.map(({ink})=>{
  const deck=ink&&course.platforms[ink.block];
  return deck?{x:deck[0]+ink.at,y:deck[1],...(deck[6]==null?{}:{z:deck[6]})}:null;
 });
 const drains=course.drains?.map(({x,y,z,kind,count}):Drain=>({at:[x/width,y-1,z/width],kind,count}));
 return {...(width===1&&{blockSize:1 as const}),cells,settings,spawn,checkpoints,...(drains&&{drains}),keep:{name,floor,fixed,start,puzzles,enemies,
  ...(eggs&&{eggs}),...(crates&&{crates}),...(gate&&{gate}),...(targets.some(Boolean)&&{targets})}};
}

/** Four Corners rebuilt in blocks. Tower centres are 12 m out (i or k of -6 or 6). */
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
 return {cells,spawn:[0,-1,6],checkpoints:[[-6,7,6],[-6,8,-6],[6,10,-6]]};
}

/** Glass and other thin blocks fill only part of their cell. */
export const blockHeight=(type:Block)=>BLOCKS[type].thin||1;
