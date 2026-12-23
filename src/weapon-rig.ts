import * as T from 'three';
import {INKLING_SOURCE} from './inkling-atlas.ts';
import type {MuzzleOffset} from './muzzle.ts';

const dimensions={
 pixel:{width:.78,height:.48,pivotX:.13,pivotY:.63,muzzleX:.97,muzzleY:.52},
 anime:{width:.92,height:.574,pivotX:.025,pivotY:.77,muzzleX:.985,muzzleY:.46}
};
export function weaponPose(anchor:MuzzleOffset,aimX:number,aimY:number,pixel:boolean){
 const d=dimensions[pixel?'pixel':'anime'];
 const angle=Math.atan2(aimY,aimX||(!aimY?1:0)),mirror=aimX<0?-1:1;
 const x=(d.muzzleX-d.pivotX)*d.width,y=(d.pivotY-d.muzzleY)*d.height*mirror;
 return {angle,mirror,muzzle:{x:anchor.x+x*Math.cos(angle)-y*Math.sin(angle),y:anchor.y+x*Math.sin(angle)+y*Math.cos(angle)}};
}
let pixelTexture:T.CanvasTexture|undefined,animeTexture:T.Texture|undefined;
function pixelGun(){
 if(pixelTexture)return pixelTexture;
 const canvas=document.createElement('canvas');canvas.width=35;canvas.height=23;
 const ctx=canvas.getContext('2d')!;
 const tex=new T.CanvasTexture(canvas);tex.magFilter=T.NearestFilter;tex.minFilter=T.NearestFilter;tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=false;
 const image=new Image();image.onload=()=>{
  ctx.drawImage(image,666,57,29,21,6,0,29,21);
  const data=ctx.getImageData(0,0,35,23);
  for(let i=0;i<data.data.length;i+=4)if(data.data[i]===0&&data.data[i+1]===174&&data.data[i+2]===240)data.data[i+3]=0;
  ctx.putImageData(data,0,0);
  ctx.fillStyle='#21171c';ctx.fillRect(1,14,5,4);ctx.fillRect(4,13,9,6);ctx.fillRect(11,12,3,6);
  ctx.fillStyle='#d58c65';ctx.fillRect(2,15,9,2);ctx.fillRect(5,14,8,4);
  ctx.fillStyle='#ffcf9f';ctx.fillRect(3,14,8,2);ctx.fillRect(11,13,2,3);
  tex.needsUpdate=true;
 };image.src=INKLING_SOURCE;
 return pixelTexture=tex;
}
export class WeaponRig{
 readonly group=new T.Group();
 private plane=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({transparent:true,alphaTest:.45,depthWrite:false,side:T.DoubleSide,toneMapped:false}));
 constructor(){this.group.add(this.plane);this.group.visible=false;}
 show(anchor:MuzzleOffset,aimX:number,aimY:number,pixel:boolean,z=1.55){
  const d=dimensions[pixel?'pixel':'anime'],pose=weaponPose(anchor,aimX,aimY,pixel);
  if(!animeTexture){animeTexture=new T.TextureLoader().load('/characters/aimable/anime-weapon.png');animeTexture.colorSpace=T.SRGBColorSpace;}
  const texture=pixel?pixelGun():animeTexture;
  if(this.plane.material.map!==texture){this.plane.material.map=texture;this.plane.material.needsUpdate=true;}
  this.group.position.set(anchor.x,anchor.y,z);
  this.group.rotation.z=pose.angle;this.group.scale.y=pose.mirror;
  this.plane.scale.set(d.width,d.height,1);
  this.plane.position.set((.5-d.pivotX)*d.width,(d.pivotY-.5)*d.height,0);
  this.group.visible=true;
 }
}
