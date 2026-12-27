import * as T from 'three';
import {inkMatchUniforms} from './ink-match-look';
import {inkFinishes,labInkFinishes,liquidLighting,matchColorsMode,signatureInks,type InkFinish} from './ink-material';
import {FRIENDLY_INK,playerInk} from './ink-palette';
import {inkPalette} from './runner-colors';

export {inkFinishes,type InkFinish};
export const inkUniforms={...inkMatchUniforms,inkFinish:{value:Number(matchColorsMode)}};
/** The style of every ink but the runner's: the same one, unless it belongs to the runner's colour. */
export const rivalFinish={value:Number(matchColorsMode)};
const legacy:Record<string,InkFinish>={
 'Liquid glass':'Wet gloss',Pearlescent:'Opal',Neon:'Neon gel','Blue glitter':'Glitter','Pink chrome':'Rose gold'
};
export function savedInkFinish(stored:string|null):InkFinish{
 return inkFinishes.find(finish=>finish===stored)??(stored&&Object.hasOwn(legacy,stored)?legacy[stored]:'Match colors');
}
/** Which colour a style is seen in: its own, or else the one picked in Tune. Glitter gives way to a pick. */
export const inkFor=(mode:InkFinish,picked?:string)=>picked&&(mode==='Glitter'||!signatureInks[mode])?inkPalette(picked):signatureInks[mode]??FRIENDLY_INK;
export function setInkFinish(mode:InkFinish,picked?:string){
 inkUniforms.inkFinish.value=mode==='Original'?-1:mode==='Match colors'?matchColorsMode:labInkFinishes.indexOf(mode);
 rivalFinish.value=signatureInks[mode]?matchColorsMode:inkUniforms.inkFinish.value;
 Object.assign(playerInk,inkFor(mode,picked));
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
  // Flat specks can be anyone's ink, so they carry their colour and skip the runner's special styles.
  Object.assign(shader.uniforms,inkUniforms,{inkFinish:rivalFinish});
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
