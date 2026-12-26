import * as T from 'three';
import {inkMatchUniforms} from './ink-match-look';
import {inkFinishes,labInkFinishes,liquidLighting,matchColorsMode,type InkFinish} from './ink-material';

export {inkFinishes,type InkFinish};
export const inkUniforms={...inkMatchUniforms,inkFinish:{value:Number(matchColorsMode)}};
const legacy:Record<string,InkFinish>={
 'Liquid glass':'Wet gloss',Pearlescent:'Opal',Neon:'Neon gel'
};
export function savedInkFinish(stored:string|null):InkFinish{
 return inkFinishes.find(finish=>finish===stored)??(stored&&Object.hasOwn(legacy,stored)?legacy[stored]:'Match colors');
}
export function setInkFinish(mode:InkFinish){
 inkUniforms.inkFinish.value=mode==='Original'?-1:mode==='Match colors'?matchColorsMode:labInkFinishes.indexOf(mode);
}

// Flat ink particles use an approximation of the rounded surface normal.
export const inkShader=`
 uniform int inkFinish;
 ${liquidLighting}
 vec3 finishInk(vec3 col,vec2 coord){
  if(inkFinish<0)return col;
  vec2 ripple=sin(coord*15.+cos(coord.yx*13.));
  vec3 n=normalize(vec3(ripple*.20,1.));
  vec3 lit=shadeLiquid(col,n,vec3(0.,0.,1.),vec3(coord*.5,0.),inkFinish);
  return inkFinish==${matchColorsMode}?lit:mix(col,lit,.72);
 }
`;

export function styleInk(material:T.MeshBasicMaterial){
 const original=material.onBeforeCompile;
 material.onBeforeCompile=(shader,renderer)=>{
  original.call(material,shader,renderer);
  Object.assign(shader.uniforms,inkUniforms);
  shader.vertexShader='varying vec2 inkWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',`
   #include <project_vertex>
   inkWorld=(modelMatrix*vec4(transformed,1.)).xy;
   #ifdef USE_INSTANCING
    inkWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xy;
   #endif`);
  shader.fragmentShader=inkShader+'varying vec2 inkWorld;\n'+shader.fragmentShader.replace(
   '#include <opaque_fragment>','outgoingLight=finishInk(outgoingLight,inkWorld);\n#include <opaque_fragment>');
 };
 material.customProgramCacheKey=()=> 'ink-finish:'+original.toString();
 return material;
}
