import * as T from 'three';
import {inkSurfaceMaterial,inkToonMaterial,setInkToonColor} from './ink-material';
import {inkUniforms,rivalFinish} from './ink-finish';
import type {Face} from './physics';

export const platformDepth=2.9;
const grain=(n:number)=>T.MathUtils.euclideanModulo(Math.sin(n*78.233)*43758.5453,1);

export function inkCoatMaterials(color:string,runner=false){
 const surface=inkSurfaceMaterial(color);
 surface.uniforms.finish=runner?inkUniforms.inkFinish:rivalFinish;
 // Patterns belong to the room, so they stay put while a run of paint grows.
 surface.vertexShader=surface.vertexShader.replace('P=position;','P=(modelMatrix*vec4(position,1.)).xyz;');
 const toon=inkToonMaterial();
 setInkToonColor(toon,surface.uniforms.ink.value);
 return {surface,toon};
}
/** Recolour a coat already on the walls. */
export function tintInkCoat({surface,toon}:ReturnType<typeof inkCoatMaterials>,color:string){
 setInkToonColor(toon,surface.uniforms.ink.value.set(color));
}
export function activeInkMaterial(materials:ReturnType<typeof inkCoatMaterials>){
 return inkUniforms.inkFinish.value===1?materials.toon:materials.surface;
}

/** One continuous skin per painted run, with rounded banks over both rims. */
export function inkCoating(length:number,face:Face,x:number,y:number,seed:number,material:T.Material,trail=false,width=platformDepth){
 const steps=Math.max(8,Math.ceil(length/.08));
 const half=width/2;
 const points:number[]=[],indices:number[]=[];
 for(let i=0;i<=steps;i++){
  const s=i/steps*length;
  const cap=T.MathUtils.smoothstep(Math.min(s,length-s),0,Math.min(length*.37,.10));
  const along=seed+s;
  const ridge=.91+.13*Math.sin(along*5.1+Math.sin(along*2.8))+.08*Math.sin(along*17.2);
  const lip=(face==='top' ? .094 : .12)*ridge*cap;
  const wave=.5+.5*Math.sin(along*12.7+2.3*Math.sin(along*4.4));
  const lobe=.26*wave**5;
  const curl=(.082+lobe+.047*Math.sin(along*37.3)**2)*cap;
  const rimDepth=.11+.08*wave**4;
  const film=.027+.018*cap*(.5+.5*Math.sin(along*12.8));
  // The middle of the face stays above the slab all the way across its depth.
  // Only the rounded rim shrinks at the ends of a run.
  const section=[
   [-half,film+.5*lip],[-half+.07,film+.65*lip],[-half+.2,film+.22*lip],
   [-half*.5,film],[0,film+.008],[half*.5,film],
   [half-.2,film+.22*lip],[half-.07,film+.65*lip],[half,film+.5*lip],
   [half+.095,film*.64+.18*lip],[half+rimDepth,-.025*cap],[half+rimDepth,-curl],
   [half+.09,-curl-.026],[half+.013,-curl-.024],
   [half-.03,-.035],[-half+.03,-.035],
   [-half-.013,-curl-.024],[-half-.09,-curl-.026],[-half-rimDepth,-curl],
   [-half-rimDepth,-.025*cap],[-half-.095,film*.64+.18*lip]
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
   const endWave=.5+.5*Math.sin(z*12+seed+2*Math.cos(z*6));
   const edgeBite=Math.min(.12,length*.19)*endWave**2;
   const first=1-T.MathUtils.smoothstep(s,0,.24);
   const last=1-T.MathUtils.smoothstep(length-s,0,.24);
   const ripple=trail?Math.sin(along*4.5)*.045:0;
   const depth=trail?z*.22+ripple:z;
   points.push(s-length/2+(first-last)*edgeBite,trail?outward*.62:outward,depth);
   if(i===steps)continue;
   const a=i*sides+j,b=i*sides+(j+1)%sides;
   indices.push(a,b,a+sides,b,b+sides,a+sides);
  }
 }
 // Small beads mark where the film broke away onto the platform's front panel.
 // Fold these into the coating mesh so paint runs still use one draw call each.
 for(let s=.19;!trail&&s<length-.12;){
  const key=seed*11+s*7;
  const r=.018+grain(key+2)*.045;
  const x=s-length/2;
  const y=-.24-grain(key+3)*.16;
  const z=half+.022;
  const center=points.length/3;
  points.push(x,y,z+r*.56);
  const ring=8;
  for(let j=0;j<ring;j++){
   const angle=j/ring*Math.PI*2;
   const size=r*(.75+.25*grain(key+j+4));
   points.push(x+Math.cos(angle)*size,y+Math.sin(angle)*size*1.3,z);
   indices.push(center,center+j+1,center+1+(j+1)%ring);
  }
  s+=.28+grain(key+5)*.55;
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

/** A surface-only coat for the square room. It stays inside the face bounds
 * so a perpendicular view cannot expose a second shell beyond the block. */
export function faceInk(length:number,depth:number,face:Face,x:number,y:number,material:T.Material,trail:boolean){
 const width=trail?depth*.22:depth;
 const geometry=new T.PlaneGeometry(length,width,Math.max(2,Math.ceil(length/.14)),8);
 geometry.rotateX(-Math.PI/2);
 const points=geometry.attributes.position;
 for(let i=0;i<points.count;i++){
  const along=points.getX(i),across=points.getZ(i);
  const edge=Math.abs(across)/(width/2);
  const scallop=.016+.04*(.5+.5*Math.sin((x+y+along)*24+edge*4));
  points.setZ(i,across*(1-edge**4*scallop));
  points.setY(i,.016+.009*Math.sin(along*16+across*6)*Math.sin(across*11));
 }
 geometry.computeVertexNormals();
 const coat=new T.Mesh(geometry,material);
 coat.position.set(x,y,0);
 coat.rotation.z=face==='left'?Math.PI/2:face==='right'?-Math.PI/2:face==='bottom'?Math.PI:0;
 return coat;
}
