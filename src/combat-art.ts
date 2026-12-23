import * as T from 'three';
import {INKLING_SOURCE} from './inkling-atlas';
import type {EnemyKind} from './maps';

export function bombMaterial(){
 const material=new T.MeshBasicMaterial({transparent:true,alphaTest:.15,depthWrite:false,toneMapped:false,color:0xffffff});
 const image=new Image();
 image.onload=()=>{
  const canvas=document.createElement('canvas');canvas.width=29;canvas.height=26;
  const ctx=canvas.getContext('2d')!;
  ctx.drawImage(image,665,82,29,26,0,0,29,26);
  const pixels=ctx.getImageData(0,0,29,26);
  for(let i=0;i<pixels.data.length;i+=4)if(pixels.data[i]===0&&pixels.data[i+1]===174&&pixels.data[i+2]===240)pixels.data[i+3]=0;
  ctx.putImageData(pixels,0,0);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.magFilter=T.NearestFilter;tex.minFilter=T.NearestFilter;tex.generateMipmaps=false;
  material.map=tex;material.needsUpdate=true;
 };
 image.src=INKLING_SOURCE;
 return material;
}
export const enemyStats:Record<EnemyKind,{hp:number;width:number;height:number;range:number;name:string}>={
 drone:{hp:5,width:1.42,height:1.14,range:11,name:'Security drone'},
 rival:{hp:8,width:2.05,height:1.85,range:12,name:'Coral raider'},
 sentry:{hp:6,width:2.15,height:1.8,range:19,name:'Needle sentry'},
 lobber:{hp:8,width:2.1,height:1.7,range:14,name:'Mortar pod'},
 boss:{hp:42,width:4.3,height:3.2,range:19,name:'Pressure guardian'}
};
const materials=new Map<EnemyKind,T.MeshBasicMaterial>();
export function enemyMaterial(kind:EnemyKind){
 const cached=materials.get(kind);if(cached)return cached;
 const tex=new T.TextureLoader().load('/characters/enemies/'+kind+'.png');tex.colorSpace=T.SRGBColorSpace;
 const mat=new T.MeshBasicMaterial({map:tex,transparent:true,alphaTest:.12,depthWrite:false,toneMapped:false});
 materials.set(kind,mat);return mat;
}
