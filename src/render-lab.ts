import {InkGallery} from './ink-gallery';
import {diveDuration,emergeDuration} from './inkling-transform';
import {loadWorkshopClip,workshopNames} from './inkling-workshop';
import {RaivoSpawn} from './raivo-spawn';
import type {LiveCuttle} from './cuttle-live';
import {avatar} from './actors';
import {RenderLabPlay} from './render-lab-play';
import {setTankLevel,tintTank} from './ink-tank';
import {characterInk,playerInk,SALMON_INK} from './ink-palette';
import {currentInkFinish,setInkFinish} from './ink-finish';
import {paintedParts,savedRunnerColors} from './runner-colors';
import {SplatBombModel} from './splat-bomb-model';
import {cuttleWeapons,type CuttleWeapon} from './cuttle-weapons';
import {atlasFrame} from './inkling-motion';
import {enemyMotions,enemyPose,inklingPose} from './render-lab-poses';
import {fitCanvas} from './fit-canvas';
import * as T from 'three';
import {fetchCharacterAsset} from './character-assets';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {defaultCuttleLook,defaultPreset,modelDitherPreset,lookKeys,lookRanges,nextRenderPreset,presetLook,readShownLook,renderLooks,
 saveGameLook,saveShownLook,type SavedLook} from './render-looks';
import {ModelLook} from './model-look';
import {RenderLookPass} from './render-look-pass';
import {createEnemyVisual} from './enemy-visual';
import {enemyStats} from './combat-art';
import {hasEnemyModel} from './enemy-model';
import {isSalmon} from './salmon-enemy';
import type {EnemyKind} from './maps';
import './render-lab.css';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const canvas=$<HTMLCanvasElement>('preview');
let inkGallery:InkGallery|undefined;
let galleryActive=false;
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
const playAvailable=()=>!galleryActive&&!!live&&modelView.value==='character';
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
let currentLook=readShownLook();
for(const [index,preset] of renderLooks.entries())lookSelect.add(new Option(preset.name,String(index),index===defaultPreset,
 index===defaultPreset));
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
 if(galleryActive){
  $('modeHint').textContent='Drag to turn the ball and block. The floor and wall show it as in the game.';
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
 applyStatus.textContent=saveShownLook(currentLook)&&saveGameLook(currentLook)
  ?'Look applied and saved for this browser.'
  :'Your browser blocked saving the look.';
};
/** The Inkling and her things, in the colors picked in the game. */
function tintInkling(){
 const colors=savedRunnerColors();
 setInkFinish(currentInkFinish(),colors);
 const parts=paintedParts(colors,playerInk.top);
 previewActor.setColors(playerInk,parts);
 bombDisplay?.setPalette(playerInk);
 tintTank(tankDisplay,parts.tank);
}
addEventListener('storage',tintInkling);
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
  salmonMotion.replaceChildren(...enemyMotions(kind).map(([name,value])=>new Option(name,value)));
  salmonMotion.value='patrol';
  time=0;
 }
 setLookHint();
 refreshPlay();
 refreshWorkshop();
}
function switchLab(tab:'character'|'gallery'){
 if(tab!=='character'&&play.active)play.toggle(false);
 galleryActive=tab==='gallery';
 for(const name of ['character','gallery'] as const)$(name+'Tab').setAttribute('aria-pressed',String(name===tab));
 $('galleryControls').hidden=!galleryActive;
 for(const id of ['characterControls','characterOptions','resetView','guestCredit'])$(id).hidden=tab!=='character';
 for(const id of ['modelView','orbit','tilt'])$(id).parentElement!.hidden=tab!=='character';
 canvas.setAttribute('aria-label',galleryActive?'Ink viewer':'Character animation preview');
 if(tab==='character'){tintInkling();refreshModel();}
 else{
  inkGallery??=new InkGallery(canvas);
  setLookHint();
 }
 inkGallery?.setActive(galleryActive);
}
$('galleryTab').onclick=()=>switchLab('gallery');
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
 tintInkling();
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
/** Everything stands this far forward, in front of the backdrop. */
const stageZ=1.62;
const jumping=()=>['jump','runningJump'].includes(motion.value);
/** The height the camera looks at. */
function lookHeight(model:string,kind:EnemyKind|undefined,playing:boolean){
 if(kind)return enemyStats[kind].height*.52;
 if(model==='squid')return .37;
 return model==='character'&&jumping()&&!playing&&!clip?1.48:.76;
}
/** Half the height the camera shows. */
function viewHeight(model:string,kind:EnemyKind|undefined,playing:boolean){
 if(kind)return enemyStats[kind].height*.88;
 if(workshopEnabled()&&clip)return 1.4;
 if(model==='character'&&jumping()&&!playing)return 1.76;
 if(model==='squid')return .64;
 if(model==='bomb'||model==='tank')return .56;
 if(model==='blaster')return .76;
 return playing||jumping()||['roll','drop','swimjump'].includes(motion.value)?1.55:1.15;
}
function aimCamera(model:string,kind:EnemyKind|undefined,playing:boolean){
 if(live||kind){
  const yaw=angle('orbit'),pitch=angle('tilt'),y=lookHeight(model,kind,playing);
  camera.position.set(5*Math.sin(yaw)*Math.cos(pitch),y+5*Math.sin(pitch),stageZ+5*Math.cos(yaw)*Math.cos(pitch));
  camera.lookAt(0,y,stageZ);
 }else{
  camera.position.set(0,.8,5);
  camera.lookAt(0,.8,0);
 }
 const height=viewHeight(model,kind,playing),aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
 camera.left=-height*aspect;camera.right=height*aspect;camera.top=height;camera.bottom=-height;
 camera.updateProjectionMatrix();
 return height;
}
/** Hide everything, and undo what the last pose moved. */
function clearStage(kind:EnemyKind|undefined,playing:boolean){
 previewActor.group.visible=!!live;
 if(live&&!playing){
  live.group.visible=live.fluidGroup.visible=live.morphGroup.visible=false;
  live.group.position.y=0;
  live.fluidGroup.position.set(0,0,stageZ);
  previewActor.group.position.set(0,0,0);
  previewActor.runner.visible=previewActor.fluid.visible=true;
  previewActor.runner.scale.x=previewActor.fluid.scale.x=1;
 }
 if(blaster)blaster.visible=false;
 if(bombDisplay)bombDisplay.group.visible=false;
 tankDisplay.visible=false;
 for(const [each,visual] of salmonPreviews)visual.body.visible=each===kind;
}
function showTimeline(at:number,text:string){
 scrub.value=String(at);
 $('clipTime').textContent=text;
}
/** Show the chosen animation. `t` is `time` held back to the pose cadence. */
function showInkling(live:LiveCuttle,model:string,t:number,dt:number){
 const {input,lift,frame}=inklingPose(motion.value,time,dt,fireInterval(),angle('weaponAim'));
 if(workshopEnabled()&&clip&&clipSelect.value===clip.name){
  const elapsed=checked('pauseModel')?Math.min(t,clip.duration-.00001):t%clip.duration;
  live.previewWorkshop(clip,elapsed,dt);
  showTimeline(elapsed,elapsed.toFixed(2)+' / '+clip.duration.toFixed(2)+' s');
 }else if(motion.value==='swimjump'&&model==='character'){
  const phase=Math.min(1,(time%1.28)/.91),height=4*.92*phase*(1-phase);
  live.showSquid({...input,vy:10*(1-2*phase),grounded:phase===1,landingDistance:height},null,0);
  live.fluidGroup.position.set(0,height,stageZ);
 }else if(model==='squid'){
  live.showSquid(input,motion.value==='roll'?(time%1.25)/1.25:null,Math.PI/2);
  live.fluidGroup.position.set(0,0,stageZ);
 }else if(motion.value==='squid'||motion.value==='squidNoBlob'){
  const beat=checked('pauseModel')?Math.min(time,1.4):time%1.4,sink=beat<.72;
  scrub.disabled=false;
  scrub.max='1.4';
  showTimeline(beat,beat.toFixed(3)+' / 1.4 s');
  const amount=sink?T.MathUtils.clamp((beat-.2)/diveDuration,0,1):1-T.MathUtils.clamp((beat-.72)/emergeDuration,0,1);
  if(amount===0)live.show(atlasFrame('idle',0),input);
  else if(amount===1)live.showSquid(input,null,0);
  else live.showMorph(input,amount,sink,null,0,motion.value==='squid');
 }else if(motion.value==='roll'){
  const phase=(t%1.25)/1.25;
  const heading=Math.atan2(.75*Math.PI*Math.cos(phase*Math.PI),2.3);
  if(live.showSquid(input,Math.min(1,phase*1.7),heading)){
   live.fluidGroup.position.set(-.95+phase*1.9,Math.sin(phase*Math.PI)*.85,stageZ);
  }
 }else if(live.show(frame(t),input)){
  live.group.position.y=lift;
  if(input.aimX<0)live.group.scale.x*=-1;
 }
}
function showModel(model:string,t:number,dt:number){
 if(!live)return;
 if(model==='tank'){
  tankDisplay.visible=true;
  tankDisplay.rotation.set(.12,Math.PI+Math.sin(time*1.05)*.58,.05);
 }else if(bombDisplay&&model==='bomb'){
  bombDisplay.group.visible=true;
  bombDisplay.group.rotation.set(.16,time*.85+.15,.04);
 }else if(blaster&&model==='blaster')blaster.visible=true;
 else if(play.active){
  if(dt>0)play.animate(previewActor,dt,angle('weaponAim'),value('tankInk'),fireInterval());
 }else showInkling(live,model,t,dt);
}
const fireInterval=()=>cuttleWeapons[labWeapon.value as CuttleWeapon].interval;
function draw(dt:number){
 fitCanvas(renderer);
 if(galleryActive&&inkGallery){inkGallery.render(renderer,dt);return;}
 const kind=selectedSalmon(),playing=!!live&&play.active;
 const model=live||kind?modelView.value:'character';
 const height=aimCamera(model,kind,playing);
 clearStage(kind,playing);
 const fps=Number(cadence.value),t=fps?Math.floor(time*fps)/fps:time;
 if(kind){
  salmonPreviews.get(kind)!.update(enemyPose(kind,salmonMotion.value,t,angle('orbit')));
  lookPass.render(renderer,scene,camera,currentLook);
  replay.disabled=true;
  return;
 }
 showModel(model,t,dt);
 if(live)lookPass.render(renderer,scene,camera,currentLook);
 else renderer.render(scene,camera);
 replay.disabled=model!=='character'||!live;
 for(const effect of Object.values(effects))effect.update(dt,0,0,height*2);
}
function frame(now:number){
 const moving=(live||selectedSalmon()||galleryActive)&&!checked('pauseModel');
 const dt=moving?Math.min(.05,(now-last)/1000):0;
 last=now;time+=dt;
 play.poll();
 draw(dt);
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
