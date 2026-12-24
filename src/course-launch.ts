import * as T from 'three';
import {CUTTLE_INK,type InkPalette} from './ink-palette.ts';

export const launchWindup=.24;
export const launchDuration=1.04;

export function launchOffset(time:number){
 const t=T.MathUtils.clamp((time-launchWindup)/(launchDuration-launchWindup),0,1);
 return {x:3.9*t*t,y:1.6*t+8.4*t*t,vx:9.75*t,vy:2+21*t};
}

export class CourseLaunchPad{
 readonly group=new T.Group();
 private readonly light=new T.MeshBasicMaterial({color:0x697389,toneMapped:false});
 private readonly trailMaterial=new T.MeshBasicMaterial({color:CUTTLE_INK.top,transparent:true,opacity:0,depthWrite:false,toneMapped:false});
 readonly trail=new T.Mesh(new T.PlaneGeometry(1,1),this.trailMaterial);
 private readonly ring:T.Mesh;
 constructor(x:number,y:number){
  this.group.position.set(x,y,1.76);
  const base=new T.Mesh(new T.CylinderGeometry(.65,.72,.16,8),new T.MeshBasicMaterial({color:'#332a47',toneMapped:false}));
  base.position.y=.09;
  this.group.add(base);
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
  this.trail.geometry.translate(-.5,0,0);
  this.trail.visible=false;
 }
 update(ready:boolean,now:number,palette:InkPalette){
  this.light.color.set(ready?palette.top:'#697389');
  this.ring.visible=ready;
  this.ring.position.y=.51+Math.sin(now*.006)*.095;
  this.ring.scale.setScalar(.9+.13*Math.sin(now*.008));
 }
 showTrail(x:number,y:number,heading:number,time:number,palette:InkPalette){
  this.trail.visible=time>launchWindup;
  this.trailMaterial.color.set(palette.light);
  this.trailMaterial.opacity=.48;
  this.trail.position.set(x,y+.48,1.84);
  this.trail.rotation.z=heading;
  this.trail.scale.set(Math.min(2.8,(time-launchWindup)*5),.092,1);
 }
 dispose(){
  this.group.traverse(node=>{
   if(node instanceof T.Mesh){node.geometry.dispose();if(node.material!==this.light)node.material.dispose();}
  });
  this.trail.geometry.dispose();
  this.light.dispose();
  this.trailMaterial.dispose();
  this.trail.removeFromParent();
  this.group.removeFromParent();
 }
}
