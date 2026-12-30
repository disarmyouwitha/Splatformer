// A sewer drain over a platform. After a quarter turn it rattles, swings open and drops its monsters, once.
import * as T from 'three';
import type {ModelLook} from './model-look.ts';
import {SALMON_INK} from './ink-palette.ts';
import {drainSpot,type RoomSpot} from './room-spots.ts';
import {quarterTurn} from './quarter-turn.ts';
import type {Course,DrainSpawn} from './maps.ts';

/** Seconds of warning before the first monster, and between monsters. */
export const drainWarning=.9,drainGap=.55;

export class SewerDrain{
 readonly group=new T.Group();
 readonly spawn:DrainSpawn;
 readonly deck:number;
 readonly mouth:number;
 /** Its place in the first view; the room's turns are applied on top. */
 private readonly home:RoomSpot;
 private readonly hinge=new T.Group();
 private readonly drips:T.Mesh[]=[];
 private readonly own:T.Material[];
 /** Seconds since it started to open, or nothing while it waits. */
 private open:number|undefined;
 private dropped=0;
 x=0;z=0;

 constructor(course:Course,spawn:DrainSpawn,look?:ModelLook){
  const {deck,mouth,x,z}=drainSpot(course,spawn);
  if(course.blockSize===1)this.group.scale.set(.56,1,.56);
  this.spawn=spawn;this.deck=deck;this.mouth=mouth;this.home={x,z};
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
 get waiting(){return this.open===undefined&&!this.dropped;}
 /** Open, with monsters still to come. */
 get opening(){return this.open!==undefined&&this.dropped<this.spawn.count;}
 start(){if(this.waiting)this.open=0;}
 /** A respawn calls off a drain that has not dropped anything yet. */
 calm(){if(!this.dropped)this.open=undefined;}
 turnTo(view:number){({x:this.x,z:this.z}=quarterTurn(this.home.x,this.home.z,view));}
 /** The number of the next monster if it is due, or nothing. */
 advance(dt:number):number|undefined{
  if(this.open===undefined)return undefined;
  this.open+=dt;
  return this.opening&&this.open>=drainWarning+this.dropped*drainGap?this.dropped++:undefined;
 }
 draw(time:number,z:number){
  const open=this.open,shake=open!==undefined&&open<drainWarning?Math.sin(open*70)*.06*(open/drainWarning):0;
  this.group.position.set(this.x+shake,this.mouth,z);
  const swing=open===undefined?0:T.MathUtils.smoothstep(open,drainWarning-.16,drainWarning+.06);
  this.hinge.rotation.z=-swing*1.75-(shake?Math.abs(shake)*2:0);
  const spent=!this.waiting&&!this.opening;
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
