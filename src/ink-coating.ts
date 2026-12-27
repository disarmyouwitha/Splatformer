import * as T from 'three';
import {inkSurfaceMaterial,inkToonMaterial,setInkToonColor,tuneIsPlain} from './ink-material';
import {inkUniforms,rivalFinish} from './ink-finish';
import type {Face} from './physics';

const grain=(n:number)=>T.MathUtils.euclideanModulo(Math.sin(n*78.233)*43758.5453,1);

export function inkCoatMaterials(color:string,runner=false){
 const surface=inkSurfaceMaterial(color);
 surface.uniforms.finish=runner?inkUniforms.inkFinish:rivalFinish;
 if(runner)for(const key of ['inkTuneA','inkTuneB','inkTuneC','inkSecond'] as const)surface.uniforms[key]=inkUniforms[key];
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
/** MToon has a material of its own, but only the shared one has sliders. */
export function activeInkMaterial({surface,toon}:ReturnType<typeof inkCoatMaterials>){
 return surface.uniforms.finish.value===1&&tuneIsPlain(surface.uniforms)?toon:surface;
}

export type CoatShape={positions:Float32Array;normals:Float32Array;indices:Uint32Array};
/** One continuous skin per painted run, with rounded banks over both rims, lying along x. */
export function coatShape(length:number,seed:number,trail:boolean,width:number,face:Face):CoatShape{
 const steps=Math.max(8,Math.ceil(length/.08)),sides=21;
 const half=width/2;
 // Small beads mark where the film broke away onto the platform's front panel.
 // Fold these into the coating mesh so paint runs still use one draw call each.
 const beads:number[]=[];
 for(let s=.19;!trail&&s<length-.12;){
  beads.push(s);
  s+=.28+grain(seed*11+s*7+5)*.55;
 }
 const ring=8,positions=new Float32Array(((steps+1)*sides+beads.length*(ring+1))*3),indices=new Uint32Array((2*(sides-2)+steps*sides*2+beads.length*ring)*3);
 let m=0;
 const across=new Float64Array(sides),out=new Float64Array(sides);
 let n=0;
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
  let k=0;
  const at=(z:number,y:number)=>{across[k]=z;out[k++]=y;};
  // The middle of the face stays above the slab all the way across its depth.
  // Only the rounded rim shrinks at the ends of a run.
  at(-half,film+.5*lip);at(-half+.07,film+.65*lip);at(-half+.2,film+.22*lip);
  at(-half*.5,film);at(0,film+.008);at(half*.5,film);
  at(half-.2,film+.22*lip);at(half-.07,film+.65*lip);at(half,film+.5*lip);
  at(half+.095,film*.64+.18*lip);at(half+rimDepth,-.025*cap);at(half+rimDepth,-curl);
  at(half+.09,-curl-.026);at(half+.013,-curl-.024);
  at(half-.03,-.035);at(-half+.03,-.035);
  at(-half-.013,-curl-.024);at(-half-.09,-curl-.026);at(-half-rimDepth,-curl);
  at(-half-rimDepth,-.025*cap);at(-half-.095,film*.64+.18*lip);
  if(i===0||i===steps){
   const end=i*sides;
   for(const [a,b,c] of T.ShapeUtils.triangulateShape(Array.from(across,(z,j)=>new T.Vector2(z,out[j])),[])){
    indices[m++]=end+(i===0?a:c);indices[m++]=end+b;indices[m++]=end+(i===0?c:a);
   }
  }
  const pull=(1-T.MathUtils.smoothstep(s,0,.24))-(1-T.MathUtils.smoothstep(length-s,0,.24));
  const ripple=trail?Math.sin(along*4.5)*.045:0;
  for(let j=0;j<sides;j++){
   const z=across[j];
   let x=s-length/2;
   if(pull){
    const endWave=.5+.5*Math.sin(z*12+seed+2*Math.cos(z*6));
    x+=pull*Math.min(.12,length*.19)*endWave**2;
   }
   positions[n++]=x;positions[n++]=trail?out[j]*.62:out[j];positions[n++]=trail?z*.22+ripple:z;
   if(i===steps)continue;
   const a=i*sides+j,b=i*sides+(j+1)%sides;
   indices[m++]=a;indices[m++]=b;indices[m++]=a+sides;indices[m++]=b;indices[m++]=b+sides;indices[m++]=a+sides;
  }
 }
 for(const s of beads){
  const key=seed*11+s*7;
  const r=.018+grain(key+2)*.045;
  const x=s-length/2;
  const y=-.24-grain(key+3)*.16;
  const z=half+.022;
  const center=n/3;
  positions[n++]=x;positions[n++]=y;positions[n++]=z+r*.56;
  for(let j=0;j<ring;j++){
   const angle=j/ring*Math.PI*2;
   const size=r*(.75+.25*grain(key+j+4));
   positions[n++]=x+Math.cos(angle)*size;positions[n++]=y+Math.sin(angle)*size*1.3;positions[n++]=z;
   indices[m++]=center;indices[m++]=center+j+1;indices[m++]=center+1+(j+1)%ring;
  }
 }
 return {positions,normals:smoothNormals(positions,indices),indices:indices.subarray(0,m)};
}
/** The same smooth normals three.js works out, without a vector object for every corner. */
function smoothNormals(p:Float32Array,indices:Uint32Array){
 const normals=new Float32Array(p.length);
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
  const ux=p[c]-p[b],uy=p[c+1]-p[b+1],uz=p[c+2]-p[b+2],vx=p[a]-p[b],vy=p[a+1]-p[b+1],vz=p[a+2]-p[b+2];
  const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
  normals[a]+=x;normals[a+1]+=y;normals[a+2]+=z;
  normals[b]+=x;normals[b+1]+=y;normals[b+2]+=z;
  normals[c]+=x;normals[c+1]+=y;normals[c+2]+=z;
 }
 for(let i=0;i<normals.length;i+=3){
  const size=Math.sqrt(normals[i]**2+normals[i+1]**2+normals[i+2]**2)||1;
  normals[i]/=size;normals[i+1]/=size;normals[i+2]/=size;
 }
 return normals;
}

/** A surface-only coat for the square room. It stays inside the face bounds
 * so a perpendicular view cannot expose a second shell beyond the block. */
export function faceInk(length:number,width:number,face:Face,x:number,y:number,material:T.Material){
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
