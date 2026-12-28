/** Which animation plays, and which frame of it. Inkling Girl and the 2D FriendAlias both follow this. */
const frameCounts={idle:10,walk:8,squid:8,shoot:5,walkshoot:8,jump:6,fall:2,land:3};
export type InklingRow=keyof typeof frameCounts;
export type InklingFrame={row:InklingRow;index:number};
export function motionFrame(row:InklingRow,index:number):InklingFrame{
 return {row,index:Math.max(0,Math.min(frameCounts[row]-1,index))};
}
export class InklingMotion{
 private phase=0;private current:InklingRow='idle';private airborne=0;private landing=0;private wasGrounded=true;private wasFluid=false;
  private morph=0;
 update(dt:number,vx:number,vy:number,grounded:boolean,shooting:boolean,fluid:boolean,moving=false):InklingFrame{
  dt=Math.min(.1,Math.max(0,dt));
  if(fluid!==this.wasFluid){this.morph=.24;this.wasFluid=fluid;}
  if(grounded&&(moving||Math.abs(vx)>.3))this.landing=0;
  else if(grounded&&!this.wasGrounded)this.landing=.24;
  this.wasGrounded=grounded;
  if(this.morph>0){
   const i=Math.min(3,Math.floor((.24-this.morph)*17));
   this.morph=Math.max(0,this.morph-dt);
   return motionFrame('squid',fluid?i:3-i);
  }
  const speed=Math.abs(vx);let row:InklingRow='idle',fps=8;
  if(fluid){this.airborne=0;this.landing=0;row='squid';fps=10+speed*.45;}
  else if(!grounded){
   this.airborne+=dt;
   this.landing=0;
   if(vy>=-.8){row='jump';this.current=row;return motionFrame(row,Math.floor(this.airborne*16));}
   row='fall';
   fps=9;
  }
  else{
   this.airborne=0;
   if(this.landing>0){let i=Math.floor((.24-this.landing)*12.5);this.landing=Math.max(0,this.landing-dt);return motionFrame('land',i);}
   row=moving||speed>.3?(shooting?'walkshoot':'walk'):(shooting?'shoot':'idle');
   fps=speed>.3?Math.max(6,Math.min(18,5+speed*1.5)):shooting?15:8;
  }
  if(row!==this.current){this.phase=0;this.current=row;}
  const len=row==='squid'?4:frameCounts[row];
  const index=Math.floor(this.phase)%len+(row==='squid'?4:0);this.phase=(this.phase+dt*fps)%len;
  return motionFrame(row,index);
 }
}
export function inklingLabFrame(motion:string,t:number,fps:number):InklingFrame{
 const time=fps>0?Math.floor(t*fps)/fps:t;
 if(motion==='run')return motionFrame('walk',Math.floor(time*12)%8);
 if(motion==='shoot')return motionFrame('shoot',Math.floor(time*15)%5);
 if(motion==='runshoot')return motionFrame('walkshoot',Math.floor(time*12)%8);
 if(motion==='squid')return motionFrame('squid',Math.floor(time*10)%8);
 if(motion==='fall')return motionFrame('fall',Math.floor(time*9)%2);
 if(motion==='jump'){
  const p=(time*10)%11;
  if(p<6)return motionFrame('jump',Math.floor(p));
  if(p<8)return motionFrame('fall',Math.floor(p-6));
  return motionFrame('land',Math.floor(p-8));
 }
 return motionFrame('idle',motion==='pose'?0:Math.floor(time*8)%10);
}
