import {hitBlock,paint,type Block,type Face} from './physics.ts';
import {DEFAULT_PHYSICS,type PhysicsTuning} from './physics-tuning.ts';
export const BOMB_COST=60, BLAST_RADIUS=3.3, LETHAL_RADIUS=1.15;
export const BOMB_PREVIEW_MAX_POINTS=80;
export type Bomb={x:number;y:number;vx:number;vy:number;age:number;fuse:number;flightTimeout:number;roll:number;landed:boolean};
export function launchBomb(x:number,y:number,dx:number,dy:number,tuning:Readonly<Pick<PhysicsTuning,'bombThrowSpeed'|'bombFuse'>>=DEFAULT_PHYSICS):Bomb{
 const speed=tuning.bombThrowSpeed,vy=Math.max(3,dy*8+5)*speed/DEFAULT_PHYSICS.bombThrowSpeed;
 // Give high throws time to land. The selected fuse starts on first ground contact.
 const flightTimeout=Math.max(3.1,2*vy/18+1.25);
 return {x,y,vx:dx*speed,vy,age:0,fuse:tuning.bombFuse,flightTimeout,roll:0,landed:false};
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
 return b.landed?b.fuse<=0:b.age>=b.flightTimeout;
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

export const BOMB_MARK_HALF_WIDTH=1.1;
/** A marked deck segment is activated when the explosion reaches any part of it. */
export function blastReachesDeckMark(b:Block,at:number,x:number,y:number,radius=BLAST_RADIUS){
 const start=b.x+Math.max(0,at-BOMB_MARK_HALF_WIDTH);
 const end=b.x+Math.min(b.w,at+BOMB_MARK_HALF_WIDTH);
 const dx=Math.max(0,start-x,x-end);
 return Math.hypot(dx,y-b.y-b.h)<=radius;
}

/** Preview the same fixed-step flight, surface collisions, rolling and fuse as the live bomb. */
export function traceBomb(initial:Bomb,blocks:Block[],directHit:(bomb:Bomb)=>boolean=()=>false){
 const bomb={...initial};
 const points=[{x:bomb.x,y:bomb.y}];
 const steps=Math.ceil((initial.flightTimeout+initial.fuse)*120)+2;
 const sampleEvery=Math.max(6,Math.ceil(steps/(BOMB_PREVIEW_MAX_POINTS-2)));
 for(let i=0;i<steps;i++){
  const detonates=advanceBomb(bomb,blocks,1/120)||directHit(bomb);
  if(i%sampleEvery===sampleEvery-1||detonates)points.push({x:bomb.x,y:bomb.y});
  if(detonates)break;
 }
 return {points,end:{x:bomb.x,y:bomb.y}};
}
