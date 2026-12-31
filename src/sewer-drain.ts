/** How a sewer drain looks: it drips, rattles, and swings open. `Drain` in the simulation says when. */
import * as T from 'three';
import type {ModelLook} from './model-look.ts';
import {SALMON_INK} from './ink-palette.ts';
import {drainWarning,type Drain} from './sim/drain.ts';

export class DrainView{
 readonly group=new T.Group();
 private readonly drain:Drain;
 private readonly hinge=new T.Group();
 private readonly drips:T.Mesh[]=[];
 private readonly own:T.Material[];
 /** `small` fits a level built on the one metre grid. */
 constructor(drain:Drain,small:boolean,look?:ModelLook){
  this.drain=drain;
  if(small)this.group.scale.set(.56,1,.56);
  const flat=(color:string)=>new T.MeshBasicMaterial({color,toneMapped:false});
  const pipe=flat('#4b5a68'),rim=flat('#77899a'),hole=flat('#10161c'),slime=flat(SALMON_INK.top);
  this.own=[pipe,rim,hole,slime];
  const add=(geometry:T.BufferGeometry,material:T.Material,y:number,parent:T.Object3D=this.group)=>{
   const m=new T.Mesh(geometry,material);m.position.y=y;parent.add(m);return m;
  };
  const body=new T.Group();this.group.add(body);
  add(new T.CylinderGeometry(.72,.72,1.05,20),pipe,.62,body);
  add(new T.CylinderGeometry(.88,.88,.2,20),rim,.08,body);
  add(new T.CylinderGeometry(.82,.82,.13,20),rim,1.08,body);
  look?.attach(body);
  add(new T.CylinderGeometry(.68,.68,.02,20),hole,-.03);
  // The slime ring shows which drains can still open.
  add(new T.TorusGeometry(.74,.05,8,28),slime,.32).rotation.x=Math.PI/2;
  this.hinge.position.set(-.72,-.05,0);this.group.add(this.hinge);
  for(let i=0;i<5;i++){
   const x=(i-2)*.28,bar=add(new T.BoxGeometry(.09,.07,2*Math.sqrt(.7**2-x**2)),rim,0,this.hinge);
   bar.position.x=.72+x;
  }
  add(new T.BoxGeometry(1.4,.07,.1),rim,0,this.hinge).position.x=.72;
  for(const side of [-.3,.28]){const drip=add(new T.SphereGeometry(.09,10,8),slime,-.15);drip.position.x=side;this.drips.push(drip);}
 }
 draw(time:number,z:number){
  const {open}=this.drain,shake=open!==undefined&&open<drainWarning?Math.sin(open*70)*.06*(open/drainWarning):0;
  this.group.position.set(this.drain.x+shake,this.drain.mouth,z);
  const swing=open===undefined?0:T.MathUtils.smoothstep(open,drainWarning-.16,drainWarning+.06);
  this.hinge.rotation.z=-swing*1.75-(shake?Math.abs(shake)*2:0);
  const spent=!this.drain.waiting&&!this.drain.opening;
  this.own[3].visible=!spent;
  for(const [i,drip] of this.drips.entries()){
   const speed=open===undefined?.45:1.7,t=(time*speed+i*.47)%1;
   drip.position.y=-.1-t*t*1.5;drip.scale.setScalar(1-t*.7);
  }
 }
 dispose(){
  this.group.removeFromParent();
  this.group.traverse(node=>{if(node instanceof T.Mesh&&node.name!=='Model look outline')node.geometry.dispose();});
  for(const material of this.own)material.dispose();
 }
}
