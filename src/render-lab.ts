import {InklingAtlas} from './inkling-atlas';
import {inklingLabFrame} from './inkling-motion';
import { illustratedFrames,labIllustration,SPRITE_UNIT } from './sprite-frames';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils, MToonMaterial, type VRM } from '@pixiv/three-vrm';
import './render-lab.css';
import { ScreenStyles,isScreen,type ScreenStyle } from './screen-style';
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const canvas=$<HTMLCanvasElement>('preview');
const renderer=new T.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.NoToneMapping;
const scene=new T.Scene();scene.background=new T.Color(0x51435f);
const camera=new T.OrthographicCamera(-1.5,1.5,1.5,-1.5,.1,30);
const amb=new T.HemisphereLight(0xfff4de,0x8b83b9,1.05);const light=new T.DirectionalLight(0xffefdb,2.2);scene.add(amb,light);light.position.set(-3,4,5);
const fill=new T.DirectionalLight(0xa9dbe7,.5);fill.position.set(4,2,-3);scene.add(fill);
const stage=new T.Mesh(new T.CylinderGeometry(.78,.86,.12,64),new T.MeshStandardMaterial({color:0x211c31,roughness:.8}));stage.position.y=-.06;scene.add(stage);
const grid=new T.GridHelper(8,24,0x927c9b,0x6b597d);grid.position.y=-.13;scene.add(grid);
const ring=new T.Mesh(new T.RingGeometry(.81,.84,64),new T.MeshBasicMaterial({color:0xd6fa57,side:T.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.001;scene.add(ring);
type Mode='pbr'|'toon'|'anime'|ScreenStyle|'sprite'|'inkling';let mode:Mode='anime',vrm:VRM|null=null,modelRoot=new T.Group(),modelHeight=1.6;scene.add(modelRoot);
const variants=new Map<T.Material,{pbr:T.Material;toon:T.Material}>();
const meshes:{mesh:T.Mesh;original:T.Material|T.Material[];visible:boolean}[]=[];
const gradient=new T.DataTexture(new Uint8Array([70,150,255]),3,1,T.RedFormat);gradient.minFilter=T.NearestFilter;gradient.magFilter=T.NearestFilter;gradient.generateMipmaps=false;gradient.needsUpdate=true;
const hiddenOutline=new T.MeshBasicMaterial({visible:false});
function alternate(m:T.Material,style:'pbr'|'toon'){
 if(m instanceof MToonMaterial&&m.isOutline)return hiddenOutline;
 if(!variants.has(m)){
  const orig=m as T.MeshStandardMaterial|MToonMaterial;
  const color=orig.color?.clone()||new T.Color(0xffffff);
  const opts={map:orig.map||null,color,side:m.side,transparent:m.transparent,opacity:m.opacity,alphaTest:m.alphaTest,depthWrite:m.depthWrite};
  // Preserve transparent facial details and their original texture; unlit overlays stay unlit.
  if(m instanceof T.MeshBasicMaterial){variants.set(m,{pbr:m,toon:m});}
  else {variants.set(m,{pbr:new T.MeshStandardMaterial({...opts,roughness:.65,metalness:0}),toon:new T.MeshToonMaterial({...opts,gradientMap:gradient})});}
 }
 return variants.get(m)![style];
}
const names={inkling:'FRIENDALIAS / ORIGINAL PIXEL ART',pbr:'SOFT 3D / PBR',toon:'CEL SHADED / 3 BANDS',anime:'ANIME / MTOON',poster:'GRAPHIC / 2D INK',manga:'MANGA / SCREENTONE',pixel:'PIXEL / LIVE SPRITE',sprite:'ILLUSTRATED / FRAME SPRITE',riso:'RISOGRAPH / TWO INKS',noir:'FILM NOIR / CHIAROSCURO',neon:'NEON / ETCHING',storybook:'STORYBOOK / PAPER GRAIN'};
const post=new ScreenStyles();

const spriteScene=new T.Scene();spriteScene.background=new T.Color(0x51435f);
const spriteCamera=new T.OrthographicCamera(-1.5,1.5,1.5,-1.5,.1,10);spriteCamera.position.z=5;spriteCamera.position.y=.8;
const spriteLoader=new T.TextureLoader();
const spriteMats=illustratedFrames.map((_,i)=>{const map=spriteLoader.load('/characters/motion/'+i+'.webp');map.colorSpace=T.SRGBColorSpace;return new T.SpriteMaterial({map,transparent:true,depthWrite:false,toneMapped:false});});
const sprite=new T.Sprite(spriteMats[0]);spriteScene.add(sprite);const guest=new InklingAtlas();spriteScene.add(guest.mesh);

function apply(style:Mode){mode=style;canvas.parentElement!.dataset.style=style;$('styleTitle').textContent=names[mode];$('sourceLabel').textContent=style==='inkling'?'TRUE 2D · ART BY FRIENDALIAS':style==='sprite'?'TRUE 2D · 16 ILLUSTRATED MOTION FRAMES':isScreen(style)?'LIVE 3D → 2D IMAGE PROCESSING':'LIVE 3D · CC0 SAMPLE MODEL';$('modeHint').textContent=style==='inkling'?'Original source frames · fixed side view.':style==='sprite'?'8 running + 8 jump/landing frames · fixed side view.':isScreen(style)?'Live skeletal animation with a 2D art treatment.':'Choose a style to compare the same model, lighting and pose.';document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
 const guestMode=style==='inkling';$('guestCredit').hidden=!guestMode;document.querySelectorAll<HTMLOptionElement>('[data-atlas-only]').forEach(o=>{o.hidden=!guestMode;o.disabled=!guestMode;});if(!guestMode&&['shoot','runshoot','squid'].includes(motion.value))motion.value='idle';
 const fixed=style==='inkling'||style==='sprite';angle.disabled=lightAngle.disabled=fixed;document.querySelectorAll<HTMLButtonElement>('[data-angle]').forEach(b=>b.disabled=fixed);
 for(const x of meshes){if(style==='anime'||isScreen(style)||style==='sprite'||style==='inkling'){x.mesh.material=x.original;x.mesh.visible=x.visible;}else{const orig=Array.isArray(x.original)?x.original:[x.original];const mats=orig.map(m=>alternate(m,style));x.mesh.material=Array.isArray(x.original)?mats:mats[0];x.mesh.visible=x.visible&&mats.some(m=>m.visible);}}
}
document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.onclick=()=>apply(b.dataset.mode as Mode));
const angle=$<HTMLInputElement>('angle'),lightAngle=$<HTMLInputElement>('light'),motion=$<HTMLSelectElement>('motion'),cadence=$<HTMLSelectElement>('cadence');
document.querySelectorAll<HTMLButtonElement>('[data-angle]').forEach(b=>b.onclick=()=>{angle.value=b.dataset.angle!;});
const loader=new GLTFLoader();loader.register(p=>new VRMLoaderPlugin(p));
loader.load('/models/shibu-sample.vrm',gltf=>{
 vrm=gltf.userData.vrm as VRM;VRMUtils.rotateVRM0(vrm);VRMUtils.removeUnnecessaryVertices(vrm.scene);VRMUtils.combineSkeletons(vrm.scene);
 modelRoot.add(vrm.scene);vrm.scene.updateMatrixWorld(true);
 const bounds=new T.Box3().setFromObject(vrm.scene);const size=bounds.getSize(new T.Vector3());modelHeight=Math.max(1,size.y);vrm.scene.position.y-=bounds.min.y;
 vrm.scene.traverse(o=>{if(o instanceof T.Mesh){o.frustumCulled=false;meshes.push({mesh:o,original:o.material,visible:o.visible});for(const m of Array.isArray(o.material)?o.material:[o.material]){
   if(m instanceof MToonMaterial){m.shadingToonyFactor=.97;m.shadingShiftFactor=-.02;m.outlineColorFactor.set(0x292033);if(m.isOutline){m.outlineWidthFactor=Math.max(m.outlineWidthFactor,.003);}}
 }}});apply(mode);$('loading').hidden=true;
},p=>{if(p.total)$('loading').textContent='Loading model… '+Math.round(p.loaded/p.total*100)+'%';},err=>{$('loading').textContent='Could not load the sample model. Refresh to retry.';console.error(err);});
type Bone='hips'|'spine'|'chest'|'head'|'leftUpperArm'|'rightUpperArm'|'leftLowerArm'|'rightLowerArm'|'leftUpperLeg'|'rightUpperLeg'|'leftLowerLeg'|'rightLowerLeg'|'leftFoot'|'rightFoot';
function pose(t:number){if(!vrm)return;const h=vrm.humanoid;h.resetNormalizedPose();modelRoot.position.y=0;
 const bone=(name:Bone,x=0,y=0,z=0)=>{const o=h.getNormalizedBoneNode(name);if(o)o.rotation.set(x,y,z);};
 const m=motion.value;if(m==='pose')return;
 const fps=Number(cadence.value);if(fps>0)t=Math.floor(t*fps)/fps;
 // Normalized humanoid rest pose is a T-pose; lower arms for a relaxed baseline.
 const cycle=t*8.5,s=Math.sin(cycle),opp=-s;
 let run=m==='run',jump=m==='jump';const j=jump?(Math.sin(t*3.4)+1)/2:0;
 modelRoot.position.y=run?Math.abs(Math.sin(cycle))*.045:jump?j*.42:Math.sin(t*2.6)*.008;
 bone('spine',run?-.12:jump?-.14:0,Math.sin(t*2)*.025,0);
 bone('head',run?-.07:0,Math.sin(t*1.4)*.035,0);
 bone('leftUpperArm',run?opp*.65:jump?.45:0,0,1.20);bone('rightUpperArm',run?s*.65:jump?.45:0,0,-1.20);
 bone('leftLowerArm',run?-.85:jump?-.85:-.14,0,0);bone('rightLowerArm',run?-.85:jump?-.85:-.14,0,0);
 // VRM 0 normalized bone space faces -Z before the scene rotation.
 bone('leftUpperLeg',run?s*.7:jump?.5*j:0,0,0);bone('rightUpperLeg',run?opp*.7:jump?.3*j:0,0,0);
 bone('leftLowerLeg',run?-Math.max(0,s)*.95:jump?-j*.75:0);bone('rightLowerLeg',run?-Math.max(0,opp)*.95:jump?-j*.75:0);
 bone('leftFoot',run?-.10:0);bone('rightFoot',run?-.10:0);
}
let last=performance.now(),time=0;function frame(now:number){const dt=Math.min(.05,(now-last)/1000);last=now;time+=dt;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(canvas.width!==Math.floor(w*renderer.getPixelRatio())||canvas.height!==Math.floor(h*renderer.getPixelRatio()))renderer.setSize(w,h,false);
 const hh=modelHeight*.72,aspect=w/Math.max(1,h);camera.left=-hh*aspect;camera.right=hh*aspect;camera.top=hh;camera.bottom=-hh;camera.updateProjectionMatrix();
 const a=Number(angle.value)*Math.PI/180;camera.position.set(Math.sin(a)*5,modelHeight*.64,Math.cos(a)*5);camera.lookAt(0,modelHeight*.63,0);
 const l=Number(lightAngle.value)*Math.PI/180;light.position.set(Math.sin(l)*4,4,Math.cos(l)*4);$('angleValue').textContent=angle.value+'°';$('lightValue').textContent=lightAngle.value+'°';
 pose(time);vrm?.update(dt);
 const screen=isScreen(mode);
 stage.visible=grid.visible=ring.visible=!screen;
 if(isScreen(mode))post.draw(renderer,scene,camera,mode,w,h);
 else if(mode==='sprite'||mode==='inkling'){
  sprite.visible=mode==='sprite';guest.mesh.visible=false;
  const t=Number(cadence.value)?Math.floor(time*Number(cadence.value))/Number(cadence.value):time;
  if(mode==='inkling'){guest.show(inklingLabFrame(motion.value,time,Number(cadence.value)),undefined,0);if(motion.value==='jump')guest.mesh.position.y+=Math.max(0,Math.sin(((time*10)%11)/11*Math.PI))*.40;}else {
  const index=labIllustration(motion.value,time,Number(cadence.value));const f=illustratedFrames[index];sprite.material=spriteMats[index];sprite.scale.set(f.w*SPRITE_UNIT,f.h*SPRITE_UNIT,1);sprite.position.y=f.h*SPRITE_UNIT/2+(motion.value==='jump'?Math.max(0,Math.sin((t%1)*Math.PI))*.43:0);}
  spriteCamera.left=-hh*aspect;spriteCamera.right=hh*aspect;spriteCamera.top=hh;spriteCamera.bottom=-hh;spriteCamera.updateProjectionMatrix();renderer.render(spriteScene,spriteCamera);
 }else renderer.render(scene,camera);
 requestAnimationFrame(frame);}
requestAnimationFrame(frame);
