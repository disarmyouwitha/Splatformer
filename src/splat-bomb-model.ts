import * as T from 'three';
import {CUTTLE_INK,type InkPalette} from './ink-palette.ts';

import {BOMB_REST_HEIGHT,bombSupport,bombCorners as corners,bombRings as rings} from './bomb-shape.ts';
const sides=corners.length;
const footCenters=corners.map(angle=>new T.Vector3(Math.sin(angle)*.245,-.223,Math.cos(angle)*.245));
const rim=new T.MeshBasicMaterial({color:'#503144',toneMapped:false});
const inkShell=(color:string)=>new T.MeshBasicMaterial({color,toneMapped:false});
function pyramidShell(){
 const geometry=new T.BufferGeometry();
 const vertices=rings.flatMap(({radius,y})=>corners.map(angle=>[Math.sin(angle)*radius,y,Math.cos(angle)*radius]).flat());
 const indices:number[]=[];
 for(let ring=0;ring<rings.length-1;ring++){
  for(let face=0;face<sides;face++){
   const a=ring*sides+face,b=ring*sides+(face+1)%sides;
   const material=ring<=1?0:ring===2?face+1:4;
   geometry.addGroup(indices.length,6,material);
   indices.push(a,b,b+sides,a,b+sides,a+sides);
  }
 }
 const last=(rings.length-1)*sides;
 geometry.addGroup(indices.length,6,4);
 indices.push(2,1,0,last,last+1,last+2);
 geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 geometry.setIndex(indices);
 geometry.computeVertexNormals();
 return geometry;
}
function shellStripes(){
 const stripe=new T.BufferGeometry();
 const vertices:number[]=[];
 for(let face=0;face<sides;face++){
  const first=corners[face],second=corners[(face+1)%sides];
  // A narrow angled highlight sits flush on each sloping face.
  for(const [along,up] of [[.20,.32],[.31,.34],[.60,.77],[.47,.72]]){
   const radius=T.MathUtils.lerp(rings[2].radius,rings[3].radius,up)+.002;
   const x=T.MathUtils.lerp(Math.sin(first),Math.sin(second),along)*radius;
   const z=T.MathUtils.lerp(Math.cos(first),Math.cos(second),along)*radius;
   const y=T.MathUtils.lerp(rings[2].y,rings[3].y,up);
   vertices.push(x,y,z);
  }
 }
 stripe.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 stripe.setIndex([0,1,2,0,2,3,4,5,6,4,6,7,8,9,10,8,10,11]);
 return stripe;
}
const stripes=shellStripes();

const shell=pyramidShell();
const foot=new T.CylinderGeometry(.049,.057,.048,6);
const bulb=new T.SphereGeometry(.040,10,6);
const chassis=new T.MeshBasicMaterial({color:'#35243b',toneMapped:false});

/** A three-sided ink canister with rubber feet and a visible fuse lamp. */
export class SplatBombModel{
 readonly group=new T.Group();
 private readonly lamp=inkShell(CUTTLE_INK.light);
 private readonly panels=[inkShell(CUTTLE_INK.dark),inkShell(CUTTLE_INK.top),inkShell(CUTTLE_INK.body),inkShell(CUTTLE_INK.light)];
 private readonly stripe=inkShell(CUTTLE_INK.light);
 constructor(palette:InkPalette=CUTTLE_INK){
  this.setPalette(palette);
  const casing=new T.Mesh(shell,[...this.panels,rim]);
  casing.name='Triangular pyramid shell';
  const indicator=new T.Mesh(bulb,this.lamp);
  indicator.name='Fuse lamp';
  indicator.position.y=.232;
  this.group.add(casing,new T.Mesh(stripes,this.stripe),indicator);
  for(const center of footCenters){
   const pad=new T.Mesh(foot,chassis);
   pad.position.copy(center);
   this.group.add(pad);
  }
 }
 setPalette(palette:InkPalette){
  this.group.name=palette===CUTTLE_INK?'Pink splat bomb':'Orange splat bomb';
  const [edge,top,body,glint]=this.panels;
  edge.color.set(palette.dark);
  top.color.set(palette.top);
  body.color.set(palette.body);
  this.stripe.color.set(palette.light);
  glint.color.copy(top.color).lerp(this.stripe.color,.42);
  this.lamp.color.copy(this.stripe.color);
 }
 update(x:number,y:number,roll:number,landed:boolean,fuse:number,onSurface=landed){
  this.group.rotation.set(0,0,roll);
  const height=onSurface?bombSupport(roll).height:BOMB_REST_HEIGHT;
  this.group.position.set(x,y+height,2.3);
  const pulse=landed?.5+.5*Math.sin(Math.max(0,fuse)*(fuse<.35?50:21)):1;
  this.lamp.color.copy(this.panels[2].color).lerp(this.stripe.color,pulse);
 }
 dispose(){
  this.group.removeFromParent();
  this.lamp.dispose();
  this.stripe.dispose();
  for(const material of this.panels)material.dispose();
 }
}
