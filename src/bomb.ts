import {hitBlock,paint,type Block,type Face} from './physics.ts';
export const BOMB_COST=60, BLAST_RADIUS=3.3, LETHAL_RADIUS=1.15;
export type Bomb={x:number;y:number;vx:number;vy:number;age:number;fuse:number;roll:number;landed:boolean};
export function launchBomb(x:number,y:number,dx:number,dy:number):Bomb{
 return {x,y,vx:dx*11,vy:Math.max(3,dy*8+5),age:0,fuse:1.1,roll:0,landed:false};
}
export function advanceBomb(b:Bomb,blocks:Block[],dt:number):boolean{
 b.age+=dt;
 b.vy-=18*dt;
 const nx=b.x+b.vx*dt,ny=b.y+b.vy*dt;
 const hit=hitBlock(blocks,b.x,b.y,nx,ny);
 if(hit){
  b.x=hit.x;b.y=hit.y;
  if(hit.face==='top'){
   b.y+=.035;b.vy=0;
   if(!b.landed){b.landed=true;b.vx*=.63;}
   b.vx*=Math.exp(-3.2*dt);
  }else if(hit.face==='bottom'){b.y-=.035;b.vy=-Math.abs(b.vy)*.3;}
  else{b.x+=hit.face==='left'?-.035:.035;b.vx*=-.45;}
 }else{b.x=nx;b.y=ny;}
 b.roll-=b.vx*dt*3;
 if(b.landed)b.fuse-=dt;
 return b.fuse<=0||b.age>=3.1;
}
export function blastDamage(distance:number,maxHp:number,boss=false){
 if(distance>BLAST_RADIUS)return 0;
 if(distance<=LETHAL_RADIUS)return boss?9:maxHp;
 return Math.max(1,Math.ceil(4*(1-distance/BLAST_RADIUS)));
}
export function paintBlast(blocks:Block[],x:number,y:number,radius=BLAST_RADIUS,owner=1){
 const changed:Block[]=[];
 for(const b of blocks){
  const faces:[Face,number,number,number][]=[
   ['top',Math.abs(y-b.y-b.h),x-b.x,b.w],['bottom',Math.abs(y-b.y),x-b.x,b.w],
   ['left',Math.abs(x-b.x),y-b.y,b.h],['right',Math.abs(x-b.x-b.w),y-b.y,b.h]];
  let dirty=false;
  for(const [face,distance,at,length] of faces){
   if(distance>=radius)continue;
   const span=Math.sqrt(radius*radius-distance*distance);
   if(at+span<0||at-span>length)continue;
   paint(b,face,at,span,owner);dirty=true;
  }
  if(dirty)changed.push(b);
 }
 return changed;
}
