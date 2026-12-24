import * as T from 'three';
import {block,type Block} from './physics.ts';
import type {Course,CrateSpawn} from './maps.ts';

const cube=new T.BoxGeometry(1,1,1);
const paint=(color:string)=>new T.MeshBasicMaterial({color,toneMapped:false});
const wood=paint('#ac6144'),darkWood=paint('#653e39'),trim=paint('#e49a58');
const gold=paint('#ffd478'),metal=paint('#463b57'),locked=paint('#d98c45');
const ring=new T.TorusGeometry(.14,.041,8,18);
const crateSize=1.15;
type Crate={body:Block;group:T.Group;hp:number;key:boolean};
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
function createCrate({x,y,key=false}:CrateSpawn):Crate{
 const group=new T.Group();
 group.position.set(x,y,0);
 piece(group,wood,0,crateSize/2,0,crateSize,crateSize,2.7);
 for(const side of [-1,1]){
  piece(group,trim,side*.49,.57,1.38,.16,1.16,.08);
  piece(group,trim,0,.57+side*.49,1.38,1.15,.15,.08);
 }
 for(const angle of [-Math.PI/4,Math.PI/4])piece(group,darkWood,0,.57,1.385,1.19,.13,.08).rotation.z=angle;
 if(key){
  const badge=keyIcon();
  badge.position.set(0,.61,1.49);badge.scale.setScalar(.75);
  group.add(badge);
 }
 return {body:block(x-crateSize/2,y,crateSize,crateSize,false),group,hp:3,key};
}

export class CourseProps{
 private readonly crates=new Map<Block,Crate>();
 private gate?:{body:Block;group:T.Group};
 private key?:T.Group;
 private opening?:{group:T.Group;started:number;y:number;travel:number};
 private readonly root=new T.Group();
 hasKey=false;
 gateOpen=false;
 constructor(course:Course,privateBlocks:Block[],parent:T.Group){
  parent.add(this.root);
  for(const spawn of course.crates??[]){
   const crate=createCrate(spawn);
   this.crates.set(crate.body,crate);
   privateBlocks.push(crate.body);
   this.root.add(crate.group);
  }
  if(course.gate){
   const {x,y,height}=course.gate;
   const group=new T.Group();
   group.position.set(x,y,0);
   piece(group,metal,0,height/2,0,.8,height,2.8);
   for(let offset=.35;offset<height;offset+=.54)piece(group,locked,0,offset,1.43,.64,.15,.055);
   const badge=keyIcon();badge.position.set(0,1.15,1.54);
   group.add(badge);
   const body=block(x-.4,y,.8,height,false);
   privateBlocks.push(body);
   this.root.add(group);
   this.gate={body,group};
  }
 }
 isCrate(body:Block){return this.crates.has(body);}
 private removeBody(blocks:Block[],body:Block){
  const index=blocks.indexOf(body);
  if(index>=0)blocks.splice(index,1);
 }
 damage(blocks:Block[],body:Block,amount:number){
  const crate=this.crates.get(body);
  if(!crate)return false;
  crate.hp-=amount;
  if(crate.hp>0){
   crate.group.position.z=-.045*(3-crate.hp);
   return false;
  }
  crate.group.removeFromParent();
  this.crates.delete(body);
  this.removeBody(blocks,body);
  if(crate.key&&!this.hasKey){
   this.key=keyIcon();
   this.key.position.set(body.x+body.w/2,body.y+.55,1.9);
   this.root.add(this.key);
  }
  return true;
 }
 blast(blocks:Block[],x:number,y:number,radius:number,onBreak:(body:Block)=>void){
  for(const crate of this.crates.values()){
   const b=crate.body;
   const dx=Math.max(b.x-x,0,x-b.x-b.w),dy=Math.max(b.y-y,0,y-b.y-b.h);
   if(Math.hypot(dx,dy)<=radius&&this.damage(blocks,b,3))onBreak(b);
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
