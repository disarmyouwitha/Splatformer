import {cellsInBox,type Drawing} from './corner-blocks.ts';
import type {Platform,SurfaceFace} from './maps.ts';

// A union is a box only when two axes match and the third meets exactly.
function join(a:Platform,b:Platform):Platform|undefined{
 if(a[8]?.building!==b[8]?.building||a[4]!==b[4]||a[5]!==b[5]||a[8]?.topOnly!==b[8]?.topOnly||JSON.stringify(a[8]?.uninkableFaces)!==JSON.stringify(b[8]?.uninkableFaces))return;
 const bounds=([x,y,w,h,,,z=0,d=6]:Platform)=>[[x,x+w],[y-h,y],[(z??0)-(d??6)/2,(z??0)+(d??6)/2]];
 const first=bounds(a),second=bounds(b);
 const same=(x:number,y:number)=>Math.abs(x-y)<1e-6;
 const different=first.map(([lo,hi],i)=>!same(lo,second[i][0])||!same(hi,second[i][1]));
 const axis=different.indexOf(true);
 if(axis<0||axis!==different.lastIndexOf(true))return;
 const [lo,hi]=first[axis],[start,end]=second[axis];
 if(!same(hi,start)&&!same(end,lo))return;
 first[axis]=[Math.min(lo,start),Math.max(hi,end)];
 const [[x,r],[bottom,top],[back,front]]=first;
 if(r-x>150||top-bottom>100||front-back>150)return;
 return [x,top,r-x,top-bottom,a[4],a[5],(front+back)/2,front-back,a[8]];
}

export function mergeShapes(shapes:Platform[]){
 const result=shapes.slice();
 for(let i=0;i<result.length;i++){
  for(let j=i+1;j<result.length;j++){
   const merged=join(result[i],result[j]);
   if(!merged)continue;
   result[i]=merged;
   result.splice(j,1);
   i=-1;
   break;
  }
 }
 return result;
}

// Edit the cells that make up each selected surface. Only exact, off-grid
// pieces stay in the fixed list. Grid cells are joined by toCourse on demand.
export function bake(drawing:Drawing,selected:Platform[],face?:{side:SurfaceFace;inkable:boolean},topOnly?:boolean){
 const fixed=drawing.keep?.fixed??[];
 const settings=drawing.settings??={};
 return selected.map(p=>{
  const box:Platform=[...p];
  const sealed=new Set(p[8]?.uninkableFaces);
  if(face){
   if(face.inkable)sealed.delete(face.side);
   else sealed.add(face.side);
  }
  const only=topOnly??p[8]?.topOnly;
  const options=box[8]={baked:true,...(p[8]?.panelIndex!==undefined&&{panelIndex:p[8].panelIndex}),...(p[8]?.building&&{building:p[8].building}),...(only&&{topOnly:true}),...(sealed.size?{uninkableFaces:[...sealed].sort()}:{})};
  const index=fixed.indexOf(p);
  if(index>=0)fixed[index]=box;
  else for(const key of cellsInBox(drawing,p))settings[key]=options;
  return box;
 });
}
