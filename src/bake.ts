import {cellsInBox,type Drawing} from './corner-blocks.ts';
import type {Platform,SurfaceFace} from './maps.ts';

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
