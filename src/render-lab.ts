import {InklingAtlas,runnerFrame,pixelWeaponAnchor} from './inkling-atlas';
import {FriendAliasRoll} from './friendalias-roll';
import {inklingLabFrame} from './inkling-motion';
import {labIllustration} from './sprite-frames';
import {AnimeAtlas,animeFrame,animeWeaponAnchor,ANIME_FLUID_FRAME} from './anime-atlas';
import {WeaponRig} from './weapon-rig';
import * as T from 'three';
import './render-lab.css';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const canvas=$<HTMLCanvasElement>('preview');
const renderer=new T.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
renderer.outputColorSpace=T.SRGBColorSpace;
renderer.toneMapping=T.NoToneMapping;
const scene=new T.Scene();
scene.background=new T.Color(0x51435f);
const camera=new T.OrthographicCamera(-1.5,1.5,1.5,-1.5,.1,10);
camera.position.set(0,.8,5);

const anime=new AnimeAtlas();scene.add(anime.mesh);
const guest=new InklingAtlas(true),squid=new InklingAtlas();
const weapon=new WeaponRig();scene.add(weapon.group,squid.mesh);
scene.add(guest.mesh);
const rollArt=new FriendAliasRoll();scene.add(rollArt.mesh);
const motion=$<HTMLSelectElement>('motion'),cadence=$<HTMLSelectElement>('cadence');

type Mode='sprite'|'inkling';
let mode:Mode='inkling';
function apply(style:Mode){
 mode=style;
 const guestMode=style==='inkling';
 $('styleTitle').textContent=guestMode?'FRIENDALIAS / ORIGINAL PIXEL ART':'ANIME / FRAME SPRITE';
 $('sourceLabel').textContent=guestMode?'ART BY FRIENDALIAS':'16 ORIGINAL ANIME MOTION FRAMES';
 $('modeHint').textContent=guestMode?'Original source frames · independent weapon aim.':'Idle, fire, run, jump, landing and squid · independent weapon aim.';
 $('guestCredit').hidden=!guestMode;
 document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
 document.querySelectorAll<HTMLOptionElement>('[data-atlas-only]').forEach(o=>{o.hidden=!guestMode;o.disabled=!guestMode;});
 if(!guestMode&&motion.value==='roll')motion.value='idle';
}
document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.onclick=()=>apply(b.dataset.mode as Mode));
apply(mode);

let last=performance.now(),time=0;
function frame(now:number){
 const dt=Math.min(.05,(now-last)/1000);last=now;time+=dt;
 const w=canvas.clientWidth,h=canvas.clientHeight,ratio=renderer.getPixelRatio();
 if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio))renderer.setSize(w,h,false);
 const hh=motion.value==='jump'?1.55:1.15,aspect=w/Math.max(1,h);
 camera.left=-hh*aspect;camera.right=hh*aspect;camera.top=hh;camera.bottom=-hh;
 camera.updateProjectionMatrix();
 anime.mesh.visible=false;
 guest.mesh.visible=false;
 squid.mesh.visible=false;weapon.group.visible=false;
 rollArt.mesh.visible=false;
 const fps=Number(cadence.value),t=fps?Math.floor(time*fps)/fps:time;
 if(mode==='inkling'&&motion.value==='roll'&&rollArt.ready){
  const phase=(t%1.25)/1.25;
  rollArt.show(Math.min(1,phase*1.7),0,Math.atan2(.75*Math.PI*Math.cos(phase*Math.PI),2.3));
  rollArt.mesh.position.set(-.95+phase*1.9,.31+Math.sin(phase*Math.PI)*.85,0);
 }else if(mode==='inkling'){
  const frame=inklingLabFrame(motion.value,time,fps);
  if(frame.row==='squid')squid.show(frame,undefined,0);
  else{
   const body=runnerFrame(frame),lift=motion.value==='jump'?Math.max(0,Math.sin(((time*10)%11)/11*Math.PI))*.40:0;
   guest.show(body,undefined,0);guest.mesh.position.y+=lift;
   const anchor=pixelWeaponAnchor(body,1);anchor.y+=lift;
   const angle=Number($<HTMLInputElement>('aim-angle').value)*Math.PI/180;
   weapon.show(anchor,Math.cos(angle),Math.sin(angle),true,.1);
  }
 }else{
  const m=motion.value;
  const index=m==='squid'?ANIME_FLUID_FRAME:m==='shoot'?1:m==='runshoot'?8+Math.floor(t*12)%2:animeFrame(labIllustration(m,time,fps),false,m==='run',m!=='jump');
  anime.show(index,0);
  const lift=m==='jump'?Math.max(0,Math.sin((t%1)*Math.PI))*.43:0;
  anime.mesh.position.y+=lift;
  if(m!=='squid'){
   const anchor=animeWeaponAnchor(index,1);anchor.y+=lift;
   const angle=Number($<HTMLInputElement>('aim-angle').value)*Math.PI/180;
   weapon.show(anchor,Math.cos(angle),Math.sin(angle),false,.1);
  }
 }
 renderer.render(scene,camera);
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
