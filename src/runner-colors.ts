// The colours picked for the Inkling in Tune. A part without a pick keeps its usual look.
import {FRIENDLY_INK,type InkPalette} from './ink-palette.ts';

export const runnerParts=[
 {key:'ink',label:'Ink',own:FRIENDLY_INK.top,follows:false},
 {key:'hair',label:'Hair & brows',own:FRIENDLY_INK.top,follows:true},
 {key:'squid',label:'Squid form',own:FRIENDLY_INK.top,follows:true},
 {key:'tank',label:'Ink tank',own:FRIENDLY_INK.top,follows:true},
 {key:'eyes',label:'Eyes',own:'#ff7a00',follows:false},
 {key:'skin',label:'Skin',own:'#e6a588',follows:false},
 {key:'shirt',label:'Shirt',own:'#c5bdb0',follows:false},
 {key:'shorts',label:'Shorts',own:'#1c1c1c',follows:false},
 {key:'shoes',label:'Shoes',own:'#ff0f87',follows:false}
] as const;
export type RunnerPart=typeof runnerParts[number]['key'];
export type RunnerColors=Partial<Record<RunnerPart,string>>;

const key='splatformer.runner-colors';
const isColor=(value:unknown):value is string=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
export function readRunnerColors(stored:string|null):RunnerColors{
 try{
  const raw=JSON.parse(stored??'{}');
  return Object.fromEntries(runnerParts.flatMap(part=>isColor(raw?.[part.key])?[[part.key,raw[part.key]]]:[]));
 }catch{return {};}
}
export function savedRunnerColors(){try{return readRunnerColors(localStorage.getItem(key));}catch{return {};}}
export function saveRunnerColors(colors:RunnerColors){try{localStorage.setItem(key,JSON.stringify(colors));}catch{/* kept for this visit */}}

const mix=(a:string,b:string,t:number)=>'#'+[1,3,5].map(i=>
 Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
/** The shades the game needs around one picked ink colour. */
export const inkPalette=(top:string):InkPalette=>({top,body:mix(top,'#000000',.18),dark:mix(top,'#000000',.6),light:mix(top,'#ffffff',.72)});

/** The colour each part should be painted, or nothing for its original texture.
 * Hair, squid and tank go along with the ink until they are given a colour. */
export function paintedParts(colors:RunnerColors,ink:string):RunnerColors{
 const painted={...colors};
 for(const {key,follows} of runnerParts)if(follows&&!painted[key]&&ink!==FRIENDLY_INK.top)painted[key]=ink;
 painted.ink=ink===FRIENDLY_INK.top?undefined:ink;
 return painted;
}

/** The colour section of Tune. `shown` gives the colour a part has while nothing is picked for it. */
export function addColorPanel(parent:HTMLElement,colors:RunnerColors,shown:(part:RunnerPart)=>string,changed:()=>void){
 const group=document.createElement('fieldset');group.id='runner-colors';
 const heading=document.createElement('legend');heading.textContent='Inkling colors';
 const grid=document.createElement('div');grid.className='runner-colors';
 group.append(heading,grid);
 const rows=runnerParts.map(part=>{
  const row=document.createElement('div');row.className='runner-color';
  const input=document.createElement('input');input.type='color';input.id='runner-'+part.key;
  const label=document.createElement('label');label.htmlFor=input.id;label.textContent=part.label;
  const clear=document.createElement('button');clear.type='button';clear.textContent='↺';
  clear.title=part.follows?'Match the ink':'Original color';clear.setAttribute('aria-label',part.label+': '+clear.title.toLowerCase());
  input.addEventListener('input',()=>{colors[part.key]=input.value;changed();});
  clear.addEventListener('click',()=>{delete colors[part.key];changed();});
  row.append(input,label,clear);grid.append(row);
  return {part,input,clear};
 });
 const note=document.createElement('small');
 note.textContent='Hair, squid and tank match the ink until you pick them. Glitter uses your ink color; inks like Molten rock keep their own.';
 group.append(note);
 parent.prepend(group);
 return ()=>{for(const {part,input,clear} of rows){input.value=colors[part.key]??shown(part.key);clear.disabled=!colors[part.key];}};
}
