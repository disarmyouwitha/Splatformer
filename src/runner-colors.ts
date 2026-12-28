// The colours picked for the Inkling in Tune. A part without a pick keeps its usual look.
import {FRIENDLY_INK,type InkPalette} from './ink-palette.ts';

export const runnerParts=[
 {key:'ink',label:'Ink color',own:FRIENDLY_INK.top},
 {key:'eyes',label:'Eyes',own:'#ff7a00'},
 {key:'skin',label:'Skin',own:'#e6a588'},
 {key:'shirt',label:'Shirt',own:'#c5bdb0'},
 {key:'shorts',label:'Shorts',own:'#1c1c1c'},
 {key:'shoes',label:'Shoes',own:'#ff0f87'}
] as const;
export type RunnerPart=typeof runnerParts[number]['key'];
/** `styleInks` holds the picks for ink styles that come in a colour of their own, by style. */
export type RunnerColors=Partial<Record<RunnerPart,string>>&{styleInks?:Record<string,string>};

const key='splatformer.runner-colors';
const isColor=(value:unknown):value is string=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
export function readRunnerColors(stored:string|null):RunnerColors{
 try{
  const raw=JSON.parse(stored??'{}');
  const styles=Object.entries(raw?.styleInks??{}).filter((entry):entry is [string,string]=>isColor(entry[1]));
  return {...Object.fromEntries(runnerParts.flatMap(part=>isColor(raw?.[part.key])?[[part.key,raw[part.key]]]:[])),
   ...(styles.length?{styleInks:Object.fromEntries(styles)}:{})};
 }catch{return {};}
}
export function savedRunnerColors(){try{return readRunnerColors(localStorage.getItem(key));}catch{return {};}}
export function saveRunnerColors(colors:RunnerColors){
 try{localStorage.setItem(key,JSON.stringify(colors));}catch{/* kept for this visit */}
}

const mix=(a:string,b:string,t:number)=>'#'+[1,3,5].map(i=>
 Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
/** The shades the game needs around one picked ink colour. */
export const inkPalette=(top:string):InkPalette=>({top,body:mix(top,'#000000',.18),dark:mix(top,'#000000',.6),
 light:mix(top,'#ffffff',.72)});

/** What gets painted: the picks, with hair, squid form and tank always in the ink's colour. */
export type RunnerPaint=Partial<Record<RunnerPart,string>>&{hair?:string;squid?:string;tank?:string};
/** The colour each part should be painted, or nothing for its original texture. */
export function paintedParts({styleInks:_,...colors}:RunnerColors,top:string):RunnerPaint{
 const ink=top===FRIENDLY_INK.top?undefined:top;
 return {...colors,ink,hair:ink,squid:ink,tank:ink};
}

/** The picked ink colour, or nothing for the usual one. `style` names an ink style that keeps its own pick. */
export const pickedColor=(colors:RunnerColors,
 style?:string)=>style?Object.entries(colors.styleInks??{}).find(([name])=>name===style)?.[1]:colors.ink;
export function pickColor(colors:RunnerColors,color:string|undefined,style?:string){
 if(!style){if(color)colors.ink=color;else delete colors.ink;return;}
 const {[style]:_,...others}=colors.styleInks??{};
 colors.styleInks=color?{...others,[style]:color}:others;
}

/** The colour section of Tune. `shown` gives a part's colour now; `ownStyle` names the ink style if it keeps its own pick. */
export function addColorPanel(parent:HTMLElement,colors:RunnerColors,shown:(part:RunnerPart)=>string,ownStyle:()=>string|undefined,
 changed:()=>void,reset:()=>void){
 const group=document.createElement('fieldset');group.id='runner-colors';
 const heading=document.createElement('legend');heading.textContent='Inkling colors';
 const grid=document.createElement('div');grid.className='runner-colors';
 group.append(heading,grid);
 const rows=runnerParts.map(part=>{
  const row=document.createElement('div');row.className='runner-color';
  const input=document.createElement('input');input.type='color';input.id='runner-'+part.key;
  const label=document.createElement('label');label.htmlFor=input.id;label.textContent=part.label;
  const clear=document.createElement('button');clear.type='button';clear.textContent='↺';
  clear.title='Original color';clear.setAttribute('aria-label',part.label+': '+clear.title.toLowerCase());
  input.addEventListener('input',()=>{
   if(part.key==='ink')pickColor(colors,input.value,ownStyle());else colors[part.key]=input.value;
   changed();
  });
  clear.addEventListener('click',()=>{if(part.key==='ink')pickColor(colors,undefined,ownStyle());else delete colors[part.key];changed();});
  row.append(input,label,clear);grid.append(row);
  return {part,input,clear};
 });
 const note=document.createElement('small');
 const all=document.createElement('button');all.type='button';all.id='runner-reset';all.textContent='Reset look';
 all.title='Default ink style and original colors';
 all.addEventListener('click',()=>{for(const {key} of runnerParts)delete colors[key];delete colors.styleInks;reset();});
 group.append(note,all);
 parent.prepend(group);
 return ()=>{
  const own=ownStyle();
  for(const {part,input,clear} of rows){
   const picked=part.key==='ink'?pickedColor(colors,own):colors[part.key];
   input.value=picked??shown(part.key);
   clear.disabled=!picked;
  }
  note.textContent='Ink color also sets the hair, brows, squid form and ink tank.'+(own?` ${own} remembers its own color.`:'');
 };
}
