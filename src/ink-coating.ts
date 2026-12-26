import * as T from 'three';
import {inkSurfaceMaterial,inkToonMaterial,setInkToonColor} from './ink-material';
import {inkUniforms} from './ink-finish';
import type {Face} from './physics';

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

/** A rounded coating over the camera-side edge. Its welds fluctuate along the strip. */
export function inkCoating(length:number,face:Face,x:number,y:number,seed:number,material:T.Material){
 const steps=Math.max(8,Math.ceil(length/.08)),sides=16;
 const points:number[]=[],indices:number[]=[];
 for(let i=0;i<=steps;i++){
  const s=i/steps*length;
  const cap=T.MathUtils.smoothstep(Math.min(s,length-s),-.003,Math.min(length*.37,.10));
  const rounding=.035+cap*.965;
  const along=seed+s;
  const ridge=.91+.13*Math.sin(along*5.1+Math.sin(along*2.8))+.08*Math.sin(along*17.2)+.05*Math.cos(along*32.1);
  // A shallower outer bank and irregular inward lobes expose the trim underneath.
  const outside=face==='top' ? .084 : .125;
  const inside=face==='top' ? .173 : .162;
  for(let j=0;j<sides;j++){
   const angle=j/sides*Math.PI*2;
   const outward=Math.cos(angle);
   const front=Math.sin(angle);
   const edge=outward>=0?outside:inside;
   const lobes=outward<0 ? .088*Math.pow(.5+.5*Math.sin(along*10+2*Math.sin(along*4.4)),4) : 0;
   const height=(edge+lobes)*rounding*ridge*outward;
   const width=front>=0 ? .17 : 1.62;
   const depth=(width+.023*Math.sin(along*15+angle))*rounding*front;
   points.push(s-length/2,height,depth);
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
 coat.position.set(x,y,1.53);
 coat.rotation.z=face==='left'?Math.PI/2:face==='right'?-Math.PI/2:face==='bottom'?Math.PI:0;
 return coat;
}
