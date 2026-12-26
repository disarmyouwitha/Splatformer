import * as T from 'three';
import {inklingDither,monochromeFinish,monochromeMode} from './model-look.ts';
import {modelDitherPreset,type SavedLook} from './render-looks.ts';

export const inkFinishes=['Match look','Team colors','Liquid glass','Metallic flecks','Pearlescent','Neon','Dithered','Black & White','Manga'] as const;
export type InkFinish=typeof inkFinishes[number];
export const inkUniforms={
 inklingDitherStrength:{value:0},modelMonochrome:{value:0},inkFinish:{value:0},inkTime:{value:0}
};

export function setInkFinish(mode:InkFinish,look:SavedLook){
 const match=mode==='Match look';
 inkUniforms.inklingDitherStrength.value=match&&modelDitherPreset(look.preset)?look.dither:mode==='Dithered'?.9:0;
 inkUniforms.modelMonochrome.value=match?monochromeMode(look.preset):mode==='Manga'?2:mode==='Black & White'?1:0;
 inkUniforms.inkFinish.value=mode==='Metallic flecks'?4:mode==='Liquid glass'?1:mode==='Pearlescent'?2:mode==='Neon'?3:
  match&&look.gloss>.3?1:match&&look.glow>.3?3:0;
}

export const inkShader=`
 uniform float inklingDitherStrength;
 uniform float modelMonochrome;
 uniform float inkFinish;
 uniform float inkTime;
 vec3 finishInk(vec3 col,vec2 coord){
  // Preserve ownership in monochrome with different tones and screen patterns.
  float violet=step(col.r+.02,col.b);
  float green=step(col.r+.02,col.g)*(1.-violet);
  if(inkFinish>0.){
   float ripple=sin(coord.x*7.+coord.y*4.+inkTime*1.6)+.38*sin(coord.x*17.-coord.y*13.-inkTime*2.);
   float shine=smoothstep(.91,1.32,ripple);
   if(inkFinish<1.5){
    col=col*(.88+.12*ripple)+vec3(.85,.95,1.)*shine*.72;
   }else if(inkFinish<2.5){
    vec3 pearl=.5+.5*cos(vec3(0.,2.1,4.2)+coord.x*2.3+coord.y*5.+inkTime*.8);
    col=mix(col,pearl,.32)+shine*.55;
   }else if(inkFinish>3.5){
    vec2 grid=coord*28.;
    vec2 id=floor(grid);
    float seed=fract(52.982*fract(dot(id,vec2(.06711,.00584))));
    float flicker=pow(.5+.5*cos(seed*82.+inkTime*2.4),5.);
    float size=max(.18,min(.37,length(fwidth(grid))*.6));
    float flake=1.-smoothstep(size*.45,size,length(fract(grid)-.5));
    vec3 metal=mix(vec3(1.,.68,.25),vec3(.64,.93,1.),step(.87,seed));
    col=col*(.94+.08*ripple)+shine*.22+metal*flake*step(.73,seed)*(.48+flicker*1.7);
   }else{
    vec3 neon=violet>.5?vec3(.52,.035,1.):green>.5?vec3(.20,1.,.025):vec3(1.,.15,.015);
    col=mix(col,neon,.74)*1.34+shine*.6;
    col+=vec3(1.)*smoothstep(.68,.95,min(col.r,min(col.g,col.b)));
   }
  }
  if(modelMonochrome>0.){
   float tone=dot(col,vec3(.2126,.7152,.0722));
   col=vec3(violet>.5?tone*.35:green>.5?.24+tone*.33:.46+tone*.54);
  }
  ${inklingDither}
  ${monochromeFinish}
  if(modelMonochrome>0.){
   float stripe=step(.55,fract((gl_FragCoord.x-gl_FragCoord.y)/7.));
   float dotPattern=step(1.45,length(mod(gl_FragCoord.xy,6.)-3.));
   if(modelMonochrome>1.5)col=mix(col,vec3(.31),violet*.68);
   col*=mix(1.,.22,violet*stripe+green*dotPattern);
  }
  return col;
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
