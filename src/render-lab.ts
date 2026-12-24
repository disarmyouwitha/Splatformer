import {InklingAtlas} from './inkling-atlas';
import {defaultCuttleLook,type LiveCuttle,type CuttleFrame} from './cuttle-live';
import {InkTank} from './ink-tank';
import {SplatBombModel} from './splat-bomb-model';
import type {CuttleWeapon} from './cuttle-weapons';
import {FriendAliasRoll} from './friendalias-roll';
import {atlasFrame,inklingLabFrame} from './inkling-motion';
import * as T from 'three';
import {effectDefaults,renderLooks} from './render-looks';
import {RenderLookPass} from './render-look-pass';
import './render-lab.css';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const canvas=$<HTMLCanvasElement>('preview');
const renderer=new T.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.NoToneMapping;
const lookPass=new RenderLookPass();
const scene=new T.Scene();scene.background=new T.Color(0x51435f);

const camera=new T.OrthographicCamera(-1.5,1.5,1.5,-1.5,.1,10);camera.position.set(0,.8,5);
const guest=new InklingAtlas(),rollArt=new FriendAliasRoll();
const bombDisplay=new SplatBombModel();
bombDisplay.group.position.set(0,.76,1.62);
bombDisplay.group.scale.setScalar(1.45);
bombDisplay.group.visible=false;
const tankDisplay=new InkTank();
tankDisplay.group.position.set(0,.76,1.62);
tankDisplay.group.scale.setScalar(2.2);
tankDisplay.group.visible=false;
scene.add(guest.mesh,rollArt.mesh,bombDisplay.group,tankDisplay.group);
const motion=$<HTMLSelectElement>('motion'),cadence=$<HTMLSelectElement>('cadence');
const style=$<HTMLSelectElement>('style');
const labWeapon=$<HTMLSelectElement>('labWeapon');
const isLiveStyle=()=>style.value==='mtoon3d';
let time=0,last=performance.now();
let live:LiveCuttle|undefined,liveLoad:Promise<void>|undefined,blaster:T.Object3D|undefined;
const modelControls=$<HTMLFormElement>('modelControls'),modelView=$<HTMLSelectElement>('modelView');
const value=(id:string)=>$<HTMLInputElement>(id).valueAsNumber;
const checked=(id:string)=>$<HTMLInputElement>(id).checked;
const angle=(id:string)=>T.MathUtils.degToRad(value(id));
const lookSelect=$<HTMLSelectElement>('renderLook');
const lookSliders=$('lookSliders');
const controls={
 rim:'Rim light',gloss:'Gloss',bounce:'Color bounce',glow:'Ink glow',
 ao:'Ambient occlusion',beams:'Light beams',pixels:'Pixel grid height',dither:'Dither'
} as const;
type Effect=keyof typeof controls;
const effectKeys=Object.keys(controls) as Effect[];
let effects={...effectDefaults};
for(const [index,preset] of renderLooks.entries())lookSelect.add(new Option(preset.name,String(index),index===2,index===2));
for(const id of effectKeys){
 const label=document.createElement('label');
 label.textContent=controls[id];
 const output=document.createElement('output');
 label.append(output);
 const slider=document.createElement('input');
 slider.type='range';
 slider.id=id;
 slider.min='0';
 slider.max=id==='pixels'?'240':'1';
 slider.step=id==='pixels'?'1':'.01';
 slider.defaultValue='0';
 output.htmlFor=id;
 label.append(slider);
 lookSliders.append(label);
}
const updateLook=()=>{
 for(const id of effectKeys){
  effects[id]=value(id);
  const output=lookSliders.querySelector<HTMLOutputElement>(`output[for="${id}"]`)!;
  output.value=id==='pixels'?(effects[id]?String(effects[id]):'Off'):`${Math.round(effects[id]*100)}%`;
 }
 live?.setLook({keyAngle:angle('keyAngle'),shade:value('shade'),outline:value('outline'),...effects},checked('wireframe'));
 live?.setWeapon(labWeapon.value as CuttleWeapon);
 live?.setInk(value('tankInk'));
 tankDisplay.setInk(value('tankInk'));
};
function selectLook(){
 const preset=renderLooks[Number(lookSelect.value)]??renderLooks[2];
 const values={...defaultCuttleLook,...effectDefaults,...preset};
 for(const id of [...effectKeys,'keyAngle','shade','outline'] as const)$<HTMLInputElement>(id).value=String(values[id]);
 if(live&&isLiveStyle())$('modeHint').textContent='note' in preset?preset.note:'Live rig · adjust the look while Cuttle moves.';
 updateLook();
}
lookSelect.onchange=selectLook;
modelControls.oninput=updateLook;
modelControls.onreset=()=>requestAnimationFrame(selectLook);
$<HTMLInputElement>('outline').defaultValue=String(defaultCuttleLook.outline);
function applyStyle(){
 const model3d=isLiveStyle();
 time=0;
 modelControls.hidden=!model3d;
 const guest=!model3d;
 $('styleTitle').textContent=model3d?'Cuttle MToon 3D':'FriendAlias 2D';
 $('sourceLabel').textContent=guest?'ART BY FRIENDALIAS':'CUTTLE BY BUNNYBUNNYBAR / SHIKI';
 $('modeHint').textContent=guest?'Original source frames · fixed side view.':live?'Live leg, hair, skirt, bow, and squid rig.':'Loading the live rig…';
 $('guestCredit').textContent=guest?'Inkling sprite sheet by FriendAlias. Used with artist permission. Squid roll frames are a generated extension.':'Cuttle by BunnyBunnyBar / Shiki. Roll squid and ink blaster made for Splat-Former.';
 const bomb=motion.querySelector<HTMLOptionElement>('option[value=bomb]')!;
 bomb.disabled=bomb.hidden=guest;
 if(guest&&motion.value==='bomb')motion.value='idle';
 if(model3d&&!liveLoad){
  liveLoad=import('./cuttle-live').then(module=>module.fetchLiveCuttle()).then(model=>{
   live=model;
   blaster=model.weaponPreview();
   scene.add(model.group,model.fluidGroup,model.morphGroup,blaster);
   updateLook();
   if(isLiveStyle())selectLook();
  }).catch(error=>{
   liveLoad=undefined;
   console.warn(error);
   if(isLiveStyle()){
    style.value='friendalias';
    applyStyle();
    $('modeHint').textContent='Live rig unavailable. Showing FriendAlias 2D.';
   }
  });
 }
}
style.onchange=applyStyle;
applyStyle();
selectLook();
motion.onchange=()=>{time=0;};
function frame(now:number){
 const isLive=isLiveStyle()&&!!live;
 const dt=isLive&&checked('pauseModel')?0:Math.min(.05,(now-last)/1000);
 last=now;time+=dt;
 const model=isLive?modelView.value:'character';
 if(isLive){
  const yaw=angle('orbit'),pitch=angle('tilt'),pivotZ=1.62;
  const y=model==='squid'?.37:.76;
  camera.position.set(5*Math.sin(yaw)*Math.cos(pitch),y+5*Math.sin(pitch),pivotZ+5*Math.cos(yaw)*Math.cos(pitch));
  camera.lookAt(0,y,pivotZ);
 }else{
  camera.position.set(0,.8,5);
  camera.lookAt(0,.8,0);
 }
 const w=canvas.clientWidth,h=canvas.clientHeight,ratio=renderer.getPixelRatio();
 if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio))renderer.setSize(w,h,false);
 const hh=model==='squid'?.64:model==='bomb'||model==='tank'?.56:model==='blaster'?.76:['jump','roll','drop'].includes(motion.value)?1.55:1.15,aspect=w/Math.max(1,h);
 camera.left=-hh*aspect;camera.right=hh*aspect;camera.top=hh;camera.bottom=-hh;camera.updateProjectionMatrix();
 guest.mesh.visible=false;rollArt.mesh.visible=false;
 if(live){live.group.visible=false;live.fluidGroup.visible=false;live.morphGroup.visible=false;}
 if(blaster)blaster.visible=false;
 bombDisplay.group.visible=false;tankDisplay.group.visible=false;
 const fps=Number(cadence.value),t=fps?Math.floor(time*fps)/fps:time;
 const realtime=isLive?live:undefined;
 const run=motion.value==='run'||motion.value==='runshoot';
 const jump=motion.value==='jump',fall=motion.value==='fall',drop=motion.value==='drop';
 const jumpTime=time%1.28,jumpDuration=.91;
 const jumpPhase=Math.min(1,jumpTime/jumpDuration);
 const jumpVelocity=10*(1-2*jumpPhase);
 const dropTime=time%1.35,contactTime=.49,hasLanded=dropTime>=contactTime;
 const dropHeight=hasLanded?0:.92*(1-(dropTime/contactTime)**2);
 const lift=drop?dropHeight:jump?4*.92*jumpPhase*(1-jumpPhase):0;
 const input={
  dt,vx:run?7.4:motion.value==='walk'?2.5:0,
  vy:drop?(hasLanded?0:-2-dropTime*15):fall?-9:jump&&jumpPhase<1?jumpVelocity:0,
  grounded:drop?hasLanded:!fall&&(!jump||jumpPhase>=1),
  landingDistance:drop?dropHeight:jump?lift:undefined,
  facing:1,aimX:Math.cos(angle('weaponAim')),aimY:Math.sin(angle('weaponAim')),aiming:true
 };
 if(realtime&&model==='tank'){
  tankDisplay.group.visible=true;
  tankDisplay.group.rotation.set(.12,1.15+Math.sin(time*1.05)*.58,.05);
 }else if(realtime&&model==='bomb'){
  bombDisplay.group.visible=true;
  bombDisplay.group.rotation.set(.16,time*.85+.15,.04);
 }else if(realtime&&model==='blaster'&&blaster){
  blaster.visible=true;
 }else if(realtime&&model==='squid'){
  realtime.showSquid(input,motion.value==='roll'?(time%1.25)/1.25:null,Math.PI/2);
  realtime.fluidGroup.position.set(0,0,1.62);
 }else if(realtime&&motion.value==='squid'){
  const beat=time%1.4;
  const sink=beat<.72;
  const amount=sink?T.MathUtils.clamp((beat-.2)/.21,0,1):1-T.MathUtils.clamp((beat-.72)/.21,0,1);
  realtime.group.position.y=0;
  realtime.fluidGroup.position.set(0,0,1.62);
  if(amount===0)realtime.show(atlasFrame('idle',0),input);
  else if(amount===1)realtime.showSquid({...input,vx:5},null,0);
  else realtime.showMorph(input,amount,sink);
 }else if(motion.value==='roll'){
  const phase=(t%1.25)/1.25;
  const heading=Math.atan2(.75*Math.PI*Math.cos(phase*Math.PI),2.3);
  const progress=Math.min(1,phase*1.7);
  if(realtime?.showSquid(input,progress,heading)){
   realtime.fluidGroup.position.set(-.95+phase*1.9,Math.sin(phase*Math.PI)*.85,1.62);
  }else if(!isLiveStyle()){
   rollArt.show(progress,0,heading);
   rollArt.mesh.position.set(-.95+phase*1.9,.31+Math.sin(phase*Math.PI)*.85,0);

  }
 }else{
  let source=inklingLabFrame(motion.value==='walk'?'run':motion.value,t,0);
  if(drop||jump){
   const landed=drop?hasLanded:jumpPhase>=1;
   const sinceContact=drop?dropTime-contactTime:jumpTime-jumpDuration;
   if(landed){
    source=sinceContact<.24?atlasFrame('land',Math.floor(sinceContact*13)):inklingLabFrame('idle',t,0);
   }else if(drop||jumpVelocity<-.8){
    source=inklingLabFrame('fall',t,0);
   }else{
    source=atlasFrame('jump',Math.floor(jumpPhase*11.1));
   }
  }
  const frame:CuttleFrame=motion.value==='bomb'?{row:'bomb',index:Math.floor(t*9)%6}:source;
  if(realtime?.show(frame,input)){
   realtime.group.position.y=lift;
   if(input.aimX<0)realtime.group.scale.x*=-1;
  }else if(!isLiveStyle()){
   guest.show(source,undefined,0);
   guest.mesh.position.y+=lift;
  }
 }
 if(isLive)lookPass.render(renderer,scene,camera,effects);
 else renderer.render(scene,camera);
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
