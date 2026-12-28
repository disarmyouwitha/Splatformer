import * as T from 'three';
import type {ModelLook} from './model-look.ts';
import {CUTTLE_INK,type InkPalette} from './ink-palette.ts';

export const launchChargeTime=1.5;
export const launchLegTime=.68;
export const landingSettleTime=.26;
export function launchOffset(time:number,arriving:boolean){
 const t=T.MathUtils.clamp(time/launchLegTime,0,1);
 return {
  x:3.4*(arriving?t-1:t),
  y:7.6*(arriving?1-t*t:2*t-t*t),
  vx:3.4/launchLegTime,
  vy:(arriving?-t:1-t)*15.2/launchLegTime
 };
}

export class CourseLaunchPad{
 readonly group=new T.Group();
 private readonly light=new T.MeshBasicMaterial({color:0x697389,toneMapped:false});
 private readonly trailMaterial=new T.MeshBasicMaterial({color:CUTTLE_INK.top,transparent:true,opacity:0,depthWrite:false,
  toneMapped:false});
 readonly trail=new T.Mesh(new T.ShapeGeometry(
  new T.Shape().moveTo(0,-.11).quadraticCurveTo(-.6,-.22,-2.7,0)
   .quadraticCurveTo(-.55,.21,0,.11).lineTo(0,-.11),8
 ),this.trailMaterial);
 private readonly ring:T.Mesh;
 constructor(x:number,y:number,private readonly exit=false,look?:ModelLook){
  this.group.position.set(x,y,1.76);
  const base=new T.Mesh(new T.CylinderGeometry(.65,.72,.16,8),new T.MeshBasicMaterial({color:'#332a47',toneMapped:false}));
  base.position.y=.09;
  this.group.add(base);
  look?.attach(base);
  for(const radius of [.57,.38]){
   const trim=new T.Mesh(new T.TorusGeometry(radius,.025,6,32),this.light);
   trim.rotation.x=-Math.PI/2;
   trim.position.y=.18;
   this.group.add(trim);
  }
  for(const side of [-1,1]){
   const fin=new T.Mesh(new T.BoxGeometry(.16,.22,.24),this.light);
   fin.position.set(side*.55,.17,0);
   fin.rotation.z=-side*.27;
   this.group.add(fin);
  }
  this.ring=new T.Mesh(new T.RingGeometry(.22,.265,20),this.light);
  this.ring.position.y=.62;
  this.group.add(this.ring);
  this.trail.visible=false;
 }
 update(ready:boolean,now:number,palette:InkPalette,charge=0){
  this.light.color.set(ready?(this.exit?'#d6fa57':palette.top):'#697389');
  this.trailMaterial.color.set(palette.top);
  this.ring.visible=this.exit&&ready;
  this.ring.position.y=.51+Math.sin(now*.006)*.095;
  this.ring.scale.setScalar(this.exit?1.55+.24*Math.sin(now*.008)+charge: .9+.13*Math.sin(now*.008)+charge*.9);
 }
 showTrail(x:number,y:number,heading:number,strength:number){
  this.trail.visible=strength>0;
  this.trailMaterial.opacity=.82*strength;
  this.trail.position.set(x,y+.48,1.84);
  this.trail.rotation.z=heading;
  this.trail.scale.set(strength,1,1);
 }
 dispose(){
  this.group.traverse(node=>{
   if(node instanceof T.Mesh&&node.name!=='Model look outline'){
    node.geometry.dispose();
    if(node.material!==this.light)node.material.dispose();
   }
  });
  this.trail.geometry.dispose();
  this.light.dispose();
  this.trailMaterial.dispose();
  this.trail.removeFromParent();
  this.group.removeFromParent();
 }
}
