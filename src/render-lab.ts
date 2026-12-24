import {InklingAtlas} from './inkling-atlas';
import {CuttleAtlas,cuttleRoll,characterNames,type CharacterStyle,type CuttleFrame} from './cuttle-atlas';
import {FriendAliasRoll} from './friendalias-roll';
import {inklingLabFrame} from './inkling-motion';
import * as T from 'three';
import './render-lab.css';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const canvas=$<HTMLCanvasElement>('preview');
const renderer=new T.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.NoToneMapping;
const scene=new T.Scene();scene.background=new T.Color(0x51435f);
const camera=new T.OrthographicCamera(-1.5,1.5,1.5,-1.5,.1,10);camera.position.set(0,.8,5);
const guest=new InklingAtlas(),rollArt=new FriendAliasRoll(),cuttle=new CuttleAtlas();
scene.add(guest.mesh,rollArt.mesh,cuttle.mesh);
const motion=$<HTMLSelectElement>('motion'),cadence=$<HTMLSelectElement>('cadence');
const style=$<HTMLSelectElement>('style');
let time=0,last=performance.now(),character:CharacterStyle='friendalias';
style.onchange=()=>{
 character=style.value as CharacterStyle;time=0;
 const guest=character==='friendalias';
 $('styleTitle').textContent=characterNames[character];
 $('sourceLabel').textContent=guest?'ART BY FRIENDALIAS':'CUTTLE BY BUNNYBUNNYBAR / SHIKI';
 $('modeHint').textContent=guest?'Original source frames · fixed side view.':'Animation rendered from the purchased Cuttle rig.';
 $('guestCredit').textContent=guest?'Inkling sprite sheet by FriendAlias. Used with artist permission. Squid roll frames are a generated extension.':'Cuttle model and squid by BunnyBunnyBar / Shiki.';
 const bomb=motion.querySelector<HTMLOptionElement>('option[value=bomb]')!;
 bomb.disabled=bomb.hidden=guest;
 if(guest&&motion.value==='bomb')motion.value='idle';
 if(character!=='friendalias')cuttle.preload(character);
};
motion.onchange=()=>{time=0;};
function frame(now:number){
 const dt=Math.min(.05,(now-last)/1000);last=now;time+=dt;
 const w=canvas.clientWidth,h=canvas.clientHeight,ratio=renderer.getPixelRatio();
 if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio))renderer.setSize(w,h,false);
 const hh=motion.value==='jump'||motion.value==='roll'?1.55:1.15,aspect=w/Math.max(1,h);
 camera.left=-hh*aspect;camera.right=hh*aspect;camera.top=hh;camera.bottom=-hh;camera.updateProjectionMatrix();
 guest.mesh.visible=false;rollArt.mesh.visible=false;cuttle.mesh.visible=false;
 const fps=Number(cadence.value),t=fps?Math.floor(time*fps)/fps:time;
 if(motion.value==='roll'){
  const phase=(t%1.25)/1.25;
  const heading=Math.atan2(.75*Math.PI*Math.cos(phase*Math.PI),2.3);
  const progress=Math.min(1,phase*1.7);
  if(character==='friendalias'){
   rollArt.show(progress,0,heading);
   rollArt.mesh.position.set(-.95+phase*1.9,.31+Math.sin(phase*Math.PI)*.85,0);
  }else if(cuttle.show(character,cuttleRoll(progress),0,heading)){
   cuttle.mesh.position.x+=-.95+phase*1.9;
   cuttle.mesh.position.y+=Math.sin(phase*Math.PI)*.85;
  }
 }else{
  const source=inklingLabFrame(motion.value,t,0);
  const frame:CuttleFrame=motion.value==='bomb'?{row:'bomb',index:Math.floor(t*9)%6}:source;
  const art=character==='friendalias'?guest.mesh:cuttle.mesh;
  if(character==='friendalias')guest.show(source,undefined,0);
  else cuttle.show(character,frame,0);
  if(motion.value==='jump')art.position.y+=Math.max(0,Math.sin(((t*10)%11)/11*Math.PI))*.40;
 }
 renderer.render(scene,camera);requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
