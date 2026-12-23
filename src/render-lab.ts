import {InklingAtlas} from './inkling-atlas';
import {FriendAliasRoll} from './friendalias-roll';
import {inklingLabFrame} from './inkling-motion';
import {VariantAtlas,frameMetrics,illustratedGun,variantLabFrame} from './variant-atlas';
import {ArmRig} from './arm-rig';
import {styleNames,type GameStyle} from './character-styles';
import * as T from 'three';
import './render-lab.css';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const canvas=$<HTMLCanvasElement>('preview');
const renderer=new T.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.NoToneMapping;
const scene=new T.Scene();scene.background=new T.Color(0x51435f);
const camera=new T.OrthographicCamera(-1.5,1.5,1.5,-1.5,.1,10);camera.position.set(0,.8,5);
const variant=new VariantAtlas(),guest=new InklingAtlas(),rollArt=new FriendAliasRoll(),weapon=new ArmRig();
scene.add(variant.mesh,guest.mesh,rollArt.mesh,weapon.group);
const motion=$<HTMLSelectElement>('motion'),cadence=$<HTMLSelectElement>('cadence'),angle=$<HTMLInputElement>('aim-angle');
let mode:GameStyle='inkling',time=0;
function apply(style:GameStyle){
 mode=style;time=0;
 const pixel=style==='inkling';
 $('styleTitle').textContent=styleNames[style].toUpperCase();
 $('sourceLabel').textContent=pixel?'ORIGINAL PIXEL ART BY FRIENDALIAS':'69 DISTINCT ANIMATION FRAMES';
 $('modeHint').textContent=pixel?'Original weapon poses.':'Articulated shoulder, elbow and grip · adjustable aim.';
 angle.disabled=pixel;
 $('guestCredit').textContent=pixel?'Inkling sprite sheet by FriendAlias. Used with artist permission. Squid roll frames are a generated extension.':'Original illustration and motion inspired by the FriendAlias sheet, used with artist permission.';
 document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
 document.querySelectorAll<HTMLOptionElement>('[data-illustrated-only]').forEach(o=>{o.hidden=pixel;o.disabled=pixel;});
 if(pixel&&['charger','bomb'].includes(motion.value))motion.value='idle';
 if(!pixel)variant.preload(style);
}
document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.onclick=()=>apply(b.dataset.mode as GameStyle));
motion.onchange=()=>{time=0;};
apply(mode);
let last=performance.now();
function frame(now:number){
 const dt=Math.min(.05,(now-last)/1000);last=now;time+=dt;
 const w=canvas.clientWidth,h=canvas.clientHeight,ratio=renderer.getPixelRatio();
 if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio))renderer.setSize(w,h,false);
 const hh=motion.value==='jump'||motion.value==='roll'?1.55:1.15,aspect=w/Math.max(1,h);
 camera.left=-hh*aspect;camera.right=hh*aspect;camera.top=hh;camera.bottom=-hh;camera.updateProjectionMatrix();
 variant.mesh.visible=false;guest.mesh.visible=false;rollArt.mesh.visible=false;weapon.group.visible=false;
 const fps=Number(cadence.value),t=fps?Math.floor(time*fps)/fps:time;
 const m=motion.value,phase=(t%1.25)/1.25;
 const heading=Math.atan2(.75*Math.PI*Math.cos(phase*Math.PI),2.3);
 if(mode==='inkling'&&m==='roll'){
  rollArt.show(Math.min(1,phase*1.7),0,heading);
  rollArt.mesh.position.set(-.95+phase*1.9,.31+Math.sin(phase*Math.PI)*.85,0);
 }else if(mode==='inkling'){
  guest.show(inklingLabFrame(m,t,0),undefined,0);
  if(m==='jump')guest.mesh.position.y+=Math.max(0,Math.sin(((t*10)%11)/11*Math.PI))*.40;
 }else{
  const pose=variantLabFrame(m,t)??inklingLabFrame(m,t,0);
  if(m==='roll')pose.index=Math.min(7,Math.floor(phase*10)%8);
  const shown=variant.show(mode,pose,0,heading);
  const lift=m==='jump'?Math.max(0,Math.sin(((t*10)%11)/11*Math.PI))*.40:0;
  variant.mesh.position.y+=lift;
  if(m==='roll')variant.mesh.position.set(-.95+phase*1.9,.31+Math.sin(phase*Math.PI)*.85,0);
  const metrics=frameMetrics(mode,pose);
  if(shown&&metrics.body){
   const rad=Number(angle.value)*Math.PI/180;
   const shoulder={x:metrics.shoulder.x,y:metrics.shoulder.y+lift};
   if(pose.row==='bomb')weapon.showBomb(shoulder,Math.cos(rad),Math.sin(rad),1,mode,pose.index,.1);
   else weapon.show(shoulder,Math.cos(rad),Math.sin(rad),1,mode,illustratedGun(mode),.1);
  }
 }
 renderer.render(scene,camera);requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
