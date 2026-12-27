// Finds strokes that newer ink of the same colour has covered completely. Taking one away changes neither what the
// player sees nor which cells can be swum.
import {fanReach,strokeFans,type Fan} from './ink-stroke.ts';
import {quarterTurn,type SquareSplat} from './square-course.ts';

/** A solid in the first view. `exact` ones sample ink by its true outline. */
export type InkBox={x:number;w:number;y:number;h:number;z:number;depth:number;exact:boolean};
type Range=[number,number];
type Corner=readonly [u:number,v:number];
/** The face, measured from the middle of a stroke. Ink that would hang over is squashed onto the edge. */
type Limits={ulo:number;uhi:number;vlo:number;vhi:number};
type Stroke={mark:SquareSplat;at:{x:number;z:number};flat:boolean;reach:Float64Array;limits:Limits;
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
function claims({y,view,radius,width}:SquareSplat,at:{x:number;z:number},flat:boolean):[Range,Range]|[Range]{
 if(!flat)return [[y-radius,y+radius]];
 const [across,deep]=view%2?[width,radius]:[radius,width];
 return [[at.x-across,at.x+across],[at.z-deep,at.z+deep]];
}

export class InkBurial{
 private readonly faces=new Map<string,Stroke[]>();

 private face(mark:SquareSplat){
  const {platform,face,view,owner}=mark;
  if(face==='top'||face==='bottom')return `${platform}:${face}:${owner}`;
  const {x,z}=quarterTurn(face==='left'?-1:1,0,-view);
  return `${platform}:${x+0}:${z+0}:${owner}`;
 }
 private outline(mark:SquareSplat,box:InkBox):Stroke{
  const flat=mark.face==='top'||mark.face==='bottom',at=quarterTurn(mark.x,mark.z,-mark.view);
  const [body,...drops]=strokeFans(mark),reach=fanReach(body),{ru,rv}=body,step=Math.min(ru,rv)*.12,gap=step*.71;
  const middle=quarterTurn(box.x+box.w/2,box.z,mark.view),[wide,deep]=mark.view%2?[box.depth,box.w]:[box.w,box.depth];
  const [ulo,uhi]=flat?[middle.x-wide/2-mark.x,middle.x+wide/2-mark.x]:[box.y-mark.y,box.y+box.h-mark.y];
  const vlo=middle.z-deep/2-mark.z,vhi=middle.z+deep/2-mark.z,limits={ulo,uhi,vlo,vhi};
  const open:number[]=[],cos=[1,0,-1,0][mark.view],sin=[0,1,0,-1][mark.view];
  const put=(u:number,v:number)=>{
   const x=mark.x+(flat?clamp(u,ulo,uhi):0),z=mark.z+clamp(v,vlo,vhi);
   open.push(cos*x+sin*z,mark.y+(flat?0:clamp(u,ulo,uhi)),cos*z-sin*x);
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
    if(far>.59&&!(box.exact&&far<=1)){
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
  return {mark,at,flat,reach,limits,squashed,gap,open:Float64Array.from(open),left:open.length,ranges:[[along],across?[across]:[]]};
 }

 /** Whether a stroke covers everything within `gap` of a spot. */
 private covers({mark,reach,squashed,limits}:Stroke,u:number,v:number,gap:number,margin:number){
  const a=u/mark.radius,b=v/mark.width,square=a*a+b*b;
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
 add(mark:SquareSplat,box:InkBox):number[]{
  const key=this.face(mark),list=this.faces.get(key)??[],stroke=this.outline(mark,box),buried:number[]=[];
  const {flat,at}=stroke,claimed=claims(mark,at,flat),size=Math.max(mark.radius,mark.width),least=Math.min(mark.radius,mark.width);
  const cos=[1,0,-1,0][mark.view],sin=[0,1,0,-1][mark.view];
  const kept=list.filter(old=>{
   const near=1.5*Math.max(old.mark.radius,old.mark.width)+1.3*size;
   if(Math.abs(old.at.x-at.x)>near||Math.abs(old.at.z-at.z)>near||Math.abs(old.mark.y-mark.y)>near)return true;
   old.ranges=[without(old.ranges[0],claimed[0]),claimed[1]?without(old.ranges[1],claimed[1]):old.ranges[1]];
   const {open,gap}=old,margin=gap/least;
   let left=0;
   for(let i=0;i<old.left;i+=3){
    const x=open[i],y=open[i+1],z=open[i+2];
    if(this.covers(stroke,flat?cos*x-sin*z-mark.x:y-mark.y,sin*x+cos*z-mark.z,gap,margin))continue;
    open[left]=x;open[left+1]=y;open[left+2]=z;left+=3;
   }
   old.left=left;
   if(left||old.ranges[0].length||old.ranges[1].length)return true;
   buried.push(old.mark.id);
   return false;
  });
  kept.push(stroke);
  this.faces.set(key,kept);
  return buried;
 }
 /** The stroke that would be missed least: the one with the least left to see whose cells newer ink has claimed. */
 faintest():number|undefined{
  let least=Infinity,id:number|undefined;
  for(const list of this.faces.values())for(const {mark,left,ranges} of list){
   if(left>=least||ranges[0].length||ranges[1].length)continue;
   least=left;id=mark.id;
  }
  return id;
 }
 remove(mark:SquareSplat){
  const key=this.face(mark);
  this.faces.set(key,(this.faces.get(key)??[]).filter(old=>old.mark.id!==mark.id));
 }
}
