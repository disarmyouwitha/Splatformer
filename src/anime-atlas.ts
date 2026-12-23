import * as T from 'three';
import type {MuzzleOffset} from './muzzle';

const SOURCE='/characters/anime-atlas.png';
const WIDTH=1261,HEIGHT=1247,UNIT=1.48/275;
// Cropped UV frames, body-centered horizontal pivots and measured gun barrels.
// Coordinates refer to the generated source atlas, which is preserved intact.
const frames=[
 {box:[62,30,259,305],pivot:152,barrel:[255,166]},
 {box:[353,33,607,304],pivot:459,barrel:[603,137]},
 {box:[663,37,917,301],pivot:799,barrel:[914,155]},
 {box:[988,34,1222,299],pivot:1103,barrel:[1219,151]},
 {box:[39,352,282,619],pivot:167,barrel:[279,470]},
 {box:[356,349,598,615],pivot:475,barrel:[595,467]},
 {box:[643,350,928,594],pivot:786,barrel:[915,466]},
 {box:[987,341,1232,617],pivot:1111,barrel:[1229,465]},
 {box:[37,654,288,914],pivot:163,barrel:[286,757]},
 {box:[353,657,600,914],pivot:477,barrel:[597,762]},
 {box:[658,681,921,917],pivot:789,barrel:[918,786]},
 {box:[979,632,1230,875],pivot:1110,barrel:[1227,733]},
 {box:[36,944,278,1171],pivot:157,barrel:[275,1047]},
 {box:[349,948,586,1222],pivot:468,barrel:[583,1063]},
 {box:[645,1006,909,1224],pivot:782,barrel:[906,1122]},
 {box:[988,1040,1223,1143],pivot:1105,barrel:[1220,1095]},
] as const;

const motionFrames=[2,3,4,5,6,7,4,3,14,10,11,12,12,13,14,0] as const;
export const ANIME_FLUID_FRAME=15;
export function animeFrame(motionIndex:number,shooting:boolean,moving:boolean,grounded:boolean){
 if(grounded&&shooting&&motionIndex===15)return 1;
 if(grounded&&shooting&&moving&&motionIndex<8)return 8+(motionIndex%2);
 return motionFrames[motionIndex];
}
export function animeMuzzle(index:number,facing:number):MuzzleOffset{
 const frame=frames[index];
 return {x:(frame.barrel[0]-frame.pivot)*UNIT*facing,y:(frame.box[3]-frame.barrel[1])*UNIT};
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
   map:texture,transparent:true,alphaTest:.60,depthWrite:false,side:T.DoubleSide,toneMapped:false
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
