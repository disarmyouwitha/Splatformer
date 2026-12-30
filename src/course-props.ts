import * as T from 'three';
import {HALF,block,type Block} from './physics.ts';
import {gateWidth,type Course} from './maps.ts';
import type {ModelLook} from './model-look.ts';
import {quarterTurn} from './quarter-turn.ts';
import {roomSpot,type RoomSpot} from './room-spots.ts';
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
 // Each prop's place in the first view.
 private readonly homes=new Map<Block,RoomSpot>();
 private view=0;
 private readonly crates=new Map<Block,WoodCrate>();
 private readonly debris=new CrateBreakup();
 private gate?:{body:Block;group:T.Group};
 private key?:{icon:T.Group;home?:RoomSpot};
 private opening?:{body:Block;group:T.Group;started:number;y:number;travel:number};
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
    for(let turn=0;turn<4;turn++){
     const badge=keyIcon(),side=new T.Group();
     badge.position.set(0,.61,crate.face+.045);badge.scale.setScalar(.75);
     side.rotation.y=turn*Math.PI/2;side.add(badge);crate.group.add(side);
    }
   }
   this.crates.set(crate.body,crate);
   this.homes.set(crate.body,roomSpot(course,spawn));
   privateBlocks.push(crate.body);
   this.root.add(crate.group);
  }
  if(course.gate){
   const {x,y,height}=course.gate;
   const group=new T.Group();
   group.position.set(x,y,0);
   piece(group,metal,0,height/2,0,gateWidth,height,2.8);
   for(const front of [1,-1]){
    for(let offset=.35;offset<height;offset+=.54)piece(group,locked,0,offset,1.43*front,.64,.15,.055);
    const badge=keyIcon();badge.position.set(0,1.15,1.54*front);
    group.add(badge);
   }
   const body=block(x-gateWidth/2,y,gateWidth,height,false);
   privateBlocks.push(body);
   this.root.add(group);
   this.gate={body,group};
   this.homes.set(body,roomSpot(course,course.gate));
  }
  this.place();
  this.look?.attach(this.root);
 }
 isCrate(body:Block){return this.crates.has(body);}
 /** Puts the same crates, key and gate back after the room is redrawn. */
 reattach(parent:T.Group,view=0){
  parent.add(this.root);
  if(view!==this.view)this.debris.clear();
  this.view=view;this.place();
 }
 /** Everything still solid. Seen from the side, a prop only meets a runner at its own depth. */
 bodies(z=0):Block[]{
  return [...this.crates.keys(),...(this.gate?[this.gate.body]:[])].filter(body=>this.reaches(body,z,this.span(body)/2+HALF-.01));
 }
 /** What ink and blasts can hit from this depth: whatever shows in this view, and anything in the same lane. */
 targets(z:number,hidden:(x:number,y:number,depth:number)=>boolean){
  const near=this.bodies(z);
  return [...this.crates.keys(),...(this.gate?[this.gate.body]:[])].filter(body=>near.includes(body)||
   !hidden(body.x+body.w/2,body.y+body.h/2,this.spot(this.homes.get(body)!).z));
 }
 /** Test the depth shift beside the wall, then the step into the new lane. */
 blocksSideStep(fromX:number,toX:number,y:number,height:number,fromZ:number,toZ:number){
  const bodies=[...this.crates.keys(),...(this.gate?[this.gate.body]:[])];
  return bodies.some(body=>{
   if(body.y>=y+height-.015||body.y+body.h<=y+.015)return false;
   const z=this.spot(this.homes.get(body)!).z,reach=this.span(body)/2+HALF-.01;
   const beside=fromX+HALF>body.x+.015&&fromX-HALF<body.x+body.w-.015;
   const ahead=Math.max(fromX,toX)+HALF>body.x+.015&&Math.min(fromX,toX)-HALF<body.x+body.w-.015;
   return beside&&(this.view%2===0||z-reach<toZ&&z+reach>fromZ)||
    ahead&&this.reaches(body,toZ,reach);
  });
 }
 private spot(home:RoomSpot){return quarterTurn(home.x,home.z,this.view);}
 /** How deep a prop is in the current view. */
 private span(body:Block){return body===this.gate?.body?gateWidth:body.w;}
 private reaches(body:Block,z:number,reach:number){
  return this.view%2===0||Math.abs(this.spot(this.homes.get(body)!).z-z)<reach;
 }
 private place(){
  for(const {body,group} of this.crates.values()){
   const {x,z}=this.spot(this.homes.get(body)!);
   body.x=x-body.w/2;group.position.x=x;group.position.z=z;
  }
  const door=this.gate??this.opening;
  if(door){
   const {x,z}=this.spot(this.homes.get(door.body)!);
   door.body.w=this.view%2?2.8:gateWidth;door.body.x=x-door.body.w/2;
   door.group.position.x=x;door.group.position.z=z;door.group.rotation.y=-this.view*Math.PI/2;
  }
  if(this.key?.home){
   const {x,z}=this.spot(this.key.home);
   this.key.icon.position.x=x;this.key.icon.position.z=z;
  }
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
   const icon=keyIcon();
   this.look?.attach(icon);
   icon.position.set(body.x+body.w/2,body.y+.55,1.9);
   this.root.add(icon);
   this.key={icon,home:this.homes.get(body)};
   this.place();
  }
  return true;
 }
 blast(blocks:Block[],x:number,y:number,radius:number,targets:readonly Block[]=[...this.crates.keys()]){
  for(const crate of this.crates.values()){
   const b=crate.body;
   if(!targets.includes(b))continue;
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
 update(blocks:Block[],x:number,y:number,elapsed:number,z=0){
  if(this.opening){
   const t=Math.min(1,(elapsed-this.opening.started)/.42);
   this.opening.group.position.y=this.opening.y+this.opening.travel*(1-(1-t)**2);
   if(t>=1){this.opening.group.removeFromParent();this.opening=undefined;}
  }
  if(this.key){
   const {icon,home}=this.key;
   icon.rotation.y=elapsed*3.1;
   if(Math.abs(x-icon.position.x)<.78&&Math.abs(y+.45-icon.position.y)<.65&&
    (!home||this.view%2===0||Math.abs(this.spot(home).z-z)<.78)){
    icon.removeFromParent();this.key=undefined;this.hasKey=true;
    return 'key';
   }
  }
  if(this.gate&&this.hasKey){
   const {body,group}=this.gate;
   if(Math.abs(x-(body.x+body.w/2))<body.w/2+.98&&this.reaches(body,z,gateWidth/2+.98)&&y<body.y+body.h&&y+1>body.y){
    this.removeBody(blocks,body);
    this.opening={body,group,started:elapsed,y:body.y,travel:body.h+.2};
    this.gate=undefined;this.gateOpen=true;
    return 'gate';
   }
  }
 }
}
