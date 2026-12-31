/** Crates, the key inside one of them, and the locked door. */
import {crateSize,gateWidth,type Course} from '../maps.ts';
import {HALF,block,type Block} from '../physics.ts';
import {placed,type Placed} from '../placed.ts';
import {roomSpot,type RoomSpot} from '../room-spots.ts';
import {announce,tuning} from './state.ts';

/** How wide the door is seen from its side. */
const gateDepth=2.8;
export type Crate={body:Block;hp:number;key:boolean};
type PropsRoom={readonly view:number;hiddenAt?(x:number,y:number,depth:number):boolean};
export class Props{
 private readonly room:PropsRoom;
 /** Where the middle of each prop is. */
 private readonly homes=new Map<Block,Placed<RoomSpot>>();
 readonly crates=new Map<Block,Crate>();
 gate?:Block;
 key?:{home:Placed<RoomSpot>;y:number};
 /** The door on its way up, and when it started. */
 opening?:{body:Block;started:number};
 hasKey=false;
 gateOpen=false;
 constructor(course:Course,room:PropsRoom){
  this.room=room;
  for(const spawn of course.crates??[]){
   const body=this.stand(roomSpot(course,spawn),spawn.y,()=>crateSize,crateSize);
   this.crates.set(body,{body,hp:3,key:!!spawn.key});
  }
  if(course.gate)this.gate=this.stand(roomSpot(course,course.gate),course.gate.y,()=>room.view%2?gateDepth:gateWidth,course.gate.height);
 }
 /** A solid that keeps its place in the world. Its left edge and width follow the view. */
 private stand({x,z}:RoomSpot,y:number,width:()=>number,height:number){
  const spot=placed(this.room,{x:0,z:0},{x,z}),body=block(x-width()/2,y,width(),height,false);
  Object.defineProperties(body,{w:{enumerable:true,get:width},x:{enumerable:true,get:()=>spot.x-width()/2}});
  this.homes.set(body,spot);
  return body;
 }
 isCrate(body:Block){return this.crates.has(body);}
 /** The middle of a prop, as this view sees it. */
 at(body:Block){return this.homes.get(body)!;}
 get all():Block[]{return [...this.crates.keys(),...(this.gate?[this.gate]:[])];}
 /** With FEZ depth on, a prop that shows counts at any depth. Otherwise it only counts in its own lane. */
 private flat(x:number,y:number,z:number){return !!tuning.fezDepth&&!this.room.hiddenAt?.(x,y,z);}
 private flatBody(body:Block){return this.flat(body.x+body.w/2,body.y+body.h/2,this.at(body).z);}
 /** What is solid for a runner or a bomb at this depth. */
 bodies(z=0):Block[]{
  return this.all.filter(body=>this.reaches(body,z,this.span(body)/2+HALF-.01));
 }
 /** What really stands in this lane, whatever shows. Monsters go by this. */
 inLane(z:number):Block[]{return this.all.filter(body=>Math.abs(this.at(body).z-z)<this.span(body)/2+HALF-.01);}
 /** What ink and blasts can hit from this depth: whatever shows in this view, and anything in the same lane. */
 targets(z:number,hidden:(x:number,y:number,depth:number)=>boolean){
  const near=this.bodies(z);
  return this.all.filter(body=>near.includes(body)||!hidden(body.x+body.w/2,body.y+body.h/2,this.at(body).z));
 }
 /** Test the depth shift beside the wall, then the step into the new lane. */
 blocksSideStep(fromX:number,toX:number,y:number,height:number,fromZ:number,toZ:number){
  return this.all.some(body=>{
   if(body.y>=y+height-.015||body.y+body.h<=y+.015)return false;
   const {z}=this.at(body),reach=this.span(body)/2+HALF-.01;
   const beside=fromX+HALF>body.x+.015&&fromX-HALF<body.x+body.w-.015;
   const ahead=Math.max(fromX,toX)+HALF>body.x+.015&&Math.min(fromX,toX)-HALF<body.x+body.w-.015;
   return beside&&(z-reach<toZ&&z+reach>fromZ||this.flatBody(body))||ahead&&this.reaches(body,toZ,reach);
  });
 }
 /** How deep a prop is in the current view. */
 private span(body:Block){return body===this.gate?(this.room.view%2?gateWidth:gateDepth):body.w;}
 private reaches(body:Block,z:number,reach:number){return Math.abs(this.at(body).z-z)<reach||this.flatBody(body);}
 private remove(blocks:Block[],body:Block){
  const index=blocks.indexOf(body);
  if(index>=0)blocks.splice(index,1);
 }
 /** `blocks` is the list the runner is touching, so a broken crate leaves it at once. */
 damage(blocks:Block[],body:Block,amount:number,impact={x:body.x,y:body.y+body.h/2},explosive=false){
  const crate=this.crates.get(body);
  if(!crate)return false;
  crate.hp-=amount;
  announce({type:'crate',body,hp:crate.hp,x:impact.x,y:impact.y,explosive});
  if(crate.hp>0)return false;
  this.crates.delete(body);
  this.remove(blocks,body);
  if(crate.key&&!this.hasKey)this.key={home:this.at(body),y:body.y+.55};
  return true;
 }
 blast(blocks:Block[],x:number,y:number,radius:number,targets:readonly Block[]=[...this.crates.keys()]){
  for(const b of [...this.crates.keys()]){
   if(!targets.includes(b))continue;
   const dx=Math.max(b.x-x,0,x-b.x-b.w),dy=Math.max(b.y-y,0,y-b.y-b.h);
   if(Math.hypot(dx,dy)<=radius)this.damage(blocks,b,3,{x,y},true);
  }
 }
 /** Picks up the key, and opens the door for whoever has it. */
 update(blocks:Block[],x:number,y:number,elapsed:number,z=0){
  if(this.key){
   const {home,y:height}=this.key;
   if(Math.abs(x-home.x)<.78&&Math.abs(y+.45-height)<.65&&(Math.abs(home.z-z)<.78||this.flat(home.x,height,home.z))){
    this.key=undefined;this.hasKey=true;
    return 'key';
   }
  }
  const body=this.gate;
  if(body&&this.hasKey&&Math.abs(x-(body.x+body.w/2))<body.w/2+.98&&this.reaches(body,z,this.span(body)/2+.98)&&y<body.y+body.h&&y+1>body.y){
   this.remove(blocks,body);
   this.opening={body,started:elapsed};
   this.gate=undefined;this.gateOpen=true;
   return 'gate';
  }
 }
}
