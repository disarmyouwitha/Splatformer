/** The bubble over the spawn. Monsters slide out of it, and their shots bounce off. */
import {placed} from '../placed.ts';

export const shieldWidth=1.42,shieldHeight=1.16;
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
export class Shield{
 x:number;z:number;
 readonly centerY:number;
 constructor(room:{readonly view:number},x:number,y:number,z:number){
  this.x=x;this.z=z;this.centerY=y+.56;
  placed(room,this);
 }
 /** The bubble only works in its own lane, give or take `reach`. */
 covers(z:number,reach=0){return Math.abs(z-this.z)<shieldWidth+reach;}
 contains(x:number,y:number){
  return ((x-this.x)/shieldWidth)**2+((y-this.centerY)/shieldHeight)**2<1;
 }
 enemyBoundary(x:number,y:number,halfWidth:number){
  const section=1-((y-this.centerY)/shieldHeight)**2;
  if(section<=0)return x;
  const limit=shieldWidth*Math.sqrt(section)+halfWidth;
  const dx=x-this.x;
  return Math.abs(dx)<limit?this.x+(Math.sign(dx)||1)*limit:x;
 }
 intercept(x:number,y:number,nx:number,ny:number){
  const ox=(x-this.x)/shieldWidth,oy=(y-this.centerY)/shieldHeight;
  const dx=(nx-x)/shieldWidth,dy=(ny-y)/shieldHeight;
  const a=dx*dx+dy*dy;
  const b=ox*dx+oy*dy,c=ox*ox+oy*oy-1;
  const discriminant=b*b-a*c;
  if(a===0||discriminant<0)return null;
  const t=c<0?0:(-b-Math.sqrt(discriminant))/a;
  if(t<0||t>1)return null;
  const px=lerp(x,nx,t),py=lerp(y,ny,t);
  const [across,up]=c<0?[x-nx,y-ny]:[(px-this.x)/shieldWidth**2,(py-this.centerY)/shieldHeight**2],size=Math.hypot(across,up)||1;
  return {t,x:px,y:py,normal:{x:across/size,y:up/size}};
 }
}
