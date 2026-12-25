import * as T from 'three';
import {CUTTLE_INK,type InkPalette} from './ink-palette.ts';

const {lerp,smoothstep}=T.MathUtils;

function splashSilhouette(){
 const shape=new T.Shape();
 shape.moveTo(-1.08,-.14);
 shape.bezierCurveTo(-.77,-.11,-.98,.39,-.70,.49);
 shape.bezierCurveTo(-.44,.57,-.51,.98,-.32,.93);
 shape.bezierCurveTo(-.14,.83,-.27,.69,-.01,.75);
 shape.bezierCurveTo(.37,.81,.36,.52,.65,.54);
 shape.bezierCurveTo(.82,.56,.93,.75,1.08,.64);
 shape.bezierCurveTo(1.16,.51,.79,.33,.87,.23);
 shape.bezierCurveTo(1.09,-.09,.81,-.51,.51,-.55);
 shape.bezierCurveTo(.23,-.59,.50,-.98,.27,-.94);
 shape.bezierCurveTo(.01,-.88,-.04,-.71,-.28,-.73);
 shape.bezierCurveTo(-.53,-.80,-.58,-.56,-.68,-.47);
 shape.bezierCurveTo(-.79,-.37,-1.16,-.37,-1.08,-.14);
 shape.closePath();
 return new T.ShapeGeometry(shape,12);
}


/** The ink briefly carries the silhouette between the two skeletal rigs. */
export class CuttleMorph{
 readonly group=new T.Group();
 private readonly geometry=new T.SphereGeometry(1,14,8);
 private readonly ink=new T.MeshBasicMaterial({color:CUTTLE_INK.top,transparent:true,depthWrite:false,toneMapped:false,side:T.DoubleSide});
 private readonly shine=new T.MeshBasicMaterial({color:CUTTLE_INK.light,transparent:true,depthWrite:false,toneMapped:false});
 private readonly silhouette=splashSilhouette();
 private readonly core=new T.Mesh(this.silhouette,this.ink);
 private readonly arc=new T.Mesh(this.geometry,this.shine);
 private readonly drops=Array.from({length:7},(_,i)=>new T.Mesh(this.geometry,i===6?this.shine:this.ink));
 constructor(){
  this.group.add(this.core,this.arc,...this.drops);
  this.group.visible=false;
 }
 setSplashVisible(visible:boolean){
  this.core.visible=this.arc.visible=visible;
  for(const drop of this.drops)drop.visible=visible;
 }
 setPalette(palette:InkPalette){
  this.ink.color.set(palette.top);
  this.shine.color.set(palette.light);
 }
 show(phase:number,progress:number,facing:number){
  const envelope=smoothstep(phase,.08,.37)*(1-smoothstep(phase,.58,.94));
  const spread=lerp(.64,1.12,progress);
  const height=lerp(.63,.30,phase);
  this.group.visible=envelope>.002;
  if(!this.group.visible)return;
  this.group.scale.x=facing;
  this.ink.opacity=envelope*.95;
  this.shine.opacity=envelope*.73;
  this.core.position.set(.035,height,1.93);
  this.core.scale.set((.37+.21*phase)*envelope,(.53-.23*phase)*envelope,.10);
  this.core.rotation.z=-.31;
  this.arc.position.set(.045,height+.13,2.065);
  this.arc.scale.set((.18+.17*phase)*envelope,.033*envelope,.03);
  this.arc.rotation.z=-.31;
  for(const [i,drop] of this.drops.entries()){
   const angle=(i/this.drops.length)*Math.PI*2+phase*.65;
   const horizontal=Math.cos(angle),vertical=Math.sin(angle);
   drop.position.set(horizontal*.66*spread,height+vertical*.39*spread,1.92+i*.015);
   const size=(i%3===0?.16:.105)*envelope;
   drop.scale.set(size,size*.40,size*.28);
   drop.rotation.z=Math.atan2(vertical*.62,horizontal);
  }
 }
 dispose(){
  this.geometry.dispose();
  this.silhouette.dispose();
  this.ink.dispose();
  this.shine.dispose();
  this.group.removeFromParent();
 }
}
