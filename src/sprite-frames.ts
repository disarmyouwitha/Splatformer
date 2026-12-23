export const illustratedFrames=[{"w":213,"h":300},{"w":171,"h":294},{"w":166,"h":298},{"w":186,"h":300},{"w":231,"h":297},{"w":179,"h":292},{"w":174,"h":296},{"w":172,"h":300},{"w":186,"h":257},{"w":184,"h":280},{"w":179,"h":263},{"w":169,"h":222},{"w":166,"h":276},{"w":175,"h":295},{"w":162,"h":270},{"w":172,"h":304}] as const;
// Eight authored poses per running cycle, then eight jump/touchdown poses.
export class IllustratedMotion {
 private phase=0;private airborne=0;private landing=0;private wasGrounded=true;
 update(dt:number,vx:number,vy:number,grounded:boolean){
  const speed=Math.abs(vx);
  if(grounded&&!this.wasGrounded)this.landing=.23;
  this.wasGrounded=grounded;
  if(!grounded){
   this.airborne+=dt;this.landing=0;
   if(vy>0)return this.airborne<.065?9:this.airborne<.15?10:11;
   return vy> -2.2?12:13;
  }
  this.airborne=0;
  if(this.landing>0){this.landing=Math.max(0,this.landing-dt);return this.landing>.13?14:this.landing>.065?8:15;}
  if(speed<.28){this.phase=0;return 15;}
  this.phase=(this.phase+dt*(5+speed*1.7))%8;
  return Math.floor(this.phase);
 }
}
export function labIllustration(motion:string,time:number,fps:number){
 const t=fps>0?Math.floor(time*fps)/fps:time;
 if(motion==='run')return Math.floor(t*12)%8;
 if(motion==='jump')return 8+Math.floor(t*8)%8;
 return 15;
}
export const SPRITE_UNIT=1.49/306;
