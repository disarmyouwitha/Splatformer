import {loadWorkshopClip,workshopNames} from './inkling-workshop';
import {squidJumpPose} from './squid-jump';
import {RaivoSpawn} from './raivo-spawn';
import {InklingAtlas} from './inkling-atlas';
import type {LiveCuttle,CuttleFrame} from './cuttle-live';
import {cuttleStyleNames,type CuttleStyle} from './cuttle-character';
import {avatar} from './actors';
import {RenderLabPlay} from './render-lab-play';
import {InkTank} from './ink-tank';
import {characterInk} from './ink-palette';
import {SplatBombModel} from './splat-bomb-model';
import {cuttleWeapons,type CuttleWeapon} from './cuttle-weapons';
import {FriendAliasRoll} from './friendalias-roll';
import {atlasFrame,inklingLabFrame} from './inkling-motion';
import * as T from 'three';
import {defaultCuttleLook,defaultPreset,lookKeys,lookRanges,nextRenderPreset,presetLook,readGameLook,renderLooks,saveGameLook,type SavedLook} from './render-looks';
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
const isLiveStyle=()=>style.value!=='friendalias';
let time=0,last=performance.now();
let live:LiveCuttle|undefined,liveLoad:Promise<void>|undefined,blaster:T.Object3D|undefined;
const modelControls=$<HTMLFormElement>('modelControls'),modelView=$<HTMLSelectElement>('modelView');
const value=(id:string)=>$<HTMLInputElement>(id).valueAsNumber;
const checked=(id:string)=>$<HTMLInputElement>(id).checked;
const angle=(id:string)=>T.MathUtils.degToRad(value(id));
const previewActor=avatar();
scene.add(previewActor.group);
previewActor.group.visible=false;
const effects = {raivo:new RaivoSpawn(canvas)};
const effectSelect=$<HTMLSelectElement>('effect');
const replay=$<HTMLButtonElement>('replayEffect');
const origin=new T.Vector3();
replay.onclick=()=>{
 const effect=effects[effectSelect.value as keyof typeof effects];
 origin.copy(previewActor.group.position);
 origin.z=1.62;
 origin.project(camera);
 effect.play(origin.x*camera.right,origin.y*camera.top);
 if(play.active)canvas.focus({preventScroll:true});
};
const clipSelect=$<HTMLSelectElement>('clip');
const scrub=$<HTMLInputElement>('scrub');
let clip:T.AnimationClip|undefined;
const workshop=$('workshop');
const workshopEnabled=()=>style.value==='inkling'&&modelView.value==='character'&&!play.active;
function refreshWorkshop(){
 workshop.hidden=!workshopEnabled();
 if(workshop.hidden)clearWorkshop();
}
workshopNames().then(names=>{
 for(const name of names)clipSelect.add(new Option(name+'.dmx',name));
}).catch(()=>{$('clipTime').textContent='Workshop list unavailable';});
function clearWorkshop(){
 clipSelect.value='';
 clip=undefined;
 scrub.disabled=true;
 scrub.value='0';
 $('clipTime').textContent='';
}
clipSelect.onchange=async()=>{
 if(play.active)play.toggle(false);
 clip=undefined;
 scrub.disabled=true;
 const name=clipSelect.value;
 $('clipTime').textContent=name?'Loading…':'';
 if(!name)return;
 try{
  const loaded=await loadWorkshopClip(name);
  if(clipSelect.value!==name)return;
  clip=loaded;
  scrub.max=String(clip.duration);
  scrub.disabled=false;
  time=0;
 }catch{
  if(clipSelect.value===name)$('clipTime').textContent='Clip unavailable';
 }
};
scrub.oninput=()=>{
 $<HTMLInputElement>('pauseModel').checked=true;
 time=scrub.valueAsNumber;
};
const playButton=$<HTMLButtonElement>('playPreview');
const playAvailable=()=>!!live&&isLiveStyle()&&modelView.value==='character';
const play=new RenderLabPlay(canvas,playAvailable,active=>{
 refreshWorkshop();
 playButton.setAttribute('aria-pressed',String(active));
 playButton.textContent=active?'Return to animation preview':'Play controls';
 time=0;
},()=>{
 labWeapon.value=labWeapon.value==='blaster'?'rifle':'blaster';
 updateLook();
},()=>{
 lookSelect.value=String(nextRenderPreset(currentLook.preset));
 lookSelect.dispatchEvent(new Event('change'));
});
playButton.onclick=()=>{
 play.toggle(!play.active);
 if(play.active)canvas.focus({preventScroll:true});
};
const refreshPlay=()=>{
 playButton.disabled=!playAvailable();
 if(playButton.disabled&&play.active)play.toggle(false);
};
const lookSelect=$<HTMLSelectElement>('renderLook');
const lookSliders=$('lookSliders');
const controls={
 rim:'Rim light',gloss:'Gloss',bounce:'Color bounce',glow:'Ink glow',
 ao:'Ambient occlusion',beams:'Light beams',pixels:'Pixel grid height',dither:'Dither'
} as const;
type Effect=keyof typeof controls;
const effectKeys=Object.keys(controls) as Effect[];
let currentLook=readGameLook()??presetLook();
for(const [index,preset] of renderLooks.entries())lookSelect.add(new Option(preset.name,String(index),index===defaultPreset,index===defaultPreset));
for(const id of effectKeys){
 const label=document.createElement('label');
 label.textContent=controls[id];
 const output=document.createElement('output');
 label.append(output);
 const slider=document.createElement('input');
 slider.type='range';
 slider.id=id;
 slider.min=String(lookRanges[id][0]);
 slider.max=String(lookRanges[id][1]);
 slider.step=id==='pixels'?'1':'.01';
 slider.defaultValue='0';
 output.htmlFor=id;
 label.append(slider);
 lookSliders.append(label);
}
function updateLook(){
 currentLook.preset=Number(lookSelect.value);
 currentLook.wireframe=checked('wireframe');
 for(const id of lookKeys)currentLook[id]=value(id);
 for(const id of effectKeys){
  const output=lookSliders.querySelector<HTMLOutputElement>(`output[for="${id}"]`)!;
  output.value=id==='pixels'?(currentLook[id]?String(currentLook[id]):'Off'):`${Math.round(currentLook[id]*100)}%`;
 }
 live?.setLook(currentLook,currentLook.wireframe);
 live?.setWeapon(labWeapon.value as CuttleWeapon);
 live?.setInk(value('tankInk'));
 tankDisplay.setInk(value('tankInk'));
}
function showLook(look:SavedLook){
 lookSelect.value=String(look.preset);
 for(const id of lookKeys)$<HTMLInputElement>(id).value=String(look[id]);
 $<HTMLInputElement>('wireframe').checked=look.wireframe;
 setLookHint();
 updateLook();
}
function setLookHint(){
 const preset=renderLooks[Number(lookSelect.value)];
 if(live&&isLiveStyle())$('modeHint').textContent='note' in preset?preset.note:'Live rig · adjust the look while the character moves.';
}
const applyStatus=$('applyLookStatus');
lookSelect.onchange=()=>{
 showLook(presetLook(Number(lookSelect.value)));
 applyStatus.textContent='';
};
modelControls.oninput=event=>{
 updateLook();
 const target=event.target;
 if(target instanceof HTMLInputElement&&(target.id==='wireframe'||lookKeys.some(key=>key===target.id)))applyStatus.textContent='';
};
modelControls.onreset=()=>requestAnimationFrame(()=>{
 showLook(presetLook());
 refreshPlay();
 applyStatus.textContent='';
});
$<HTMLButtonElement>('applyLook').onclick=()=>{
 applyStatus.textContent=saveGameLook(currentLook)
  ?'Look applied and saved for this browser.'
  :'Your browser blocked saving the look.';
};
modelView.onchange=()=>{refreshPlay();refreshWorkshop();};
$<HTMLInputElement>('outline').defaultValue=String(defaultCuttleLook.outline);
function updateCharacter(){
 const isInkling=style.value==='inkling';
 if(isInkling&&live)live.loadInkling().then(()=>{
  if(style.value!=='inkling')return;
  live?.setCharacter(true);
  updateLook();
 }).catch(error=>{
  console.warn(error);
  if(style.value==='inkling'){style.value='mtoon3d';applyStyle();$('modeHint').textContent='Inkling Girl unavailable.';}
 });
 else live?.setCharacter(false);
 bombDisplay.setPalette(characterInk(isInkling));
 tankDisplay.setPalette(characterInk(isInkling));
}
function applyStyle(){
 refreshWorkshop();
 const model3d=isLiveStyle();
 time=0;
 modelControls.hidden=!model3d;
 refreshPlay();
 const guest=!model3d;
 const isInkling=style.value==='inkling';
 updateCharacter();
 $('styleTitle').textContent=cuttleStyleNames[style.value as CuttleStyle];
 $('sourceLabel').textContent=isInkling?'INKLING GIRL':guest?'ART BY FRIENDALIAS':'CUTTLE BY BUNNYBUNNYBAR / SHIKI';
 $('modeHint').textContent=isInkling?'Live hair and squid tentacles.':guest?'Original source frames · fixed side view.':live?'Live leg, hair, skirt, bow, and squid rig.':'Loading the live rig…';
 $('guestCredit').textContent=isInkling?'Inkling Girl and squid from supplied assets.':guest?'Inkling sprite sheet by FriendAlias. Used with artist permission. Squid roll frames are a generated extension.':'Cuttle by BunnyBunnyBar / Shiki. Roll squid and ink blaster made for Splat-Former.';
 const bomb=motion.querySelector<HTMLOptionElement>('option[value=bomb]')!;
 bomb.disabled=bomb.hidden=guest;
 if(guest&&motion.value==='bomb')motion.value='idle';
 if(model3d&&!liveLoad){
  liveLoad=import('./cuttle-live').then(module=>module.fetchLiveCuttle()).then(model=>{
   live=model;
   blaster=model.weaponPreview();
   previewActor.attachLive(model);
   previewActor.setLiveStyle(true);
   scene.add(blaster);
   updateCharacter();
   updateLook();
   setLookHint();
   refreshPlay();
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
showLook(currentLook);
motion.onchange=()=>{clearWorkshop();if(play.active)play.toggle(false);time=0;};
function frame(now:number){
 const isLive=isLiveStyle()&&!!live;
 const dt=isLive&&checked('pauseModel')?0:Math.min(.05,(now-last)/1000);
 last=now;time+=dt;
 play.poll();
 const playing=isLive&&play.active;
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
 const hh=workshopEnabled()&&clip?1.4:model==='squid'?.64:model==='bomb'||model==='tank'?.56:model==='blaster'?.76:(playing||['jump','roll','drop','swimjump'].includes(motion.value))?1.55:1.15,aspect=w/Math.max(1,h);
 camera.left=-hh*aspect;camera.right=hh*aspect;camera.top=hh;camera.bottom=-hh;camera.updateProjectionMatrix();
 guest.mesh.visible=false;guest.mesh.rotation.z=0;rollArt.mesh.visible=false;
 previewActor.group.visible=isLive;
 if(live&&!playing){
  live.group.visible=false;live.fluidGroup.visible=false;live.morphGroup.visible=false;
  live.group.position.y=0;
 }
 if(!playing){
  previewActor.group.position.set(0,0,0);
  previewActor.runner.visible=previewActor.fluid.visible=true;
  previewActor.runner.scale.x=previewActor.fluid.scale.x=1;
 }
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
 const weapon=cuttleWeapons[labWeapon.value as CuttleWeapon];
 const input={
  dt,recoil:motion.value==='shoot'||motion.value==='runshoot'?Math.max(0,1-(time%weapon.interval)/.077):0,
  vx:run?7.4:motion.value==='walk'?2.5:0,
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
 }else if(playing){
  if(dt>0)play.animate(previewActor,dt,angle('weaponAim'),value('tankInk'),cuttleWeapons[labWeapon.value as CuttleWeapon].interval);
 }else if(realtime&&workshopEnabled()&&clip&&clipSelect.value===clip.name){
  const elapsed=checked('pauseModel')?Math.min(t,clip.duration-.00001):t%clip.duration;
  realtime.previewWorkshop(clip,elapsed);
  scrub.value=String(elapsed);
  $('clipTime').textContent=elapsed.toFixed(2)+' / '+clip.duration.toFixed(2)+' s';
 }else if(motion.value==='swimjump'&&model==='character'){
  const phase=Math.min(1,(time%1.28)/.91);
  const height=4*.92*phase*(1-phase);
  const swim={...input,vy:10*(1-2*phase),grounded:phase===1,landingDistance:height};
  if(realtime){
   realtime.showSquid(swim,null,0);
   realtime.fluidGroup.position.set(0,height,1.62);
  }else{
   guest.show(atlasFrame('squid',4+Math.floor(time*10)%4));
   guest.mesh.rotation.z=squidJumpPose(swim).pitch;
   guest.mesh.position.y+=height+Math.abs(guest.mesh.rotation.z)*.46;
  }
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
 if(isLive)lookPass.render(renderer,scene,camera,currentLook);
 else renderer.render(scene,camera);
 replay.disabled=model!=='character'||(isLiveStyle()&&!live);
 for(const effect of Object.values(effects))effect.update(dt,0,0,hh*2);
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
