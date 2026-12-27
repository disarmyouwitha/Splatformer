import * as T from 'three';
import {block,type Block} from './physics.ts';
import {gateWidth,type Course} from './maps.ts';
import type {ModelLook} from './model-look.ts';
import {woodenCrate,CrateBreakup,type WoodCrate} from './wooden-crate.ts';

const cube=new T.BoxGeometry(1,1,1);
const paint=(color:string)=>new T.MeshBasicMaterial({color,toneMapped:false});
const gold=paint('#ffd478'),metal=paint('#463b57'),locked=paint('#d98c45');
const ring=new T.TorusGeometry(.14,.041,8,18);
function piece(parent:T.Group,material:T.Material,x:number,y:number,z:number,w:number,h:number,d:number){
 const part=new T.Mesh(cube,material);
 part.position.set(x,y,z);part.scale.set(w,h,d);
 parent.add(part);
 return part;
}
function keyIcon(){
 const icon=new T.Group();
 const loop=new T.Mesh(ring,gold);
 loop.position.y=.16;
 icon.add(loop);
 piece(icon,gold,0,-.075,0,.078,.27,.071);
 piece(icon,gold,.07,-.19,0,.20,.066,.07);
 piece(icon,gold,.08,-.10,0,.17,.052,.07);
 return icon;
}
export class CourseProps{
 private readonly crates=new Map<Block,WoodCrate>();
 private readonly debris=new CrateBreakup();
 private gate?:{body:Block;group:T.Group};
 private key?:T.Group;
 private opening?:{group:T.Group;started:number;y:number;travel:number};
 private readonly root=new T.Group();
 private readonly look?:ModelLook;
 hasKey=false;
 gateOpen=false;
 constructor(course:Course,privateBlocks:Block[],parent:T.Group,look?:ModelLook){
  this.look=look;
  parent.add(this.root);
  for(const spawn of course.crates??[]){
   const crate=woodenCrate(spawn);
   if(crate.key){
    const badge=keyIcon();
    badge.position.set(0,.61,1.57);badge.scale.setScalar(.75);
    crate.group.add(badge);
   }
   this.crates.set(crate.body,crate);
   privateBlocks.push(crate.body);
   this.root.add(crate.group);
  }
  if(course.gate){
   const {x,y,height}=course.gate;
   const group=new T.Group();
   group.position.set(x,y,0);
   piece(group,metal,0,height/2,0,gateWidth,height,2.8);
   for(let offset=.35;offset<height;offset+=.54)piece(group,locked,0,offset,1.43,.64,.15,.055);
   const badge=keyIcon();badge.position.set(0,1.15,1.54);
   group.add(badge);
   const body=block(x-gateWidth/2,y,gateWidth,height,false);
   privateBlocks.push(body);
   this.root.add(group);
   this.gate={body,group};
  }
  this.look?.attach(this.root);
 }
 isCrate(body:Block){return this.crates.has(body);}
 /** Puts the same crates, key and gate back after the room is redrawn. */
 reattach(blocks:Block[],parent:T.Group){
  parent.add(this.root);
  for(const body of this.crates.keys())blocks.push(body);
  if(this.gate&&!this.gateOpen)blocks.push(this.gate.body);
 }
 private removeBody(blocks:Block[],body:Block){
  const index=blocks.indexOf(body);
  if(index>=0)blocks.splice(index,1);
 }
 damage(blocks:Block[],body:Block,amount:number,impact={x:body.x,y:body.y+body.h/2},explosive=false){
  const crate=this.crates.get(body);
  if(!crate)return false;
  crate.hp-=amount;
  this.debris.impact(this.root,crate,impact,explosive,this.look);
  if(crate.hp>0)return false;
  crate.group.removeFromParent();
  this.crates.delete(body);
  this.removeBody(blocks,body);
  if(crate.key&&!this.hasKey){
   this.key=keyIcon();
   this.look?.attach(this.key);
   this.key.position.set(body.x+body.w/2,body.y+.55,1.9);
   this.root.add(this.key);
  }
  return true;
 }
 blast(blocks:Block[],x:number,y:number,radius:number){
  for(const crate of this.crates.values()){
   const b=crate.body;
   const dx=Math.max(b.x-x,0,x-b.x-b.w),dy=Math.max(b.y-y,0,y-b.y-b.h);
   if(Math.hypot(dx,dy)<=radius)this.damage(blocks,b,3,{x,y},true);
  }
 }
 stepDebris(blocks:Block[],dt:number){
  this.debris.step(blocks,dt);
  for(const crate of this.crates.values()){
   const {body,group,shake}=crate;
   if(shake<=0)continue;
   const remaining=Math.max(0,shake-dt);
   group.position.x=body.x+body.w/2+.042*Math.sin(remaining*85)*remaining/.13;
   group.rotation.z=.036*Math.sin(remaining*60)*remaining/.13;
   crate.shake=remaining;
  }
 }
 update(blocks:Block[],x:number,y:number,elapsed:number){
  if(this.opening){
   const t=Math.min(1,(elapsed-this.opening.started)/.42);
   this.opening.group.position.y=this.opening.y+this.opening.travel*(1-(1-t)**2);
   if(t>=1){this.opening.group.removeFromParent();this.opening=undefined;}
  }
  if(this.key){
   this.key.rotation.y=elapsed*3.1;
   if(Math.abs(x-this.key.position.x)<.78&&Math.abs(y+.45-this.key.position.y)<.65){
    this.key.removeFromParent();this.key=undefined;this.hasKey=true;
    return 'key';
   }
  }
  if(this.gate&&this.hasKey){
   const {body,group}=this.gate;
   if(Math.abs(x-(body.x+body.w/2))<1.38&&y<body.y+body.h&&y+1>body.y){
    this.removeBody(blocks,body);
    this.opening={group,started:elapsed,y:body.y,travel:body.h+.2};
    this.gate=undefined;this.gateOpen=true;
    return 'gate';
   }
  }
 }
}
