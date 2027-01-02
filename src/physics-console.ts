import {DEFAULT_PHYSICS,FINAL_DEPTH,depthNames,migrateRollHeight,migrateV5Defaults,migrateV6Defaults,physicsSections,validatePhysics,
 migratePhysicsDefaults,type PhysicsTuning,type TuningSwitch} from './physics-tuning';

const STORAGE_KEY='splatformer.physics.v8';
const PREVIOUS_STORAGE_KEY='splatformer.physics.v2';
const LEGACY_STORAGE_KEY='splatformer.physics.v1';
/** What a new player starts with. */
const defaults:PhysicsTuning={...DEFAULT_PHYSICS,fezDepth:FINAL_DEPTH};
function loadSettings(){
 try{
  const saved=localStorage.getItem(STORAGE_KEY);
  if(saved!==null)return validatePhysics(JSON.parse(saved));
 }catch{return {...defaults};}
 // Until v7 there was no FINAL, so everybody starts on it once.
 return {...olderSettings(),fezDepth:FINAL_DEPTH};
}
function olderSettings(){
 try{
  const v7=localStorage.getItem('splatformer.physics.v7');
  if(v7!==null)return validatePhysics(JSON.parse(v7));
  const v6=localStorage.getItem('splatformer.physics.v6');
  if(v6!==null)return migrateV6Defaults(validatePhysics(JSON.parse(v6)));
  const v5=localStorage.getItem('splatformer.physics.v5');
  if(v5!==null)return migrateV5Defaults(validatePhysics(JSON.parse(v5)));
  const v4=localStorage.getItem('splatformer.physics.v4');
  if(v4!==null){
   const settings=validatePhysics(JSON.parse(v4));
   if(settings.characterAngle===52)settings.characterAngle=DEFAULT_PHYSICS.characterAngle;
   return migrateV5Defaults(settings);
  }
  const prior=localStorage.getItem('splatformer.physics.v3');
  const previous=localStorage.getItem(PREVIOUS_STORAGE_KEY);
  const settings=prior!==null?migratePhysicsDefaults(JSON.parse(prior)):previous===null
   ?migratePhysicsDefaults(JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY)||'null'))
   :migrateRollHeight(JSON.parse(previous));
  return settings;
 }catch{return {...DEFAULT_PHYSICS};}
}
/** Loads the saved settings into `settings`, and changes them there. */
export function createPhysicsConsole(notify:(message:string)=>void,settings:PhysicsTuning){
 Object.assign(settings,loadSettings());
 const panel=document.getElementById('physics-console')!;
 const toggleButton=document.getElementById('physics-toggle') as HTMLButtonElement;
 const controls=document.getElementById('physics-controls')!;
 const entries=new Map<keyof PhysicsTuning,{input:HTMLInputElement;output:HTMLOutputElement;unit:string}>();
 const save=()=>{try{localStorage.setItem(STORAGE_KEY,JSON.stringify(settings));}catch{}};
 function sync(key:keyof PhysicsTuning){
  const entry=entries.get(key)!;
  entry.input.value=String(settings[key]);
  entry.output.value=Number(settings[key].toFixed(2))+(entry.unit==='°'?'°':entry.unit?' '+entry.unit:'');
 }
 const options=[
  {section:'Room turn',key:'lockRoom',label:'Lock this room',tip:'On, the whole level stays as it is and cannot be turned. Off, you can turn it at any time, monsters or not. Respawning still turns it back to South.'},
  {section:'Movement',key:'depthDebug',label:'Depth debug',tip:'Shows the room from above, her lane, and why other lanes were turned down.'},
  {section:'Jumps',key:'upJumpAssist',label:'Up + Jump assist (+0.2 m)',tip:'Hold Up at takeoff for extra jump height.'}
 ] as const;
 const depthMenu=document.createElement('select');
 const checks=new Map<TuningSwitch,HTMLInputElement>();
 for(const section of physicsSections){
  const group=document.createElement('fieldset');
  const heading=document.createElement('legend');heading.textContent=section.name;group.append(heading);
  if(section.name==='Movement')group.append(depthRow());
  for(const {key,label,tip} of options.filter(option=>option.section===section.name)){
   const row=document.createElement('div');
   row.className='physics-row';
   const input=document.createElement('input');
   input.type='checkbox';
   input.id='tuning-'+key;
   input.checked=!!settings[key];
   input.onchange=()=>{setSwitch(key,input.checked);input.blur();};
   const caption=document.createElement('label');
   caption.htmlFor=input.id;
   caption.textContent=label;
   caption.title=tip;
   row.append(caption,input);
   group.append(row);
   checks.set(key,input);
  }
  for(const control of section.controls){
   const row=document.createElement('div');row.className='physics-row';
   const label=document.createElement('label');label.htmlFor='tuning-'+control.key;label.textContent=control.label;
   if(control.key==='climbThreshold')label.title='Minimum upward left-stick input to climb. The same threshold applies to rolls catching walls at another depth.';
   const output=document.createElement('output');output.htmlFor=label.htmlFor;
   const input=document.createElement('input');input.type='range';input.id=label.htmlFor;
   input.min=String(control.min);input.max=String(control.max);input.step=String(control.step);
   entries.set(control.key,{input,output,unit:control.unit});
   sync(control.key);
   input.addEventListener('input',()=>{settings[control.key]=input.valueAsNumber;sync(control.key);save();});
   row.append(label,output,input);
   group.append(row);
  }
  controls.append(group);
 }
 function depthRow(){
  const row=document.createElement('div'),caption=document.createElement('label');
  row.className='physics-row';
  depthMenu.id=caption.htmlFor='tuning-fezDepth';caption.textContent='Depth';
  caption.title='FEZ: the view is flat. Full blocks stop her at any depth, and whatever covers part of her is in her way. '+
   'OURS: depth is real, and nothing behind her is in her way. FINAL: FEZ, but she can go by behind a top-only block while part of her shows.';
  depthMenu.append(...depthNames.map(({value,name})=>new Option(name,String(value))));
  depthMenu.value=String(settings.fezDepth);
  depthMenu.onchange=()=>{setDepth(Number(depthMenu.value));depthMenu.blur();};
  row.append(caption,depthMenu);
  return row;
 }
 function setDepth(value:number){settings.fezDepth=value;depthMenu.value=String(value);save();}
 function setOpen(open:boolean){
  panel.hidden=!open;toggleButton.setAttribute('aria-expanded',String(open));
  if(!open&&panel.contains(document.activeElement))toggleButton.focus();
 }
 function toggle(){setOpen(panel.hidden);}
 toggleButton.addEventListener('click',toggle);
 document.getElementById('physics-close')!.addEventListener('click',()=>setOpen(false));
 document.getElementById('physics-reset')!.addEventListener('click',()=>{
  Object.assign(settings,defaults);depthMenu.value=String(settings.fezDepth);
  for(const [key,input] of checks)input.checked=!!settings[key];
  for(const key of entries.keys())sync(key);
  save();notify('DEFAULT SETTINGS RESTORED');
 });
 document.getElementById('physics-copy')!.addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText(JSON.stringify(settings,null,2));notify('SETTINGS COPIED');}
  catch{notify('COULD NOT COPY SETTINGS');}
 });
 /** Some of these have their checkbox in the page itself. */
 function setSwitch(key:TuningSwitch,on:boolean){
  settings[key]=Number(on);
  const check=checks.get(key);
  if(check)check.checked=on;
  save();
 }
 return {settings,toggle,setSwitch,setDepth,close:()=>setOpen(false),isOpen:()=>!panel.hidden};
}
