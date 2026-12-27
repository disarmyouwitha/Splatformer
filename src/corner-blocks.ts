// Block-built Four Corners: a voxel drawing that converts to and from the game's own course format.
import type {Course,Platform} from './maps.ts';

/** A cell is 2 m wide and deep, 1 m tall. Cell (i,j,k) is centred on x=2i, z=2k with its top at y=j+1. */
export const CELL_WIDE=2;
export const LIMIT={side:30,low:-6,high:40,platforms:120};
export const BLOCKS={
 stone:{label:'Stone',coat:null,thin:0,color:'#8d99a8',help:'blank, takes ink'},
 floor:{label:'Inked floor',coat:'friendly',thin:0,color:'#5f7d8c',help:'starts with your ink on top'},
 wall:{label:'Inked wall',coat:'wall',thin:0,color:'#a9826a',help:'starts with your ink on its sides'},
 hostile:{label:'Enemy ink',coat:'hostile',thin:0,color:'#7952bc',help:'starts with enemy ink on top'},
 steel:{label:'Steel',coat:'sealed',thin:0,color:'#4a5261',help:'never takes ink'},
 glass:{label:'Glass',coat:'glass',thin:0,color:'#65d9ee',help:'see and walk through'},
 ledge:{label:'Ledge',coat:null,thin:.5,color:'#c9a57a',help:'half-height, takes ink'},
 ghost:{label:'Hidden ledge',coat:'invisible',thin:.6,color:'#e59ee8',help:'invisible in game'},
} as const;
export type Block=keyof typeof BLOCKS;
export type Spot=[i:number,j:number,k:number];
/** Spawn and checkpoints name the block they stand on. */
export interface Drawing{cells:Record<string,Block>;spawn:Spot;checkpoints:Spot[]}

export const spotKey=(s:Spot)=>s.join();
export const spotOf=(key:string)=>key.split(',').map(Number) as Spot;

/** Merge same-kind cells into as few boxes as possible; the game allows 120. */
export function boxes(cells:Drawing['cells']){
 const left=new Set(Object.keys(cells));
 const order=[...left].map(spotOf).sort((a,b)=>a[1]-b[1]||a[2]-b[2]||a[0]-b[0]);
 const out:{type:Block;i:number;j:number;k:number;w:number;h:number;d:number}[]=[];
 for(const [i,j,k] of order){
  if(!left.has(spotKey([i,j,k])))continue;
  const type=cells[spotKey([i,j,k])];
  const free=(a:number,b:number,c:number)=>left.has(a+','+b+','+c)&&cells[a+','+b+','+c]===type;
  let w=1,d=1,h=1;
  while(free(i+w,j,k))w++;
  const row=(y:number,z:number)=>Array.from({length:w},(_,n)=>free(i+n,y,z)).every(Boolean);
  while(row(j,k+d))d++;
  if(!BLOCKS[type].thin)while(Array.from({length:d},(_,n)=>row(j+h,k+n)).every(Boolean))h++;
  for(let x=0;x<w;x++)for(let y=0;y<h;y++)for(let z=0;z<d;z++)left.delete((i+x)+','+(j+y)+','+(k+z));
  out.push({type,i,j,k,w,h,d});
 }
 // The game turns the room around its first platform: the broadest of the lowest solids.
 const deck=out.filter(b=>b.type!=='glass'&&b.type!=='ghost').sort((a,b)=>a.j-b.j||b.w*b.d-a.w*a.d)[0];
 if(deck)out.unshift(...out.splice(out.indexOf(deck),1));
 return out;
}

const NAMES=['CHECKPOINT ONE','CHECKPOINT TWO','LAUNCH PAD'];
export function toCourse(drawing:Drawing,name='09 · Four Corners'):Course{
 const platforms=boxes(drawing.cells).map(({type,i,j,k,w,h,d}):Platform=>{
  const {coat,thin}=BLOCKS[type];
  return [CELL_WIDE*i-1,j+(thin?1:h),CELL_WIDE*w,thin||h,coat,null,CELL_WIDE*k+d-1,CELL_WIDE*d];
 });
 const [si,sj,sk]=drawing.spawn;
 return {name,square:true,start:{x:CELL_WIDE*si,y:sj+1,z:CELL_WIDE*sk},platforms,
  puzzles:drawing.checkpoints.map(([i,j],n)=>({x:CELL_WIDE*i,y:j+1,name:`0${n+1} / ${n===drawing.checkpoints.length-1?'LAUNCH PAD':NAMES[n]}`,tip:'Paint a way up, and turn the room to find it.'})),
  enemies:[]};
}

/** Returns nothing when a course was not built from blocks, rather than distorting it. */
export function fromCourse(course:Course):Drawing|undefined{
 const cells:Drawing['cells']={};
 const whole=(n:number)=>Math.abs(n-Math.round(n))<1e-6;
 for(const [left,top,width,height,coat,,z,depth] of course.platforms){
  if(z==null||depth==null)return;
  const type=(Object.keys(BLOCKS) as Block[]).find(t=>BLOCKS[t].coat===(coat??null)&&
   (BLOCKS[t].thin?Math.abs(BLOCKS[t].thin-height)<1e-6:whole(height)));
  const i=(left+1)/CELL_WIDE,w=width/CELL_WIDE,d=depth/CELL_WIDE,k=(z-depth/2+1)/CELL_WIDE;
  if(!type||![i,w,d,k,top].every(whole))return;
  const h=BLOCKS[type].thin?1:Math.round(height);
  for(let x=0;x<w;x++)for(let y=0;y<h;y++)for(let n=0;n<d;n++)cells[spotKey([Math.round(i)+x,Math.round(top)-h+y,Math.round(k)+n])]=type;
 }
 const under=(p:{x:number;y:number},near:number):Spot|undefined=>{
  const found=Object.keys(cells).map(spotOf).filter(([i,j])=>j+1===p.y&&Math.abs(CELL_WIDE*i-p.x)<=1&&!cells[spotKey([i,j+1,0])]);
  return found.sort((a,b)=>Math.abs(CELL_WIDE*a[0]-p.x)-Math.abs(CELL_WIDE*b[0]-p.x)||Math.abs(CELL_WIDE*a[2]-near)-Math.abs(CELL_WIDE*b[2]-near))[0];
 };
 const spawn=under(course.start,course.start.z??0);
 if(!spawn)return;
 const checkpoints:Spot[]=[];
 for(const puzzle of course.puzzles){
  const deck=course.platforms.find(([left,top,width],n)=>n>0&&top===puzzle.y&&puzzle.x>=left&&puzzle.x<=left+width)??course.platforms[0];
  const spot=under(puzzle,deck[6]??0);
  if(spot)checkpoints.push(spot);
 }
 return {cells,spawn,checkpoints};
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
