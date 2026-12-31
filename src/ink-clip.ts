// Cuts strokes away where someone else has painted since, so the ink on show is the ink that counts.
export type Stretch=[from:number,to:number];

/** The stretches of an edge a stroke still holds, or nothing if it holds all of it. Only the part between `low` and `high` counts. `later[cell*owners+owner]` is the newest stroke of each owner there. */
export function heldStretches(later:readonly number[],owners:number,cell:number,start:number,length:number,id:number,owner:number,
 low=-Infinity,high=Infinity):Stretch[]|undefined{
 const first=Math.max(0,Math.floor((low-start)/cell)-1),count=Math.min(later.length/owners,Math.ceil((high-start)/cell)+1);
 let lost=false;
 for(let i=first*owners;i<count*owners&&!lost;i++)lost=later[i]>id&&i%owners!==owner;
 if(!lost)return undefined;
 const held:Stretch[]=[];
 for(let i=first;i<count;i++){
  let taken=false;
  for(let o=0;o<owners;o++)if(o!==owner&&later[i*owners+o]>id)taken=true;
  if(taken)continue;
  const from=start+i*cell,to=start+Math.min(length,(i+1)*cell),last=held.at(-1);
  if(last&&Math.abs(last[1]-from)<1e-6)last[1]=to;else held.push([from,to]);
 }
 return held;
}

const before=new Float64Array(24),after=new Float64Array(24);
/** Cuts a shape of `count` corners in `from` along one edge, keeping one side. Returns how many corners `to` has. */
function cut(from:Float64Array,count:number,to:Float64Array,axis:number,edge:number,side:1|-1){
 let kept=0;
 for(let i=0;i<count;i++){
  const a=i*3,b=(i+1)%count*3,da=(from[a+axis]-edge)*side,db=(from[b+axis]-edge)*side;
  if(da>=0){to[kept]=from[a];to[kept+1]=from[a+1];to[kept+2]=from[a+2];kept+=3;}
  if(da>=0!==db>=0){
   const t=da/(da-db);
   for(let k=0;k<3;k++)to[kept+k]=from[a+k]+(from[b+k]-from[a+k])*t;
   kept+=3;
  }
 }
 return kept/3;
}
/** Keep the parts of some triangles (nine numbers each) that lie within the stretches along one axis. */
export function clipTriangles(points:ArrayLike<number>,axis:0|1|2,stretches:readonly Stretch[]):number[]{
 const out:number[]=[];
 for(let i=0;i<points.length;i+=9){
  const p=points[i+axis],q=points[i+3+axis],r=points[i+6+axis],low=Math.min(p,q,r),high=Math.max(p,q,r);
  for(let n=0;n<stretches.length;n++){
   const [from,to]=stretches[n];
   if(high<from||low>to)continue;
   if(low>=from&&high<=to){for(let k=0;k<9;k++)out.push(points[i+k]);break;}
   for(let k=0;k<9;k++)before[k]=points[i+k];
   const count=cut(after,cut(before,3,after,axis,from,1),before,axis,to,-1);
   for(let k=1;k+1<count;k++)out.push(before[0],before[1],before[2],before[k*3],before[k*3+1],before[k*3+2],
    before[k*3+3],before[k*3+4],before[k*3+5]);
  }
 }
 return out;
}
