import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {CUTTLE_INK,type InkPalette} from './ink-palette.ts';
import type {ModelLook} from './model-look.ts';
import {BOMB_REST_HEIGHT,bombSupport} from './bomb-shape.ts';

let template:T.Group|undefined;
export async function loadSplatBomb(bytes:ArrayBuffer){
 template=(await new GLTFLoader().parseAsync(bytes,'')).scene;
}

/** Share the supplied frame and texture. Each bomb pulses its own ink. */
export class SplatBombModel{
 readonly group:T.Group;
 private readonly ink:T.MeshStandardMaterial;
 private readonly light=new T.Color();
 private palette:InkPalette;
 constructor(palette:InkPalette=CUTTLE_INK,look?:ModelLook){
  if(!template)throw new Error('Splat bomb asset has not loaded.');
  this.group=template.clone();
  const reservoir=this.group.getObjectByName('Wsb_Bomb_Throw__M_VinylOut');
  if(!(reservoir instanceof T.Mesh))throw new Error('Missing bomb reservoir.');
  reservoir.material=reservoir.material.clone();
  look?.attach(this.group);
  this.ink=reservoir.material;
  this.palette=palette;
  this.setPalette(palette);
 }
 setPalette(palette:InkPalette){
  this.palette=palette;
  this.light.set(palette.light);
  this.ink.color.set(palette.top);
  this.ink.emissive.set(palette.body);
  this.ink.emissiveIntensity=.25;
 }
 update(x:number,y:number,roll:number,landed:boolean,fuse:number,onSurface=landed){
  this.group.rotation.set(0,0,roll);
  const height=onSurface?bombSupport(roll).height:BOMB_REST_HEIGHT;
  this.group.position.set(x,y+height,2.3);
  const pulse=landed?.5+.5*Math.sin(Math.max(0,fuse)*(fuse<.35?50:21)):0;
  this.ink.emissive.set(this.palette.body).lerp(this.light,pulse);
  this.ink.emissiveIntensity=.25+pulse*.75;
 }
 dispose(){
  this.group.removeFromParent();
  this.ink.dispose();
 }
}
