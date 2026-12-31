// Repeated footprints keep their newest impression. For different footprints,
// only discard a stroke when same-color ink covers its shape and contact ranges.
import {fanReach,strokeFans,type Fan} from './ink-stroke.ts';
import {isFlat,stampIn,stampPoint,type InkStamp,type Solid} from './ink-stamp.ts';
import {quarterTurn} from './quarter-turn.ts';

type Range=[number,number];
type Corner=readonly [u:number,v:number];
/** The face, measured from the middle of a stroke. Ink that would hang over is squashed onto the edge. */
type Limits={ulo:number;uhi:number;vlo:number;vhi:number};
type Point={x:number;y:number;z:number};
/** `at` is its middle in the first view, and `seen` in the view it was painted from. */
type Stroke={mark:InkStamp;at:Point;seen:Point;flat:boolean;reach:Float64Array;limits:Limits;
 /** The corners of a stroke that hangs over its face, as u, v pairs. */
 squashed?:Float64Array;
 /** Every spot of the stroke is this close to one of the spots kept in `open`. */
 gap:number;
 /** Spots of the stroke still on show, as x, y, z in the first view. */
 open:Float64Array;left:number;
 /** Lengths of the face whose cells no newer stroke has claimed. */
 ranges:[Range[],Range[]]};
const BODY=21,FLAT=Math.cos(Math.PI/BODY),TURN=Math.PI*2;

const clamp=(n:number,lo:number,hi:number)=>n<lo?lo:n>hi?hi:n;
const without=(ranges:Range[],[from,to]:Range)=>ranges.length?ranges.flatMap(([a,b]):Range[]=>
 to<=a||from>=b?[[a,b]]:[[a,from],[to,b]].filter(([lo,hi])=>hi-lo>1e-9) as Range[]):ranges;
/** Whether a spot is inside a squashed stroke. Its middle is always at 0, 0. */
function within(ring:Float64Array,u:number,v:number){
 let au=ring[ring.length-2],av=ring[ring.length-1];
 for(let i=0;i<ring.length;i+=2){
  const bu=ring[i],bv=ring[i+1],p=au*v-av*u,q=(bu-au)*(v-av)-(bv-av)*(u-au),r=bv*u-bu*v;
  if((p>=-1e-9&&q>=-1e-9&&r>=-1e-9&&p+q+r>1e-9)||(p<=1e-9&&q<=1e-9&&r<=1e-9&&p+q+r<-1e-9))return true;
  au=bu;av=bv;
 }
 return false;
}
/** The two corners of the body either side of a spot. */
function between(a:number,b:number){
 const angle=Math.atan2(b,a);
 return Math.floor((angle<0?angle+TURN:angle)/TURN*BODY)%BODY;
}
const corners=(fan:Fan,far:Float64Array)=>Array.from(far,(share,i):Corner=>{
 const angle=i*TURN/fan.sides;
 return [fan.u+Math.cos(angle)*fan.ru*share,fan.v+Math.sin(angle)*fan.rv*share];
});
/** The cells a stroke claims along each axis of its face, in the first view. */
function claims({turn,ru,rv}:InkStamp,at:Point,flat:boolean):[Range,Range]|[Range]{
 if(!flat)return [[at.y-ru,at.y+ru]];
 const [across,deep]=turn%2?[rv,ru]:[ru,rv];
 return [[at.x-across,at.x+across],[at.z-deep,at.z+deep]];
}

/** How wide a cell is, in meters. */
const CELL=4;
/** The strokes of one owner on one side of one block, by the cell their middle is in. A new stroke only looks in the cells
    near it. `reach` is the longest reach of any stroke there. */
type Coat={reach:number;cells:Map<string,Stroke[]>};
const cell=(n:number)=>Math.floor(n/CELL);

export class InkBurial{
 private readonly faces=new Map<string,Coat>();

 private side({solid,side,owner}:InkStamp){return `${solid}:${side}:${owner}`;}
 /** Repeated impressions of the same brush share one footprint. The newest
  * impression supplies its color, edge detail and contact cells. */
 private overwritten(old:InkStamp,mark:InkStamp){
  return old.u===mark.u&&old.v===mark.v&&old.ru===mark.ru&&old.rv===mark.rv&&
   (old.turn-mark.turn)%2===0;
 }
 private outline(mark:InkStamp,solid:Solid):Stroke{
  const {turn}=mark,flat=isFlat(mark.side),at=stampPoint(mark,solid),seen=stampIn(mark,solid,turn),{center,size}=solid;
  const [body,...drops]=strokeFans(mark),reach=fanReach(body),{ru,rv}=body,step=Math.min(ru,rv)*.12,gap=step*.71;
  const middle=quarterTurn(center.x,center.z,turn),[wide,deep]=turn%2?[size.z,size.x]:[size.x,size.z];
  const [ulo,uhi]=flat?[middle.x-wide/2-seen.x,middle.x+wide/2-seen.x]:[center.y-size.y/2-seen.y,center.y+size.y/2-seen.y];
  const vlo=middle.z-deep/2-seen.z,vhi=middle.z+deep/2-seen.z,limits={ulo,uhi,vlo,vhi};
  const open:number[]=[],cos=[1,0,-1,0][mark.turn],sin=[0,1,0,-1][mark.turn];
  const put=(u:number,v:number)=>{
   const x=seen.x+(flat?clamp(u,ulo,uhi):0),z=seen.z+clamp(v,vlo,vhi);
   open.push(cos*x+sin*z,seen.y+(flat?0:clamp(u,ulo,uhi)),cos*z-sin*x);
  };
  const ring=corners(body,reach),over=ring.some(([u,v])=>u<ulo||u>uhi||v<vlo||v>vhi);
  const squashed=over?Float64Array.from(ring.flatMap(([u,v])=>[clamp(u,ulo,uhi),clamp(v,vlo,vhi)])):undefined;
  // Count the spots just outside the stroke too, so nothing on its rim is missed.
  const slack=gap/Math.min(ru,rv);
  for(let u=-1.3*ru;u<=1.3*ru;u+=step){
   if(u<ulo-step||u>uhi+step)continue;
   for(let v=-1.3*rv;v<=1.3*rv;v+=step){
    if(v<vlo-step||v>vhi+step)continue;
    const a=u/ru,b=v/rv,far=Math.sqrt(a*a+b*b)-slack;
    if(far>1.14)continue;
    if(far>.59){
     const i=between(a,b);
     // Squashing can only push a stroke out along its edge, so keep every spot near one that hangs over.
     if(!squashed&&far>Math.max(reach[i],reach[(i+1)%BODY]))continue;
    }
    put(u,v);
   }
  }
  put(0,0);
  for(const [u,v] of ring)put(u,v);
  for(const drop of drops){
   put(drop.u,drop.v);
   for(const [u,v] of corners(drop,fanReach(drop))){put(u,v);put((u+drop.u)/2,(v+drop.v)/2);}
  }
  const [along,across]=claims(mark,at,flat);
  return {mark,at,seen,flat,reach,limits,squashed,gap,open:Float64Array.from(open),left:open.length,ranges:[[along],across?[across]:[]]};
 }

 /** Whether a stroke covers everything within `gap` of a spot. */
 private covers({mark,reach,squashed,limits}:Stroke,u:number,v:number,gap:number,margin:number){
  const a=u/mark.ru,b=v/mark.rv,square=a*a+b*b;
  if(square>1.7)return false;
  const far=Math.sqrt(square)+margin;
  if(far<=(squashed?.5:.59))return true;
  if(squashed){
   const {ulo,uhi,vlo,vhi}=limits;
   for(let i=0;i<4;i++)if(!within(squashed,clamp(u+(i&1?gap:-gap),ulo,uhi),clamp(v+(i&2?gap:-gap),vlo,vhi)))return false;
   return true;
  }
  if(far>1.14)return false;
  const i=between(a,b);
  return far<=Math.min(reach[i],reach[(i+1)%BODY])*FLAT;
 }

 /** Adds a stroke, and names the older ones it finishes covering. */
 add(mark:InkStamp,solid:Solid):number[]{
  const key=this.side(mark),stroke=this.outline(mark,solid),buried:number[]=[];
  const home=cell(mark.u)+','+cell(mark.v);
  for(const owner of [1,2,3]){
   const cells=this.faces.get(this.side({...mark,owner}))?.cells,prior=cells?.get(home);
   if(!prior)continue;
   cells!.set(home,prior.filter(({mark:old})=>{
    if(!this.overwritten(old,mark))return true;
    buried.push(old.id);
    return false;
   }));
  }
  let coat=this.faces.get(key);
  if(!coat)this.faces.set(key,coat={reach:0,cells:new Map()});
  const {flat,at,seen}=stroke,claimed=claims(mark,at,flat),size=Math.max(mark.ru,mark.rv),least=Math.min(mark.ru,mark.rv);
  const cos=[1,0,-1,0][mark.turn],sin=[0,1,0,-1][mark.turn];
  const uncovered=(old:Stroke)=>{
   const near=1.5*Math.max(old.mark.ru,old.mark.rv)+1.3*size;
   if(Math.abs(old.at.x-at.x)>near||Math.abs(old.at.z-at.z)>near||Math.abs(old.at.y-at.y)>near)return true;
   old.ranges=[without(old.ranges[0],claimed[0]),claimed[1]?without(old.ranges[1],claimed[1]):old.ranges[1]];
   const {open,gap}=old,margin=gap/least;
   let left=0;
   for(let i=0;i<old.left;i+=3){
    const x=open[i],y=open[i+1],z=open[i+2];
    if(this.covers(stroke,flat?cos*x-sin*z-seen.x:y-seen.y,sin*x+cos*z-seen.z,gap,margin))continue;
    open[left]=x;open[left+1]=y;open[left+2]=z;left+=3;
   }
   old.left=left;
   if(left||old.ranges[0].length||old.ranges[1].length)return true;
   buried.push(old.mark.id);
   return false;
  };
  const far=1.5*coat.reach+1.3*size;
  for(let i=cell(mark.u-far);i<=cell(mark.u+far);i++)for(let j=cell(mark.v-far);j<=cell(mark.v+far);j++){
   const list=coat.cells.get(i+','+j);
   if(list)coat.cells.set(i+','+j,list.filter(uncovered));
  }
  const here=coat.cells.get(home);
  if(here)here.push(stroke);else coat.cells.set(home,[stroke]);
  coat.reach=Math.max(coat.reach,size);
  return buried;
 }
}
