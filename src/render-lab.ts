import {InklingAtlas} from './inkling-atlas';
import {CuttleAtlas,cuttleRoll,characterNames,type CharacterStyle,type CuttleFrame} from './cuttle-atlas';
import {defaultCuttleLook,type LiveCuttle} from './cuttle-live';
import {CuttlePixelPass,CUTTLE_SPRITE_HEIGHT,CUTTLE_PIXEL_LAYER} from './cuttle-pixel';
import {InkTank} from './ink-tank';
import {SplatBombModel} from './splat-bomb-model';
import type {CuttleWeapon} from './cuttle-weapons';
import {FriendAliasRoll} from './friendalias-roll';
import {atlasFrame,inklingLabFrame} from './inkling-motion';
import * as T from 'three';
import './render-lab.css';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const canvas=$<HTMLCanvasElement>('preview');
const renderer=new T.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.NoToneMapping;
const pixels=new CuttlePixelPass();
const scene=new T.Scene();scene.background=new T.Color(0x51435f);

const camera=new T.OrthographicCamera(-1.5,1.5,1.5,-1.5,.1,10);camera.position.set(0,.8,5);
const guest=new InklingAtlas(),rollArt=new FriendAliasRoll(),cuttle=new CuttleAtlas();
const bombDisplay=new SplatBombModel();
bombDisplay.group.position.set(0,.76,1.62);
bombDisplay.group.scale.setScalar(1.45);
bombDisplay.group.visible=false;
const tankDisplay=new InkTank();
tankDisplay.group.position.set(0,.76,1.62);
tankDisplay.group.scale.setScalar(2.2);
tankDisplay.group.visible=false;
scene.add(guest.mesh,rollArt.mesh,cuttle.mesh,bombDisplay.group,tankDisplay.group);
const motion=$<HTMLSelectElement>('motion'),cadence=$<HTMLSelectElement>('cadence');
const style=$<HTMLSelectElement>('style');
const labWeapon=$<HTMLSelectElement>('labWeapon');
const isLiveStyle=()=>style.value==='mtoon3d'||style.value==='pixel3d';
let time=0,last=performance.now(),character:CharacterStyle='friendalias';
let live:LiveCuttle|undefined,liveLoad:Promise<void>|undefined,blaster:T.Object3D|undefined;
const modelControls=$<HTMLFormElement>('modelControls'),modelView=$<HTMLSelectElement>('modelView');
const value=(id:string)=>$<HTMLInputElement>(id).valueAsNumber;
const checked=(id:string)=>$<HTMLInputElement>(id).checked;
const angle=(id:string)=>T.MathUtils.degToRad(value(id));
const updateLook=()=>{
 live?.setLook({
  keyAngle:angle('keyAngle'),shade:value('shade'),outline:value('outline')
 },checked('wireframe'));
 live?.setWeapon(labWeapon.value as CuttleWeapon);
 live?.setInk(value('tankInk'));
 tankDisplay.setInk(value('tankInk'));
};
modelControls.oninput=updateLook;
modelControls.onreset=()=>requestAnimationFrame(updateLook);
$<HTMLInputElement>('outline').defaultValue=String(defaultCuttleLook.outline);
$<HTMLInputElement>('spriteHeight').defaultValue=String(CUTTLE_SPRITE_HEIGHT);

style.onchange=()=>{
 const model3d=isLiveStyle();
 const pixel=style.value==='pixel3d';
 $('spriteHeightControl').hidden=!pixel;
 live?.setPixelated(pixel);
 for(const prop of [bombDisplay.group,tankDisplay.group])prop.traverse(node=>node.layers.set(pixel?CUTTLE_PIXEL_LAYER:0));
 character=model3d?'mtoon':style.value as CharacterStyle;time=0;
 modelControls.hidden=!model3d;
 const guest=character==='friendalias';
 $('styleTitle').textContent=model3d?(pixel?'Cuttle Pixel Rig':'Cuttle MToon 3D'):characterNames[character];
 $('sourceLabel').textContent=guest?'ART BY FRIENDALIAS':'CUTTLE BY BUNNYBUNNYBAR / SHIKI';
 $('modeHint').textContent=guest?'Original source frames · fixed side view.':model3d?(pixel?'Live rig rendered on a pixel grid.':'Live leg, hair, skirt, bow, and squid rig.'):'Animation rendered from the purchased Cuttle rig.';
 $('guestCredit').textContent=guest?'Inkling sprite sheet by FriendAlias. Used with artist permission. Squid roll frames are a generated extension.':'Cuttle by BunnyBunnyBar / Shiki. Roll squid and ink blaster made for Splat-Former.';
 const bomb=motion.querySelector<HTMLOptionElement>('option[value=bomb]')!;
 bomb.disabled=bomb.hidden=guest;
 if(guest&&motion.value==='bomb')motion.value='idle';
 if(character!=='friendalias')cuttle.preload(character);
 if(model3d&&!liveLoad){
  liveLoad=import('./cuttle-live').then(module=>module.fetchLiveCuttle()).then(model=>{
   live=model;
   blaster=model.weaponPreview();
   model.setPixelated(style.value==='pixel3d');
   scene.add(model.group,model.fluidGroup,model.morphGroup,blaster);
   updateLook();
  }).catch(error=>{
   liveLoad=undefined;
   console.warn(error);
   if(isLiveStyle())$('modeHint').textContent='3D unavailable. Showing the MToon sprites.';
  });
 }
};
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
 guest.mesh.visible=false;rollArt.mesh.visible=false;cuttle.mesh.visible=false;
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
  dt,vx:run?7.4:0,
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
  }else if(character==='friendalias'){
   rollArt.show(progress,0,heading);
   rollArt.mesh.position.set(-.95+phase*1.9,.31+Math.sin(phase*Math.PI)*.85,0);
  }else if(cuttle.show(character,cuttleRoll(progress),0,heading)){
   cuttle.mesh.position.x+=-.95+phase*1.9;
   cuttle.mesh.position.y+=Math.sin(phase*Math.PI)*.85;
  }
 }else{
  let source=inklingLabFrame(motion.value,t,0);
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
  }else{
   const art=character==='friendalias'?guest.mesh:cuttle.mesh;
   if(character==='friendalias')guest.show(source,undefined,0);
   else cuttle.show(character,frame,0);
   art.position.y+=lift;
  }
 }
 if(realtime&&style.value==='pixel3d')pixels.render(renderer,scene,camera,value('spriteHeight'));
 else renderer.render(scene,camera);
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
