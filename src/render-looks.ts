export const renderLooks=[
 {name:'Base (Flat)',shade:0,outline:0},
 {name:'Cel Shaded',outline:0},
 {name:'Cel + Outline'},
 {name:'Rim Light',rim:.78},
 {name:'Specular Highlights',gloss:.84},
 {name:'Global Illumination (GI)',bounce:.82,note:'Live colored bounce-light approximation.'},
 {name:'Ink-Enhanced',rim:.49,gloss:.42,glow:.85},
 {name:'MToon · Inkling Girl',keyAngle:-18,shade:.85,outline:.006,rim:.28,gloss:.18,bounce:.12},
 {name:'Dithered · 3D Models',dither:.9,modelDither:true,note:'Ordered dither on foreground 3D models.'},
 {name:'Black & White',monochrome:1,note:'Grayscale ink and shading on 3D models.'},
 {name:'Manga',monochrome:2,shade:1,outline:.012,note:'Black contour lines and screen-tone hatching on 3D models.'}
] as const;

export function modelDitherPreset(preset?:number){
 return preset!==undefined&&!!renderLooks[preset]&&'modelDither' in renderLooks[preset];
}

export const effectDefaults={rim:0,gloss:0,bounce:0,glow:0,ao:0,beams:0,dither:0};

export const defaultCuttleLook={keyAngle:0,shade:1,outline:.007};
// Saved looks before the preset removal used the original menu indices.
const legacyPresets=[0,1,2,3,4,-1,5,-1,-1,-1,-1,6,7];
const storageKey='splatformer.cuttle-look.v1';
export const defaultPreset=2;
export const lookRanges={
 keyAngle:[-180,180],shade:[0,1],outline:[0,.018],
 rim:[0,1],gloss:[0,1],bounce:[0,1],glow:[0,1],
 ao:[0,1],beams:[0,1],dither:[0,1]
} as const;
export const lookKeys=Object.keys(lookRanges) as (keyof typeof lookRanges)[];
export type SavedLook=typeof defaultCuttleLook&typeof effectDefaults&{preset:number;wireframe:boolean};

export function presetLook(preset=defaultPreset):SavedLook{
 const selected:Partial<SavedLook>&{name:string}=renderLooks[preset]??renderLooks[defaultPreset];
 const look={...defaultCuttleLook,...effectDefaults,preset,wireframe:false};
 for(const key of lookKeys)look[key]=selected[key]??look[key];
 return look;
}

export function nextRenderPreset(current:number){
 return (current+1)%renderLooks.length;
}

export function readGameLook():SavedLook|null{
 try{
  const raw=localStorage.getItem(storageKey);
  if(!raw)return null;
  const data=JSON.parse(raw);
  if(!data||!Number.isInteger(data.preset))return null;
  const preset=typeof data.presetName==='string'
   ?renderLooks.findIndex(look=>look.name===(data.presetName==='Dithered · Inkling Only'?'Dithered · 3D Models':data.presetName))
   :legacyPresets[data.preset];
  if(!renderLooks[preset])return null;
  const look=presetLook(preset);
  for(const key of lookKeys){
   if(typeof data[key]!=='number'||!Number.isFinite(data[key]))continue;
   const [min,max]=lookRanges[key];
   look[key]=Math.max(min,Math.min(max,data[key]));
  }
  look.wireframe=data.wireframe===true;
  return look;
 }catch{return null;}
}

export function saveGameLook(look:SavedLook){
 try{localStorage.setItem(storageKey,JSON.stringify({...look,presetName:renderLooks[look.preset].name}));return true;}
 catch{return false;}
}

export function watchGameLook(update:(look:SavedLook|null)=>void){
 window.addEventListener('storage',event=>{
  if(event.key===storageKey||event.key===null)update(readGameLook());
 });
}
