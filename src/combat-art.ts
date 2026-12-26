import * as T from 'three';
import {INKLING_SOURCE} from './inkling-atlas.ts';
import type {EnemyKind} from './maps.ts';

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
const chumHeight=1.75;

export const enemyStats:Record<EnemyKind,{hp:number;width:number;height:number;range:number;name:string}>={
 drone:{hp:5,width:1.42,height:1.14,range:11,name:'Security drone'},
 rival:{hp:8,width:2.05,height:1.85,range:12,name:'Octoling'},
 sentry:{hp:6,width:2.15,height:1.8,range:19,name:'Octosniper'},
 lobber:{hp:8,width:2.1,height:1.7,range:14,name:'Mortar pod'},
 smallfry:{hp:3,width:.47*chumHeight/(4*.44),height:chumHeight/4,range:7.5,name:'Smallfry'},
 chum:{hp:7,width:1.58,height:chumHeight,range:7,name:'Chum'},
 cohock:{hp:17,width:3.14*chumHeight*2/3.55,height:chumHeight*2,range:7,name:'Cohock'},
 goldie:{hp:3,width:.72,height:.8,range:7.5,name:'Goldie'},
 maws:{hp:18,width:2.6,height:2.4,range:8,name:'Maws'},
 scrapper:{hp:14,width:2.1,height:1.95,range:9,name:'Scrapper'},
 boss:{hp:42,width:4.3,height:3.2,range:19,name:'Pressure guardian'}
};
/**
 * Recolor the enemy team's saturated orange ink artwork to violet at render time.
 * Keep neutral metal, dark outlines, and low-saturation skin tones intact.
 */
export function enemySpriteMaterial(texture:T.Texture,alphaTest:number){
 const material=new T.MeshBasicMaterial({map:texture,transparent:true,alphaTest,depthWrite:false,toneMapped:false});
 material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec3 inkSource=pow(max(diffuseColor.rgb,vec3(0.0)),vec3(1.0/2.2));
   float inkMaximum=max(inkSource.r,max(inkSource.g,inkSource.b));
   float inkMinimum=min(inkSource.r,min(inkSource.g,inkSource.b));
   float inkSaturation=(inkMaximum-inkMinimum)/max(inkMaximum,.001);
   float inkMask=smoothstep(.40,.68,inkSaturation)*smoothstep(.04,.24,inkSource.r-inkSource.b)*smoothstep(-.025,.075,inkSource.r-inkSource.g);
   vec3 inkViolet=mix(vec3(inkMaximum),vec3(inkMaximum*.63,inkMaximum*.24,inkMaximum),inkSaturation);
   diffuseColor.rgb=pow(mix(inkSource,inkViolet,inkMask),vec3(2.2));
  `);
 };
 material.customProgramCacheKey=()=> 'enemy-violet-ink-v1';
 return material;
}
const materials=new Map<EnemyKind,T.MeshBasicMaterial>();
export function enemyMaterial(kind:EnemyKind){
 const cached=materials.get(kind);if(cached)return cached;
 const tex=new T.TextureLoader().load('/characters/enemies/'+kind+'.png');tex.colorSpace=T.SRGBColorSpace;
 const mat=enemySpriteMaterial(tex,.12);
 materials.set(kind,mat);return mat;
}
