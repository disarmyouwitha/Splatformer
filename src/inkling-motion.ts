// Frame windows into the unmodified FriendAlias sheet supplied by the user.
// x, y, width, height, ground baseline; tight bounding boxes omit the printed labels.
type Box=readonly [number,number,number,number];
const rects = (boxes:Box[],baseline:number)=>boxes.map(([x,y,x2,y2])=>({x,y,w:x2-x,h:y2-y,baseline}));
export const atlasRows={
 idle:rects([[33,98,71,142],[74,97,111,142],[114,96,151,142],[154,96,191,142],[194,96,231,142],[234,96,272,142],[275,98,314,142],
  [317,96,356,142],[359,96,398,142],[401,96,440,142]],142),
 walk:rects([[33,184,67,227],[69,183,101,228],[103,182,135,227],[137,182,172,227],[174,184,202,228],[204,183,236,228],[238,184,273,228],
  [275,183,308,227]],228),
 squid:rects([[33,268,70,308],[72,268,107,308],[109,288,142,308],[144,282,177,308],[180,296,217,307],[219,296,256,308],[258,296,293,309],
  [296,296,332,308]],309),
 shoot:rects([[33,348,76,394],[78,348,123,393],[125,349,172,393],[174,349,221,394],[223,349,270,394]],394),
 walkshoot:rects([[33,433,78,479],[80,434,127,480],[130,436,176,480],[178,435,225,479],[227,434,273,479],[275,436,322,480],
  [324,434,370,480],[372,434,419,480]],480),
 jump:rects([[503,204,543,242],[553,182,590,235],[603,183,637,232],[654,188,691,233],[706,186,743,229],[758,189,796,233]],242),
 fall:rects([[501,300,539,350],[550,297,588,347]],350),
 land:rects([[498,406,541,438],[556,401,598,438],[619,396,659,438]],438)
};
export type InklingRow=keyof typeof atlasRows;
export type InklingFrame={row:InklingRow;index:number};
export function atlasFrame(row:InklingRow,index:number):InklingFrame{
 return {row,index:Math.max(0,Math.min(atlasRows[row].length-1,index))};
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
   return atlasFrame('squid',fluid?i:3-i);
  }
  const speed=Math.abs(vx);let row:InklingRow='idle',fps=8;
  if(fluid){this.airborne=0;this.landing=0;row='squid';fps=10+speed*.45;}
  else if(!grounded){
   this.airborne+=dt;
   this.landing=0;
   if(vy>=-.8){row='jump';this.current=row;return atlasFrame(row,Math.floor(this.airborne*16));}
   row='fall';
   fps=9;
  }
  else{
   this.airborne=0;
   if(this.landing>0){let i=Math.floor((.24-this.landing)*12.5);this.landing=Math.max(0,this.landing-dt);return atlasFrame('land',i);}
   row=moving||speed>.3?(shooting?'walkshoot':'walk'):(shooting?'shoot':'idle');
   fps=speed>.3?Math.max(6,Math.min(18,5+speed*1.5)):shooting?15:8;
  }
  if(row!==this.current){this.phase=0;this.current=row;}
  const len=row==='squid'?4:atlasRows[row].length;
  const index=Math.floor(this.phase)%len+(row==='squid'?4:0);this.phase=(this.phase+dt*fps)%len;
  return atlasFrame(row,index);
 }
}
export function inklingLabFrame(motion:string,t:number,fps:number):InklingFrame{
 const time=fps>0?Math.floor(t*fps)/fps:t;
 if(motion==='run')return atlasFrame('walk',Math.floor(time*12)%8);
 if(motion==='shoot')return atlasFrame('shoot',Math.floor(time*15)%5);
 if(motion==='runshoot')return atlasFrame('walkshoot',Math.floor(time*12)%8);
 if(motion==='squid')return atlasFrame('squid',Math.floor(time*10)%8);
 if(motion==='fall')return atlasFrame('fall',Math.floor(time*9)%2);
 if(motion==='jump'){
  const p=(time*10)%11;
  if(p<6)return atlasFrame('jump',Math.floor(p));
  if(p<8)return atlasFrame('fall',Math.floor(p-6));
  return atlasFrame('land',Math.floor(p-8));
 }
 return atlasFrame('idle',motion==='pose'?0:Math.floor(time*8)%10);
}
