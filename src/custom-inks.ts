// Inks made in the Render Lab: a texture, a colour and slider settings, saved under a name.
export type InkTune={size:number;bumps:number;shine:number;edge:number;flecks:number;glitter:number;depth:number;bright:number;vivid:number;
 speed:number;blend:number;second:string};
export type TuneKey=Exclude<keyof InkTune,'second'>;
export type CustomInk<F extends string=string>={name:string;finish:F;color:string;tune:InkTune};

/** Settings that leave a texture exactly as it was designed. */
export const plainTune:Readonly<InkTune>={size:1,bumps:0,shine:1,edge:1,flecks:1,glitter:0,depth:1,bright:1,vivid:1,speed:1,blend:0,
 second:'#ffffff'};
export const tuneRanges:Record<TuneKey,readonly [min:number,max:number]>={
 size:[.4,2.5],bumps:[0,1],shine:[0,2],edge:[0,2.5],flecks:[0,2],glitter:[0,1],depth:[0,1.6],bright:[.4,1.8],vivid:[0,1.8],speed:[0,3],
  blend:[0,1]
};
export const tuneKeys=Object.keys(tuneRanges) as TuneKey[];
export const isPlain=(tune:InkTune)=>tuneKeys.every(key=>tune[key]===plainTune[key]);

const isColor=(value:unknown):value is string=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
export const inkNameLength=24;
export function readTune(raw:unknown):InkTune{
 const from=(raw&&typeof raw==='object'?raw:{}) as Record<string,unknown>;
 const tune={...plainTune};
 for(const key of tuneKeys){
  const value=from[key],[min,max]=tuneRanges[key];
  if(typeof value==='number'&&Number.isFinite(value))tune[key]=Math.min(max,Math.max(min,value));
 }
 if(isColor(from.second))tune.second=from.second;
 return tune;
}
/** `finishes` are the built-in styles: the textures to build on, and names that are taken. */
export function readCustomInks<F extends string>(stored:string|null,finishes:readonly F[]):CustomInk<F>[]{
 let list:unknown;
 try{list=JSON.parse(stored??'[]');}catch{return [];}
 if(!Array.isArray(list))return [];
 const taken=new Set<string>(finishes),inks:CustomInk<F>[]=[];
 for(const raw of list){
  const finish=finishes.find(f=>f===raw?.finish),name=typeof raw?.name==='string'?raw.name.trim().slice(0,inkNameLength):'';
  if(!finish||!name||taken.has(name)||!isColor(raw.color))continue;
  taken.add(name);inks.push({name,finish,color:raw.color,tune:readTune(raw.tune)});
 }
 return inks;
}
/** The wanted name, numbered if another ink already has it. */
export function freeInkName(wanted:string,taken:readonly string[]){
 const name=wanted.trim().slice(0,inkNameLength).trim()||'My ink';
 for(let n=1;;n++){
  const end=n>1?' '+n:'',next=name.slice(0,inkNameLength-end.length)+end;
  if(!taken.includes(next))return next;
 }
}
