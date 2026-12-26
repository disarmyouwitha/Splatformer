import {BOMB_REST_HEIGHT,bombSupport,flatBombAngle} from './bomb-shape.ts';
import {hitBlock,faceCellCenter,facePoint,faceVisibleFrom,type Block,type Face} from './physics.ts';
import {DEFAULT_PHYSICS,type PhysicsTuning} from './physics-tuning.ts';
export const BOMB_COST=60, BLAST_RADIUS=3.3, LETHAL_RADIUS=1.15;
export const BOMB_PREVIEW_MAX_POINTS=80;
const THROW_REFERENCE_SPEED=11; // Calibrates vertical lift independently of the selected default.
export type Bomb={x:number;y:number;vx:number;vy:number;age:number;fuse:number;flightTimeout:number;roll:number;spin:number;landed:boolean;onSurface:boolean};
export function launchBomb(x:number,y:number,dx:number,dy:number,tuning:Readonly<Pick<PhysicsTuning,'bombThrowSpeed'|'bombFuse'>>=DEFAULT_PHYSICS,carrierVx=0):Bomb{
 const speed=tuning.bombThrowSpeed,vy=Math.max(3,dy*8+5)*speed/THROW_REFERENCE_SPEED;
 // Give high throws time to land. The selected fuse starts on first ground contact.
 const flightTimeout=Math.max(3.1,2*vy/18+1.25);
 return {x,y,vx:dx*speed+carrierVx,vy,age:0,fuse:tuning.bombFuse,flightTimeout,roll:0,spin:-(dx*speed+carrierVx)*1.9,landed:false,onSurface:false};
}
export function advanceBomb(b:Bomb,blocks:Block[],dt:number):boolean{
 b.age+=dt;
 const wasOnSurface=b.onSurface;
 b.onSurface=false;
 const previousRoll=b.roll;
 let travel=b.vx*dt;
 if(wasOnSurface){
  const support=bombSupport(b.roll);
  const flat=flatBombAngle(b.roll);
  // A moving bomb pivots about the point in contact. Crossing an edge drops
  // the next face onto the deck, losing momentum at the impact.
  const rolling=Math.abs(b.vx)>.36;
  const target=rolling?-b.vx/Math.max(.15,support.height):(flat-b.roll)*16;
  b.spin+=(target-b.spin)*(1-Math.exp(-dt*(rolling?28:20)));
  b.roll+=b.spin*dt;
  const turn=b.roll-previousRoll;
  // Keep the active corner fixed while the body rotates around it.
  travel=support.x*(1-Math.cos(turn))-support.height*Math.sin(turn);
  const next=bombSupport(b.roll);
  const landedOnFace=Math.abs(next.x-support.x)>.14;
  b.vx*=Math.exp(-dt*2.25)*(landedOnFace?.79:1);
  if(Math.abs(b.vx)<.045)b.vx=0;
  if(!rolling&&Math.abs(b.roll-flat)<.006&&Math.abs(b.spin)<.10){b.roll=flat;b.spin=0;}
 }else b.roll+=b.spin*dt;
 b.vy-=18*dt;
 const nx=b.x+travel,ny=b.y+b.vy*dt;
 const start=bombSupport(previousRoll),end=bombSupport(b.roll);
 const fromY=wasOnSurface?b.y:b.y+BOMB_REST_HEIGHT-start.height;
 const toY=wasOnSurface?ny:ny+BOMB_REST_HEIGHT-end.height;
 const hit=hitBlock(blocks,b.x+(wasOnSurface?start.x:0),fromY,nx+(wasOnSurface?end.x:0),toY);
 if(hit?.face==='top'){
  b.x=wasOnSurface?nx:hit.x;b.y=hit.y;
  const impact=-b.vy;
  if(!b.landed)b.vx*=.78;
  b.landed=true;
  b.vy=impact>2.3?Math.min(1.35,impact*.20):0;
  b.onSurface=b.vy===0;
  if(!b.onSurface)b.y+=end.height-BOMB_REST_HEIGHT+.008;
 }else if(hit){
  b.x=hit.x;
  b.y=hit.y-(wasOnSurface?0:BOMB_REST_HEIGHT-end.height);
  if(hit.face==='bottom'){
   b.y-=.012;b.vy=-Math.abs(b.vy)*.3;b.spin*=.7;
  }else{
   b.x-=wasOnSurface?end.x:0;
   b.x+=hit.face==='left'?-.012:.012;
   b.vx*=-.45;b.spin*=-.42;
  }
 }else{
  b.x=nx;b.y=ny;
  if(wasOnSurface){
   const support=hitBlock(blocks,b.x+end.x,fromY+.025,b.x+end.x,toY-.025);
   if(support?.face==='top'){b.y=support.y;b.vy=0;b.onSurface=true;}
   else b.y+=end.height-BOMB_REST_HEIGHT;
  }
 }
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
 const faces:Face[]=['top','bottom','left','right'];
 for(const b of blocks){
  if(!b.paintable)continue;
  let dirty=false;
  for(const face of faces){
   const cells=b.ink[face];
   for(let i=0;i<cells.length;i++){
    if(cells[i]===owner&&!b.trail?.[face]?.has(i))continue;
    const at=faceCellCenter(b,face,i),p=facePoint(b,face,at);
    if(Math.hypot(p.x-x,p.y-y)>radius||!faceVisibleFrom(b,face,at,x,y,blocks))continue;
    b.trail?.[face]?.delete(i);
    cells[i]=owner;dirty=true;
   }
  }
  if(dirty)changed.push(b);
 }
 return changed;
}

export const BOMB_MARK_HALF_WIDTH=1.1;
/** A marked deck segment is activated when the explosion reaches any part of it. */
export function blastReachesDeckMark(b:Block,at:number,x:number,y:number,radius=BLAST_RADIUS,blocks:readonly Block[]=[b]){
 const start=Math.max(0,at-BOMB_MARK_HALF_WIDTH),end=Math.min(b.w,at+BOMB_MARK_HALF_WIDTH);
 const nearest=Math.max(start,Math.min(end,x-b.x));
 const visible=(offset:number)=>Math.hypot(x-b.x-offset,y-b.y-b.h)<=radius&&faceVisibleFrom(b,'top',offset,x,y,blocks);
 if(visible(nearest)||visible(start)||visible(end))return true;
 for(let offset=start;offset<end;offset+=.2)if(visible(offset))return true;
 return false;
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
