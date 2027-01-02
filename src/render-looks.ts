export const renderLooks=[
 {name:'Base (Flat)',shade:0,outline:0},
 {name:'Cel + Outline'},
 {name:'Global Illumination (GI)',bounce:.82,note:'Live colored bounce-light approximation.'},
 {name:'Dithered · 3D Models',dither:.9,modelDither:true,note:'Ordered dither on foreground 3D models.'},
 {name:'Black & White',monochrome:1,note:'Grayscale ink and shading on 3D models.'},
 {name:'Manga',monochrome:2,shade:1,outline:.012,note:'Black contour lines and screen-tone hatching on 3D models.'},
 {name:'Flat Color',shade:0,outline:0,flat:true,note:'Every 3D model in a few solid colors, without shading.'}
] as const;

export function modelDitherPreset(preset?:number){
 return preset!==undefined&&!!renderLooks[preset]&&'modelDither' in renderLooks[preset];
}

export function flatPreset(preset?:number){
 const look=renderLooks[preset??-1];
 return !!look&&'flat' in look;
}

export const effectDefaults={rim:0,gloss:0,bounce:0,glow:0,ao:0,beams:0,dither:0};

export const defaultCuttleLook={keyAngle:0,shade:1,outline:.007};
// Looks saved without a name used the original menu's order. Those since removed fall back to the default.
const legacyPresets=[0,-1,1,-1,-1,-1,2];
const storageKey='splatformer.cuttle-look.v1';
export const defaultPreset=1;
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

export function readGameLook(key=storageKey):SavedLook|null{
 try{
  const raw=localStorage.getItem(key);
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

export function saveGameLook(look:SavedLook,key=storageKey){
 try{localStorage.setItem(key,JSON.stringify({...look,presetName:renderLooks[look.preset].name}));return true;}
 catch{return false;}
}

/** The look the game last showed, for the Render Lab to open with. */
const shownKey='splatformer.look-shown';
export const readShownLook=()=>readGameLook(shownKey)??readGameLook()??presetLook();
export const saveShownLook=(look:SavedLook)=>saveGameLook(look,shownKey);

export function watchGameLook(update:(look:SavedLook|null)=>void){
 window.addEventListener('storage',event=>{
  if(event.key===storageKey||event.key===null)update(readGameLook());
 });
}
