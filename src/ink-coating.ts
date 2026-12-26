import * as T from 'three';
import {inkSurfaceMaterial,inkToonMaterial,setInkToonColor} from './ink-material';
import {inkUniforms} from './ink-finish';
import type {Face} from './physics';

export const platformDepth=2.9;

export function inkCoatMaterials(color:string){
 const surface=inkSurfaceMaterial(color);
 surface.uniforms.finish=inkUniforms.inkFinish;
 const toon=inkToonMaterial();
 setInkToonColor(toon,surface.uniforms.ink.value);
 return {surface,toon};
}
export function activeInkMaterial(materials:ReturnType<typeof inkCoatMaterials>){
 return inkUniforms.inkFinish.value===1?materials.toon:materials.surface;
}

/** One continuous skin per painted run, with rounded banks over both rims. */
export function inkCoating(length:number,face:Face,x:number,y:number,seed:number,material:T.Material){
 const steps=Math.max(8,Math.ceil(length/.08));
 const half=platformDepth/2;
 const points:number[]=[],indices:number[]=[];
 for(let i=0;i<=steps;i++){
  const s=i/steps*length;
  const cap=T.MathUtils.smoothstep(Math.min(s,length-s),0,Math.min(length*.37,.10));
  const along=seed+s;
  const ridge=.91+.13*Math.sin(along*5.1+Math.sin(along*2.8))+.08*Math.sin(along*17.2);
  const lip=(face==='top' ? .094 : .12)*ridge*cap;
  const lobe=.10*Math.pow(.5+.5*Math.sin(along*10+2*Math.sin(along*4.4)),4);
  const curl=(.15+lobe)*cap;
  const film=.027+.018*cap*(.5+.5*Math.sin(along*12.8));
  // The middle of the face stays above the slab all the way across its depth.
  // Only the rounded rim shrinks at the ends of a run.
  const section=[
   [-half,film+.5*lip],[-half+.07,film+.65*lip],[-half+.2,film+.22*lip],
   [-half*.5,film],[0,film+.008],[half*.5,film],
   [half-.2,film+.22*lip],[half-.07,film+.65*lip],[half,film+.5*lip],
   [half+.095,film*.64+.18*lip],[half+.15,-.025*cap],[half+.13,-curl],
   [half+.09,-curl-.026],[half+.013,-curl-.024],
   [half-.03,-.035],[-half+.03,-.035],
   [-half-.013,-curl-.024],[-half-.09,-curl-.026],[-half-.13,-curl],
   [-half-.15,-.025*cap],[-half-.095,film*.64+.18*lip]
  ];
  const sides=section.length;
  if(i===0||i===steps){
   const end=i*sides;
   for(const [a,b,c] of T.ShapeUtils.triangulateShape(section.map(([z,y])=>new T.Vector2(z,y)),[])){
    if(i===0)indices.push(end+a,end+b,end+c);
    else indices.push(end+c,end+b,end+a);
   }
  }
  for(const [j,[z,outward]] of section.entries()){
   points.push(s-length/2,outward,z);
   if(i===steps)continue;
   const a=i*sides+j,b=i*sides+(j+1)%sides;
   indices.push(a,b,a+sides,b,b+sides,a+sides);
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
 geometry.setIndex(indices);
 geometry.computeVertexNormals();
 const coat=new T.Mesh(geometry,material);
 coat.position.set(x,y,0);
 coat.rotation.z=face==='left'?Math.PI/2:face==='right'?-Math.PI/2:face==='bottom'?Math.PI:0;
 return coat;
}
