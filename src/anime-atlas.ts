import * as T from 'three';
import type {MuzzleOffset} from './muzzle';

const SOURCE='/characters/aimable/anime-body.png';
const WIDTH=1262,HEIGHT=1246,UNIT=1.48/260;
// Each pose has a body-centered pivot and a measured forearm attachment.
const frames=[
 {box:[85,58,247,327],pivot:172,hand:[184,202]},
 {box:[369,59,540,328],pivot:463,hand:[481,201]},
 {box:[638,59,874,326],pivot:766,hand:[790,196]},
 {box:[971,58,1184,327],pivot:1079,hand:[1111,195]},
 {box:[38,357,285,617],pivot:170,hand:[191,490]},
 {box:[341,359,555,616],pivot:456,hand:[477,493]},
 {box:[641,357,899,594],pivot:773,hand:[800,480]},
 {box:[957,360,1184,619],pivot:1080,hand:[1105,494]},
 {box:[41,670,259,924],pivot:167,hand:[190,803]},
 {box:[350,648,554,904],pivot:466,hand:[484,777]},
 {box:[644,659,858,899],pivot:765,hand:[786,791]},
 {box:[977,628,1188,861],pivot:1095,hand:[1121,756]},
 {box:[54,962,257,1198],pivot:162,hand:[186,1092]},
 {box:[339,949,559,1216],pivot:457,hand:[483,1083]},
 {box:[635,999,847,1217],pivot:750,hand:[779,1133]},
 {box:[930,1040,1219,1149],pivot:1075,hand:[1075,1090]},
] as const;

export function animeWeaponAnchor(index:number,facing:number):MuzzleOffset{
 const frame=frames[index];
 return {x:(frame.hand[0]-frame.pivot)*UNIT*facing,y:(frame.box[3]-frame.hand[1])*UNIT};
}

const motionFrames=[2,3,4,5,6,7,4,3,14,10,11,12,12,13,14,0] as const;
export const ANIME_FLUID_FRAME=15;
export function animeFrame(motionIndex:number,shooting:boolean,moving:boolean,grounded:boolean){
 if(grounded&&shooting&&motionIndex===15)return 1;
 if(grounded&&shooting&&moving&&motionIndex<8)return 8+(motionIndex%2);
 return motionFrames[motionIndex];
}
export function animeMuzzle(index:number,facing:number):MuzzleOffset{
 const anchor=animeWeaponAnchor(index,facing);
 return {x:anchor.x+.88*facing,y:anchor.y+.17};
}

let texture:T.Texture|undefined;
export class AnimeAtlas{
 readonly mesh:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
 private index=-1;
 get ready(){return !!this.mesh.material.map?.image;}
 constructor(){
  if(!texture){
   texture=new T.TextureLoader().load(SOURCE);
   texture.colorSpace=T.SRGBColorSpace;
   texture.magFilter=T.LinearFilter;
   texture.minFilter=T.LinearMipmapLinearFilter;
  }
  this.mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
   map:texture,transparent:true,alphaTest:.53,depthWrite:false,side:T.DoubleSide,toneMapped:false
  }));
  this.mesh.visible=false;
 }
 show(index:number,z=1.27){
  const frame=frames[index],[x,y,x2,y2]=frame.box;
  if(!this.ready){this.mesh.visible=false;return;}
  if(this.index!==index){
   const uv=this.mesh.geometry.attributes.uv as T.BufferAttribute;
   uv.setXY(0,x/WIDTH,1-y/HEIGHT);uv.setXY(1,x2/WIDTH,1-y/HEIGHT);
   uv.setXY(2,x/WIDTH,1-y2/HEIGHT);uv.setXY(3,x2/WIDTH,1-y2/HEIGHT);
   uv.needsUpdate=true;
   this.index=index;
  }
  this.mesh.scale.set((x2-x)*UNIT,(y2-y)*UNIT,1);
  this.mesh.position.set(((x+x2)/2-frame.pivot)*UNIT,(y2-y)*UNIT/2,z);
  this.mesh.visible=true;
 }
}
