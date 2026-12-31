import * as T from 'three';
import type {EnemyKind} from './maps.ts';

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
