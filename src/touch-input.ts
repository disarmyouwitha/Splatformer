export const TOUCH_HOLD_MS=145;
const RADIUS=54;
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export type TouchMovement={move:number;fluid:boolean;down:boolean;x:number;y:number};
export function touchMovement(dx:number,dy:number,wasFluid=false):TouchMovement{
 const length=Math.hypot(dx,dy),scale=length>RADIUS?RADIUS/length:1;
 const x=dx*scale,y=dy*scale;
 const fluid=y>RADIUS*(wasFluid?.21:.32);
 // Horizontal swim speed stays available while holding the stick diagonally down.
 const move=Math.sign(x)*clamp((Math.abs(x)-6)/(fluid?RADIUS*.55:RADIUS-6),0,1);
 return {move,fluid,down:fluid&&y>RADIUS*.8&&Math.abs(move)<.12,x,y};
}

export type TouchActionMode='idle'|'pending'|'shoot'|'surge'|'bomb';
export class TouchAction {
 mode:TouchActionMode='idle';
 aimX=0;
 aimY=0;
 aiming=false;
 private started=0;
 private moved=false;
 begin(kind:'action'|'bomb',now:number,onWall:boolean){
  this.mode=kind==='bomb'?'bomb':onWall?'surge':'pending';
  this.started=now;this.moved=false;this.aimX=this.aimY=0;this.aiming=false;
 }
 move(dx:number,dy:number){
  const length=Math.hypot(dx,dy);
  if(length>12)this.moved=true;
  this.aiming=length>12;
  this.aimX=this.aiming?dx/length:0;this.aimY=this.aiming?-dy/length:0;
  // Dragging away from a stationary wall hold deliberately switches to aim.
  if(this.mode==='surge'&&length>28)this.mode='shoot';
 }
 update(now:number,onWall:boolean){
  if(this.mode==='pending'){
   if(onWall&&!this.moved)this.mode='surge';
   else if(now-this.started>=TOUCH_HOLD_MS)this.mode='shoot';
  }
 }
 end(now:number){
  const mode=this.mode;
  const tap=mode==='pending'&&now-this.started<TOUCH_HOLD_MS&&!this.moved;
  this.cancel();
  return {mode,tap};
 }
 cancel(){this.mode='idle';this.aimX=this.aimY=0;this.aiming=false;this.moved=false;}
}
