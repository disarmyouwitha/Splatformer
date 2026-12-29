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

/** Keep the parts of some triangles (nine numbers each) that lie within the stretches along one axis. */
export function clipTriangles(points:readonly number[],axis:0|1|2,stretches:readonly Stretch[]):number[]{
 const out:number[]=[];
 const cut=(shape:number[][],edge:number,side:1|-1)=>shape.flatMap((a,i)=>{
  const b=shape[(i+1)%shape.length],da=(a[axis]-edge)*side,db=(b[axis]-edge)*side;
  const kept=da>=0?[a]:[];
  if(da>=0!==db>=0){const t=da/(da-db);kept.push(a.map((n,k)=>n+(b[k]-n)*t));}
  return kept;
 });
 for(let i=0;i<points.length;i+=9){
  const triangle=[points.slice(i,i+3),points.slice(i+3,i+6),points.slice(i+6,i+9)];
  const low=Math.min(...triangle.map(p=>p[axis])),high=Math.max(...triangle.map(p=>p[axis]));
  for(const [from,to] of stretches){
   if(high<from||low>to)continue;
   if(low>=from&&high<=to){out.push(...triangle.flat());break;}
   const shape=cut(cut(triangle,from,1),to,-1);
   for(let k=1;k+1<shape.length;k++)out.push(...shape[0],...shape[k],...shape[k+1]);
  }
 }
 return out;
}
