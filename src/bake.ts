import {CELL_WIDE,spotOf,toCourse,type Drawing} from './corner-blocks.ts';
import type {Platform,SurfaceFace} from './maps.ts';

// A union is a box only when two axes match and the third meets exactly.
function join(a:Platform,b:Platform):Platform|undefined{
 if(a[4]!==b[4]||a[5]!==b[5]||a[8]?.topOnly!==b[8]?.topOnly||JSON.stringify(a[8]?.uninkableFaces)!==JSON.stringify(b[8]?.uninkableFaces))return;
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

// Freeze only selected shapes. Unselected grid cells stay editable.
export function bake(drawing:Drawing,selected:Platform[],face?:{side:SurfaceFace;inkable:boolean},topOnly?:boolean){
 const course=toCourse(drawing);
 const keep=drawing.keep??={name:course.name,start:course.start,puzzles:course.puzzles,enemies:[]};
 const fixed=keep.fixed??=[];
 const grid=selected.filter(p=>!fixed.includes(p));
 for(const key of Object.keys(drawing.cells)){
  const [i,j,k]=spotOf(key),x=i*CELL_WIDE,y=j+1,z=k*CELL_WIDE;
  if(grid.some(([left,top,width,height,,,mid,depth])=>x>left&&x<left+width&&y<=top&&y>top-height&&
   Math.abs(z-(mid??0))<(depth??6)/2))delete drawing.cells[key];
 }
 keep.fixed=fixed.filter(p=>!selected.includes(p));
 const pieces=mergeShapes(selected).map((p):Platform=>{
  const box:Platform=[...p];
  const sealed=new Set(p[8]?.uninkableFaces);
  if(face){
   if(face.inkable)sealed.delete(face.side);
   else sealed.add(face.side);
  }
  box[8]={baked:true,...((topOnly??p[8]?.topOnly)&&{topOnly:true}),...(sealed.size?{uninkableFaces:[...sealed].sort()}:{})};
  return box;
 });
 keep.fixed.push(...pieces);
 return pieces;
}
