import {CameraLab} from './camera-lab';
import {InkLab} from './ink-lab';
import {InkGallery} from './ink-gallery';
import {diveDuration,emergeDuration} from './inkling-transform';
import {HOSTILE_SPEED_MULTIPLIER} from './physics';
import {DEFAULT_PHYSICS} from './physics-tuning';
import {loadWorkshopClip,workshopNames} from './inkling-workshop';
import {RaivoSpawn} from './raivo-spawn';
import type {LiveCuttle,CuttleFrame} from './cuttle-live';
import {avatar} from './actors';
import {RenderLabPlay} from './render-lab-play';
import {setTankLevel} from './ink-tank';
import {characterInk,SALMON_INK} from './ink-palette';
import {SplatBombModel} from './splat-bomb-model';
import {cuttleWeapons,type CuttleWeapon} from './cuttle-weapons';
import {atlasFrame,inklingLabFrame} from './inkling-motion';
import * as T from 'three';
import {fetchCharacterAsset} from './character-assets';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {defaultCuttleLook,defaultPreset,modelDitherPreset,lookKeys,lookRanges,nextRenderPreset,presetLook,renderLooks,saveGameLook,type SavedLook} from './render-looks';
import {ModelLook} from './model-look';
import {RenderLookPass} from './render-look-pass';
import {createEnemyVisual} from './enemy-visual';
import {enemyStats} from './combat-art';
import {hasEnemyModel} from './enemy-model';
import {isSalmon,salmonStats} from './salmon-enemy';
import type {EnemyKind} from './maps';
import './render-lab.css';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const canvas=$<HTMLCanvasElement>('preview');
let inkLab:InkLab|undefined;
let inkGallery:InkGallery|undefined;
let inkActive=false,cameraActive=false,galleryActive=false;
let cameraLab:CameraLab|undefined;
const renderer=new T.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.NoToneMapping;
const lookPass=new RenderLookPass();
const modelLook=new ModelLook();
const scene=new T.Scene();scene.background=new T.Color(0x51435f);
const equipmentLight=new T.DirectionalLight(0xfff4e8,2.3);
equipmentLight.position.set(2,4,5);
scene.add(new T.HemisphereLight(0xffffff,0xbec5ff,1.7),equipmentLight);

const camera=new T.OrthographicCamera(-1.5,1.5,1.5,-1.5,.1,10);camera.position.set(0,.8,5);
let bombDisplay:SplatBombModel|undefined;
const tankDisplay=new T.Group();
tankDisplay.position.set(0,.76,1.62);
tankDisplay.scale.setScalar(1.22);
tankDisplay.visible=false;
scene.add(tankDisplay);
const motion=$<HTMLSelectElement>('motion'),cadence=$<HTMLSelectElement>('cadence');
const labWeapon=$<HTMLSelectElement>('labWeapon');
let time=0,last=performance.now();
let live:LiveCuttle|undefined,blaster:T.Object3D|undefined;
const modelControls=$<HTMLFormElement>('modelControls'),modelView=$<HTMLSelectElement>('modelView');
const salmonMotion=$<HTMLSelectElement>('salmonMotion');
const salmonPreviews=new Map<EnemyKind,ReturnType<typeof createEnemyVisual>>();
const selectedSalmon=()=>{
 const kind=modelView.value as EnemyKind;
 return isSalmon(kind)||hasEnemyModel(kind)?kind:undefined;
};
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
const workshopEnabled=()=>modelView.value==='character'&&!play.active;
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
const playAvailable=()=>!inkActive&&!cameraActive&&!galleryActive&&!!live&&modelView.value==='character';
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
 ao:'Ambient occlusion',beams:'Light beams',dither:'Inkling dither'
} as const;
type Effect=keyof typeof controls;
const effectKeys=Object.keys(controls) as Effect[];
let currentLook=presetLook();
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
 slider.step='.01';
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
  const dithered=modelDitherPreset(currentLook.preset);
  output.parentElement!.hidden=id==='dither'?!dithered:dithered&&['ao','beams'].includes(id);
  output.value=`${Math.round(currentLook[id]*100)}%`;
 }
 live?.setLook(currentLook,currentLook.wireframe);
 modelLook.setLook(currentLook,currentLook.wireframe);
 live?.setWeapon(labWeapon.value as CuttleWeapon);
 live?.setInk(value('tankInk'));
 setTankLevel(tankDisplay,value('tankInk'));
}
function showLook(look:SavedLook){
 lookSelect.value=String(look.preset);
 for(const id of lookKeys)$<HTMLInputElement>(id).value=String(look[id]);
 $<HTMLInputElement>('wireframe').checked=look.wireframe;
 setLookHint();
 updateLook();
}
function setLookHint(){
 if(cameraActive){
  $('modeHint').textContent='W / S forward / back · A / D move · Q / E aim';
  return;
 }
 if(galleryActive){
  $('modeHint').textContent='Drag to turn the samples. A dot marks the ink you have in the game.';
  return;
 }
 if(inkActive){
  $('modeHint').textContent=($<HTMLSelectElement>('inkAction').value==='shot'?'Hold and drag to fire.':'Drag to pour ink.')+' Choose 3D view to orbit and tilt.';
  return;
 }
 const preset=renderLooks[Number(lookSelect.value)];
 if(selectedSalmon())$('modeHint').textContent='Previewing the same poses and render looks used in gameplay.';
 else if(live)$('modeHint').textContent='note' in preset?preset.note:'Live rig · adjust the look while the character moves.';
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
 refreshModel();
 applyStatus.textContent='';
});
$<HTMLButtonElement>('applyLook').onclick=()=>{
 applyStatus.textContent=saveGameLook(currentLook)
  ?'Look applied and saved for this browser.'
  :'Your browser blocked saving the look.';
};
function refreshModel(){
 const kind=selectedSalmon();
 $('inklingMotion').hidden=!!kind;
 $('salmonMotionControl').hidden=!kind;
 $('styleTitle').textContent=kind?enemyStats[kind].name:'Inkling Girl';
 $('sourceLabel').textContent=kind?'Enemy rig':'Inkling rig';
 if(kind){
  if(!salmonPreviews.has(kind)){
   const visual=createEnemyVisual(kind,new T.MeshBasicMaterial({color:SALMON_INK.top}),modelLook);
   salmonPreviews.set(kind,visual);
   scene.add(visual.body);
  }
  salmonMotion.replaceChildren(new Option('Idle','idle'),new Option('Patrol','patrol'),new Option('Chase','chase'),
   new Option(kind==='smallfry'||kind==='goldie'||kind==='scrapper'?'Bump':kind==='maws'?'Bite':hasEnemyModel(kind)?'Fire':'Pan swing','attack'),new Option('Hit reaction','hit'),new Option('Splat','splat'));
  if(kind==='rival'){
   salmonMotion.replaceChildren(new Option('Idle','idle'),new Option('Walk','patrol'),new Option('Run','chase'),
    new Option('Shoot','attack'),new Option('Run and shoot','runshoot'),new Option('Hit reaction','hit'),new Option('Splat','splat'));
  }
  salmonMotion.value='patrol';
  time=0;
 }
 setLookHint();
 refreshPlay();
 refreshWorkshop();
}
function switchLab(tab:'character'|'ink'|'gallery'|'camera'){
 if(tab!=='character'&&play.active)play.toggle(false);
 if(cameraActive&&tab!=='camera')cameraLab?.leave(scene);
 inkActive=tab==='ink';
 cameraActive=tab==='camera';
 galleryActive=tab==='gallery';
 if(inkActive)inkLab??=new InkLab(canvas);
 inkLab?.setActive(inkActive);
 if(cameraActive){
  cameraLab??=new CameraLab(previewActor,canvas);
  cameraLab.enter();
 }
 for(const name of ['character','ink','gallery','camera'] as const)$(name+'Tab').setAttribute('aria-pressed',String(name===tab));
 $('inkControls').hidden=!inkActive;
 $('cameraControls').hidden=!cameraActive;
 $('galleryControls').hidden=!galleryActive;
 for(const id of ['characterControls','characterOptions','resetView','guestCredit'])$(id).hidden=tab!=='character';
 modelView.parentElement!.hidden=tab!=='character';
 canvas.setAttribute('aria-label',cameraActive?'Camera playground':galleryActive?'Ink viewer':inkActive?'3D ink preview':'Character animation preview');
 if(tab==='character')refreshModel();
 else{
  $('styleTitle').textContent=inkActive?'3D ink':galleryActive?'Ink viewer':'Camera playground';
  $('sourceLabel').textContent=inkActive?'Fluid experiment':galleryActive?'Styles and colors':'Over-the-shoulder view';
  if(inkActive)$('inkAction').oninput=setLookHint;
  if(galleryActive)inkGallery??=new InkGallery(canvas);
  setLookHint();
 }
 inkGallery?.setActive(galleryActive);
}
$('inkTab').onclick=()=>switchLab('ink');
$('galleryTab').onclick=()=>switchLab('gallery');
$('cameraTab').onclick=()=>switchLab('camera');
$('characterTab').onclick=()=>switchLab('character');
modelView.onchange=refreshModel;
salmonMotion.onchange=()=>{time=0;};
$<HTMLInputElement>('outline').defaultValue=String(defaultCuttleLook.outline);
modelControls.hidden=false;
refreshWorkshop();
refreshPlay();


$('guestCredit').textContent='Inkling Girl and squid from supplied assets.';
import('./cuttle-live').then(async module=>{
 const model=await module.fetchLiveCuttle();
 const [tank]=await Promise.all([
  fetchCharacterAsset('/characters/inkling/Ink-Tank.glb').then(response=>response.arrayBuffer()).then(bytes=>new GLTFLoader().parseAsync(bytes,'')),
  model.loadInkling()
 ]);
 modelLook.attach(tank.scene);
 tankDisplay.add(tank.scene);
 bombDisplay=new SplatBombModel(characterInk(true),modelLook);
 bombDisplay.group.position.set(0,.76,1.62);
 bombDisplay.group.scale.setScalar(1.24);
 bombDisplay.group.visible=false;
 scene.add(bombDisplay.group);
 live=model;
 blaster=model.weaponPreview();
 previewActor.attachLive(model);
 previewActor.setLiveStyle(true);
 scene.add(blaster);
 updateLook();
 setLookHint();
 refreshPlay();
}).catch(error=>{
 console.warn(error);
 $('modeHint').textContent='Inkling Girl unavailable. Reload to retry.';
});
showLook(currentLook);
motion.onchange=()=>{clearWorkshop();if(play.active)play.toggle(false);time=0;};
function frame(now:number){
 const isLive=!!live;
 const salmonKind=selectedSalmon();
 const dt=!isLive&&!salmonKind&&!inkActive&&!cameraActive&&!galleryActive?0:checked('pauseModel')?0:Math.min(.05,(now-last)/1000);
 last=now;time+=dt;
 play.poll();
 if((inkActive&&inkLab)||(galleryActive&&inkGallery)||(cameraActive&&cameraLab)){
  const width=canvas.clientWidth,height=canvas.clientHeight,ratio=renderer.getPixelRatio();
  if(canvas.width!==Math.floor(width*ratio)||canvas.height!==Math.floor(height*ratio))renderer.setSize(width,height,false);
  const aspect=width/Math.max(1,height);
  if(cameraActive)cameraLab?.render(renderer,dt,aspect);
  else if(galleryActive)inkGallery?.render(renderer,dt,aspect,angle('orbit'),angle('tilt'));
  else inkLab?.render(renderer,dt,aspect,angle('orbit'),angle('tilt'));
  requestAnimationFrame(frame);
  return;
 }
 const playing=isLive&&play.active;
 const model=isLive||salmonKind?modelView.value:'character';
 if(isLive||salmonKind){
  const yaw=angle('orbit'),pitch=angle('tilt'),pivotZ=1.62;
  const y=salmonKind?enemyStats[salmonKind].height*.52:model==='squid'?.37:model==='character'&&['jump','runningJump'].includes(motion.value)&&!playing&&!clip?1.48:.76;
  camera.position.set(5*Math.sin(yaw)*Math.cos(pitch),y+5*Math.sin(pitch),pivotZ+5*Math.cos(yaw)*Math.cos(pitch));
  camera.lookAt(0,y,pivotZ);
 }else{
  camera.position.set(0,.8,5);
  camera.lookAt(0,.8,0);
 }
 const w=canvas.clientWidth,h=canvas.clientHeight,ratio=renderer.getPixelRatio();
 if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio))renderer.setSize(w,h,false);
 const hh=salmonKind?enemyStats[salmonKind].height*.88:workshopEnabled()&&clip?1.4:model==='character'&&['jump','runningJump'].includes(motion.value)&&!playing?1.76:model==='squid'?.64:model==='bomb'||model==='tank'?.56:model==='blaster'?.76:(playing||['jump','runningJump','roll','drop','swimjump'].includes(motion.value))?1.55:1.15,aspect=w/Math.max(1,h);
 camera.left=-hh*aspect;camera.right=hh*aspect;camera.top=hh;camera.bottom=-hh;camera.updateProjectionMatrix();
 previewActor.group.visible=isLive;
 if(live&&!playing){
  live.group.visible=false;live.fluidGroup.visible=false;live.morphGroup.visible=false;
  live.group.position.y=0;
  live.fluidGroup.position.set(0,0,1.62);
  previewActor.group.position.set(0,0,0);
  previewActor.runner.visible=previewActor.fluid.visible=true;
  previewActor.runner.scale.x=previewActor.fluid.scale.x=1;
 }
 if(blaster)blaster.visible=false;
 if(bombDisplay)bombDisplay.group.visible=false;
 tankDisplay.visible=false;
 const fps=Number(cadence.value),t=fps?Math.floor(time*fps)/fps:time;

 for(const [kind,visual] of salmonPreviews)visual.body.visible=kind===salmonKind;
 if(salmonKind){
  const visual=salmonPreviews.get(salmonKind)!;
  const mode=salmonMotion.value,cycle=t%1.4;
  const spec=isSalmon(salmonKind)?salmonStats[salmonKind]:{windup:.24};
  const splatting=mode==='splat'&&cycle<.55;
  // Match game timing and leave a short reset between one-shot poses.
  visual.update({
   rise:salmonKind==='maws'&&mode==='attack'?Math.sin(Math.PI*cycle/1.4):0,
   speed:mode==='patrol'?1.65:mode==='chase'||mode==='runshoot'?5:0,
   time:mode==='patrol'&&salmonKind!=='rival'?t*.65:t,cameraYaw:angle('orbit'),moving:mode==='patrol'||mode==='chase'||mode==='runshoot',aim:salmonKind==='sentry'?.28*Math.sin(t*2):0,direction:1,
   attackTime:salmonKind==='rival'&&(mode==='attack'||mode==='runshoot')?.24-t%.24:mode==='attack'?Math.max(0,spec.windup-cycle):0,attackSlot:0,
   hitTime:mode==='hit'?Math.max(0,.26-cycle):0,hp:splatting?0:enemyStats[salmonKind].hp,
   deathTime:splatting?.55-cycle:0
  });
  lookPass.render(renderer,scene,camera,currentLook);
  replay.disabled=true;
  requestAnimationFrame(frame);
  return;
 }
 const run=motion.value==='run'||motion.value==='bombRun';
 const bombThrow=motion.value==='bomb'||motion.value==='bombRun';
 const backpedal=motion.value==='backpedal';
 const legacyFire=motion.value==='shootLegacy';
 const firing=motion.value==='shoot'||legacyFire||backpedal;
 const movingJump=motion.value==='runningJump';
 const jump=motion.value==='jump'||movingJump,fall=motion.value==='fall',drop=motion.value==='drop';
 const jumpTime=time%1.05,jumpDuration=.71;
 const jumpPhase=Math.min(1,jumpTime/jumpDuration);
 const jumpVelocity=7.85*(1-2*jumpPhase);
 const dropTime=time%1.35,contactTime=.49,hasLanded=dropTime>=contactTime;
 const dropHeight=hasLanded?0:.92*(1-(dropTime/contactTime)**2);
 const lift=drop?dropHeight:jump?4*1.4*jumpPhase*(1-jumpPhase):0;
 const weapon=cuttleWeapons[labWeapon.value as CuttleWeapon];
 const input={
  dt,legacyFire,shooting:firing,recoil:firing?Math.max(0,1-(time%weapon.interval)/.077):0,
  vx:backpedal?-6.4:run||movingJump?6.4:motion.value==='damageWalk'?DEFAULT_PHYSICS.runSpeed*HOSTILE_SPEED_MULTIPLIER:0,hostileFooting:motion.value.startsWith('damage'),
  stride:movingJump,
  vy:drop?(hasLanded?0:-2-dropTime*15):fall?-9:jump&&jumpPhase<1?jumpVelocity:0,
  grounded:drop?hasLanded:!fall&&(!jump||jumpPhase>=1),
  landingDistance:drop?dropHeight:jump?lift:undefined,
  facing:1,aimX:Math.cos(angle('weaponAim')),aimY:Math.sin(angle('weaponAim')),aiming:true
 };
 if(live&&model==='tank'){
  tankDisplay.visible=true;
  tankDisplay.rotation.set(.12,Math.PI+Math.sin(time*1.05)*.58,.05);
 }else if(bombDisplay&&model==='bomb'){
  bombDisplay.group.visible=true;
  bombDisplay.group.rotation.set(.16,time*.85+.15,.04);
 }else if(live&&model==='blaster'&&blaster){
  blaster.visible=true;
 }else if(playing){
  if(dt>0)play.animate(previewActor,dt,angle('weaponAim'),value('tankInk'),cuttleWeapons[labWeapon.value as CuttleWeapon].interval);
 }else if(live){
  const realtime=live;
  if(workshopEnabled()&&clip&&clipSelect.value===clip.name){
   const elapsed=checked('pauseModel')?Math.min(t,clip.duration-.00001):t%clip.duration;
   realtime.previewWorkshop(clip,elapsed,dt);
   scrub.value=String(elapsed);
   $('clipTime').textContent=elapsed.toFixed(2)+' / '+clip.duration.toFixed(2)+' s';
  }else if(motion.value==='swimjump'&&model==='character'){
   const phase=Math.min(1,(time%1.28)/.91);
   const height=4*.92*phase*(1-phase);
   const swim={...input,vy:10*(1-2*phase),grounded:phase===1,landingDistance:height};
   realtime?.showSquid(swim,null,0);
   if(realtime)realtime.fluidGroup.position.set(0,height,1.62);
  }else if(realtime&&model==='squid'){
   realtime.showSquid(input,motion.value==='roll'?(time%1.25)/1.25:null,Math.PI/2);
   realtime.fluidGroup.position.set(0,0,1.62);
  }else if(realtime&&(motion.value==='squid'||motion.value==='squidNoBlob')){
   const beat=checked('pauseModel')?Math.min(time,1.4):time%1.4;
   scrub.disabled=false;
   scrub.max='1.4';
   scrub.value=String(beat);
   $('clipTime').textContent=beat.toFixed(3)+' / 1.4 s';
   const sink=beat<.72;
   const amount=sink?T.MathUtils.clamp((beat-.2)/diveDuration,0,1):1-T.MathUtils.clamp((beat-.72)/emergeDuration,0,1);
   realtime.group.position.y=0;
   realtime.fluidGroup.position.set(0,0,1.62);
   if(amount===0)realtime.show(atlasFrame('idle',0),input);
   else if(amount===1)realtime.showSquid(input,null,0);
   else realtime.showMorph(input,amount,sink,null,0,motion.value==='squid');
  }else if(motion.value==='roll'){
   const phase=(t%1.25)/1.25;
   const heading=Math.atan2(.75*Math.PI*Math.cos(phase*Math.PI),2.3);
   const progress=Math.min(1,phase*1.7);
   if(realtime?.showSquid(input,progress,heading)){
    realtime.fluidGroup.position.set(-.95+phase*1.9,Math.sin(phase*Math.PI)*.85,1.62);
   }
  }else{
   let source=inklingLabFrame(backpedal?'runshoot':firing?'shoot':motion.value,t,0);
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
   const throwTime=t%1.4;
   const frame:CuttleFrame=bombThrow&&throwTime<.77
    ?{row:'bomb',index:throwTime<.53?Math.min(2,throwTime*13):3+2*(throwTime-.53)/.24}
    :bombThrow?inklingLabFrame(run?'run':'idle',t,0):source;
   if(realtime?.show(frame,input)){
    realtime.group.position.y=lift;
    if(input.aimX<0)realtime.group.scale.x*=-1;
   }
  }
 }
 if(isLive)lookPass.render(renderer,scene,camera,currentLook);
 else renderer.render(scene,camera);
 replay.disabled=model!=='character'||(!live);
 for(const effect of Object.values(effects))effect.update(dt,0,0,hh*2);
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
