import * as T from 'three';
import {inkMatchUniforms} from './ink-match-look';
import {inkFinishes,labInkFinishes,liquidLighting,matchLookMode,setTune,signatureInks,tuneUniforms,type InkFinish} from './ink-material';
import {plainTune,readCustomInks,type CustomInk} from './custom-inks';
import {FRIENDLY_INK,playerInk} from './ink-palette';
import {inkPalette,pickedColor,type RunnerColors} from './runner-colors';

export {inkFinishes,type InkFinish};

export const customInksKey='splatformer.custom-inks';
export type SavedInk=CustomInk<InkFinish>;
const readSavedInks=()=>{try{return readCustomInks(localStorage.getItem(customInksKey),inkFinishes);}catch{return [];}};
let savedInks:SavedInk[]=readSavedInks();
export const customInks=():readonly SavedInk[]=>savedInks;
export const refreshCustomInks=()=>{savedInks=readSavedInks();};
/** Whether the browser kept them. */
export function saveCustomInks(inks:SavedInk[]){
 savedInks=inks;
 try{localStorage.setItem(customInksKey,JSON.stringify(inks));return true;}catch{return false;}
}
export const customInk=(name:string)=>savedInks.find(ink=>ink.name===name);
/** Every ink to choose from: the built-in styles, then the saved ones. */
export const inkChoices=():string[]=>[...inkFinishes,...savedInks.map(ink=>ink.name)];
const signature=(mode:string)=>signatureInks[mode as InkFinish];
export const finishMode=(finish:InkFinish)=>finish==='Original'?-1:finish==='Match look'?matchLookMode:labInkFinishes.indexOf(finish);

const plainUniforms=tuneUniforms();
export const inkUniforms={...inkMatchUniforms,...tuneUniforms(),inkFinish:{value:Number(matchLookMode)}};
/** The style of every ink but the runner's: the same one, unless it belongs to the runner's colour. */
export const rivalFinish={value:Number(matchLookMode)};
const legacy:Record<string,InkFinish>={
 'Match colors':'Match look','Liquid glass':'Wet gloss',Pearlescent:'Opal',Neon:'Neon gel','Blue glitter':'Glitter',
  'Pink chrome':'Rose gold'
};
export function savedInkFinish(stored:string|null):string{
 return inkChoices().find(choice=>choice===stored)??(stored&&Object.hasOwn(legacy,stored)?legacy[stored]:'Match look');
}
export const inkKey='splatformer.ink-finish';
/** The style picked in the game. */
export function currentInkFinish(){
 try{return savedInkFinish(localStorage.getItem(inkKey));}catch{return savedInkFinish(null);}
}
/** The style's name if it keeps a pick of its own. Glitter shares the general one. */
export const ownStyle=(mode:string)=>customInk(mode)||mode!=='Glitter'&&signature(mode)?mode:undefined;
/** Which colour a style is seen in: the one picked for it, or else its usual one. */
export function inkFor(mode:string,colors:RunnerColors){
 const picked=pickedColor(colors,ownStyle(mode))??customInk(mode)?.color;
 return picked?inkPalette(picked):signature(mode)??FRIENDLY_INK;
}
export function setInkFinish(mode:string,colors:RunnerColors={}){
 const custom=customInk(mode);
 inkUniforms.inkFinish.value=finishMode(custom?.finish??mode as InkFinish);
 setTune(inkUniforms,custom?.tune??plainTune);
 rivalFinish.value=custom||signature(mode)?matchLookMode:inkUniforms.inkFinish.value;
 Object.assign(playerInk,inkFor(mode,colors));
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
  return inkFinish==${matchLookMode}?lit:mix(col,lit,.72);
 }
`;

export function styleInk(material:T.MeshBasicMaterial){
 const original=material.onBeforeCompile;
 material.onBeforeCompile=(shader,renderer)=>{
  original.call(material,shader,renderer);
  // Flat specks can be anyone's ink, so they carry their colour and skip the runner's special styles.
  Object.assign(shader.uniforms,inkUniforms,plainUniforms,{inkFinish:rivalFinish});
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
