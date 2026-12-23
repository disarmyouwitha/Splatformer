import {InklingAtlas} from './inkling-atlas';
import {InklingMotion} from './inkling-motion';
import { illustratedFrames,IllustratedMotion,SPRITE_UNIT } from './sprite-frames';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadCharacter,type CharacterInput} from './character';
export const cyan=0x15dfb9, amber=0xfda45c;
export function material(color:number,metalness=.15,roughness=.38){return new T.MeshStandardMaterial({color,metalness,roughness});}
export function mesh(g:T.BufferGeometry,m:T.Material,x=0,y=0,z=0){const o=new T.Mesh(g,m);o.position.set(x,y,z);return o;}
export const sphere=new T.SphereGeometry(1,16,10),box=new T.BoxGeometry(1,1,1);
export function orb(m:T.Material,x:number,y:number,z:number,sx:number,sy=sx,sz=sx){const o=mesh(sphere,m,x,y,z);o.scale.set(sx,sy,sz);return o;}
export function cube(m:T.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number){const o=mesh(box,m,x,y,z);o.scale.set(sx,sy,sz);return o;}
const frames=[{w:265,h:494,height:1.56},{w:389,h:464,height:1.47},{w:406,h:464,height:1.47},{w:432,h:362,height:1.13},{w:333,h:354,height:1.1},{w:520,h:285,height:.69}];
export function avatar(){
 const group=new T.Group(),runner=new T.Group(),fluid=new T.Group();
 const gun=new T.Group(),legs:T.Group[]=[];runner.add(gun);
 const shell=new T.MeshToonMaterial({color:0x2a3348}), mint=new T.MeshToonMaterial({color:0x20cba9}), cap=new T.MeshToonMaterial({color:0xd4f7e3});
 gun.add(cube(shell,0,0,0,.43,.15,.16),cube(mint,.05,.045,0,.32,.13,.18),cube(shell,-.06,-.092,0,.105,.18,.12),cube(cap,.245,0,0,.12,.09,.12),orb(mint,-.19,.09,0,.10,.12,.09));
 gun.visible=false;
 let character:Awaited<ReturnType<typeof loadCharacter>>|null=null;
 const loader=new T.TextureLoader();
 const mats=frames.map((_,i)=>{const map=loader.load('/characters/'+i+'.webp');map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return new T.MeshBasicMaterial({map,transparent:true,alphaTest:.18,depthWrite:false,side:T.DoubleSide,toneMapped:false});});
 const geometry=new T.PlaneGeometry(1,1);
 const art=new T.Mesh(geometry,mats[0]),swimArt=new T.Mesh(geometry,mats[5]);
 art.position.z=1.27;swimArt.position.z=1.27;runner.add(art);fluid.add(swimArt);
 let customRunner=false,customFluid=false,illustrated=false,inkling=false;
 const inklingMotion=new InklingMotion(),inklingArt=new InklingAtlas(),inklingSwim=new InklingAtlas();runner.add(inklingArt.mesh);fluid.add(inklingSwim.mesh);
 const illustratedMotion=new IllustratedMotion();
 const illustratedMats=illustratedFrames.map((_,i)=>{const map=loader.load('/characters/motion/'+i+'.webp');map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return new T.MeshBasicMaterial({map,transparent:true,alphaTest:.18,depthWrite:false,side:T.DoubleSide,toneMapped:false});});
 function animateIllustration(input:CharacterInput){const index=illustratedMotion.update(input.dt,input.vx,input.vy,input.grounded),f=illustratedFrames[index];art.material=illustratedMats[index];art.scale.set(f.w*SPRITE_UNIT,f.h*SPRITE_UNIT,1);art.position.y=f.h*SPRITE_UNIT/2;art.rotation.z=0;}

 function sizeArt(o:T.Mesh,index:number,bob=0){const f=frames[index];o.scale.set(f.height*f.w/f.h,f.height,1);o.position.y=f.height/2+bob;o.material=mats[index];}
 sizeArt(art,0);sizeArt(swimArt,5);
 group.add(runner,fluid);fluid.visible=false;
 const fluidBody=new T.Group(),tentacles:T.Group[]=[];
 const ink=new T.MeshToonMaterial({color:0x10b896}),lightInk=new T.MeshToonMaterial({color:0x75fbd2}),deep=new T.MeshToonMaterial({color:0x174b53}),eye=new T.MeshBasicMaterial({color:0xfff5d9});
 fluid.add(fluidBody);fluidBody.position.set(0,.29,1.0);
 // A compact, original cuttlefish-like silhouette; tapered body & independently flexing arms.
 fluidBody.add(orb(ink,.08,0,0,.35,.22,.23),orb(lightInk,.16,.095,.09,.25,.11,.15),orb(deep,-.12,-.02,.05,.19,.17,.18));
 for(let i=0;i<6;i++){const t=new T.Group();let y=(i%3-1)*.075,z=i<3?.093:-.093;t.position.set(-.19,y,z);const curve=new T.CatmullRomCurve3([new T.Vector3(),new T.Vector3(-.10,-.02,0),new T.Vector3(-.22,-.04+(i%3-1)*.04,0),new T.Vector3(-.31,-.015+(i%3-1)*.075,0)]);t.add(mesh(new T.TubeGeometry(curve,12,.040-i%3*.005,8,false),ink));fluidBody.add(t);tentacles.push(t);}
 fluidBody.add(orb(eye,.04,.045,.206,.072,.084,.026),orb(deep,.069,.045,.226,.035,.052,.012),orb(lightInk,.081,.071,.238,.012,.016,.008));
 swimArt.visible=false;customFluid=true;
 loadCharacter('/models/shibu-sample.vrm',runner,gun).then(c=>{character=c;art.visible=illustrated;c.pivot.visible=!illustrated&&!inkling;customRunner=true;}).catch(e=>console.warn('VRM fallback:',e));

 return {group,runner,fluid,gun,legs,setInkling(value:boolean){inkling=value;},setIllustrated(value:boolean){illustrated=value;if(character)character.pivot.visible=!value;art.visible=value||!customRunner;},animate(input:CharacterInput,charging:boolean){
 const {time,vx,vy,grounded,shooting,facing}=input;
 const useInkling=inkling&&inklingArt.ready&&inklingSwim.ready;
 inklingArt.mesh.visible=false;inklingSwim.mesh.visible=false;
 fluidBody.visible=!useInkling;
 if(useInkling){
   runner.scale.x=facing;if(character)character.pivot.visible=false;gun.visible=false;art.visible=false;
   const frame=inklingMotion.update(input.dt,vx,vy,grounded,shooting,!input.visible);
   if(input.visible)inklingArt.show(frame);
   else inklingSwim.show(frame);
 }
 else if(illustrated){runner.scale.x=facing;if(character)character.pivot.visible=false;gun.visible=false;art.visible=true;animateIllustration(input);}
 else if(character){runner.scale.x=1;character.pivot.visible=true;art.visible=false;character.update(input);}
 else {runner.scale.x=facing;gun.visible=false;}
 fluidBody.rotation.z=Math.sin(time*9)*.045;fluidBody.scale.set(1+Math.min(.16,Math.abs(vx)*.012),charging?.78:1,1);
 tentacles.forEach((t,i)=>{t.rotation.z=Math.sin(time*13-i*.75)*.25+(charging?.16:0);t.rotation.y=Math.sin(time*8+i)*.12;});

  if(!customRunner&&!illustrated&&!useInkling){
   const moving=Math.abs(vx)>.65;
   const frame=!grounded?3:charging?4:moving?1+(Math.floor(time*(5+Math.min(Math.abs(vx),13)*.55))%2):shooting?3:0;
   const bob=grounded?(moving?Math.sin(time*24)*.025:Math.sin(time*4)*.012):0;
   sizeArt(art,frame,bob);art.rotation.z=grounded?0:Math.max(-.16,Math.min(.16,vy*.012));
  }
  if(!customFluid){sizeArt(swimArt,5,Math.sin(time*12)*.025);swimArt.rotation.z=Math.max(-.4,Math.min(.4,vy*.015));}
 },async loadForm(url:string,form:'runner'|'fluid'){
 const gltf=await new GLTFLoader().loadAsync(url);const model=gltf.scene;const bounds=new T.Box3().setFromObject(model),size=bounds.getSize(new T.Vector3());model.scale.setScalar((form==='runner'?1.25:.62)/Math.max(.001,size.y));const fitted=new T.Box3().setFromObject(model),center=fitted.getCenter(new T.Vector3());model.position.set(-center.x,-fitted.min.y,-center.z);const target=form==='runner'?runner:fluid;for(const child of [...target.children])if(child!==gun)target.remove(child);target.add(model);if(form==='runner'){customRunner=true;character=null;}else customFluid=true;return gltf.animations;
 }};
}
