import {DEFAULT_PHYSICS,migrateRollHeight,migrateV5Defaults,migrateV6Defaults,physicsSections,validatePhysics,
 migratePhysicsDefaults,type PhysicsTuning,type TuningSwitch} from './physics-tuning';

const STORAGE_KEY='splatformer.physics.v7';
const PREVIOUS_STORAGE_KEY='splatformer.physics.v2';
const LEGACY_STORAGE_KEY='splatformer.physics.v1';
function loadSettings(){
 try{
  const saved=localStorage.getItem(STORAGE_KEY);
  if(saved!==null)return validatePhysics(JSON.parse(saved));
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
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(settings));}catch{}
  return settings;
 }catch{return {...DEFAULT_PHYSICS};}
}
export function createPhysicsConsole(notify:(message:string)=>void){
 const settings=loadSettings();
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
  {section:'Room turn',key:'centerOnTurn',label:'Center on block during turns',tip:'Ease toward the nearest clear block center on grounded turns.'},
  {section:'Movement',key:'climbTopOnly',label:'Swim up top-only walls',tip:'Press Up in squid form to climb friendly ink on a top-only wall.'},
  {section:'Movement',key:'strictTopOnlyClimb',label:'Require steering into top-only climbs',tip:'Require swimming toward the wall and reaching the Wall climb · stick up threshold.'},
  {section:'Movement',key:'blockCoveredInk',label:'Block ink on covered edges',tip:'Shots pass through internal seams and paint exposed faces at the impact depth.'},
  {section:'Movement',key:'inkPastLedges',label:'Shoot up past off-depth ledges',tip:'Upward player shots pass beneath ledges outside their lane. Walls and ceilings in the shot’s lane still stop ink.'},
  {section:'Jumps',key:'dropThrough',label:'Drop to a lower surface',tip:'Enable dropping to a reachable floor below you.'},
  {section:'Jumps',key:'dropWithJump',label:'Down + B to drop',tip:'Hold Down and press Jump (B on controller, Space or Right Shift on keyboard). This replaces the hold timer.'},
  {section:'Jumps',key:'frontDropsOnly',label:'Drop on your side of walls',tip:'Drop onto a reachable floor on your side of the wall. If you start behind the wall, you stay behind it.'},
  {section:'Jumps',key:'frontSidesOnly',label:'Side entry only in front of objects',tip:'Require space on the camera side to pass a wall, plus a floor in that lane when walking or swimming along the ground.'},
  {section:'Jumps',key:'upJumpAssist',label:'Up + Jump assist (+0.2 m)',tip:'Hold Up at takeoff for extra jump height.'}
 ] as const;
 const checks=new Map<TuningSwitch,HTMLInputElement>();
 for(const section of physicsSections){
  const group=document.createElement('fieldset');
  const heading=document.createElement('legend');heading.textContent=section.name;group.append(heading);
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
 function setOpen(open:boolean){
  panel.hidden=!open;toggleButton.setAttribute('aria-expanded',String(open));
  if(!open&&panel.contains(document.activeElement))toggleButton.focus();
 }
 function toggle(){setOpen(panel.hidden);}
 toggleButton.addEventListener('click',toggle);
 document.getElementById('physics-close')!.addEventListener('click',()=>setOpen(false));
 document.getElementById('physics-reset')!.addEventListener('click',()=>{
  Object.assign(settings,DEFAULT_PHYSICS);
  for(const [key,input] of checks)input.checked=!!settings[key];
  for(const key of entries.keys())sync(key);
  save();notify('DEFAULT SETTINGS RESTORED');
 });
 document.getElementById('physics-copy')!.addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText(JSON.stringify(settings,null,2));notify('SETTINGS COPIED');}
  catch{notify('COULD NOT COPY SETTINGS');}
 });
 /** The checkboxes for these are in the page itself. */
 function setSwitch(key:TuningSwitch,on:boolean){
  settings[key]=Number(on);
  save();
 }
 return {settings,toggle,setSwitch,close:()=>setOpen(false),isOpen:()=>!panel.hidden};
}
