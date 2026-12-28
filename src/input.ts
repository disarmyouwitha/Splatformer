/** Merge independent jump sources; only the first press and last live release are edges. */
export class JumpInput {
 private sources=new Set<string>();
 private downEdge=false;private upEdge=false;
 get held(){return this.sources.size>0;}
 set(source:string,held:boolean){
  const before=this.held;
  if(held)this.sources.add(source);else this.sources.delete(source);
  if(!before&&this.held)this.downEdge=true;
  if(before&&!this.held)this.upEdge=true;
 }
 cancel(source?:string){if(source)this.sources.delete(source);else this.sources.clear();this.downEdge=this.upEdge=false;}
 consume(){const result={jump:this.held,jumpPressed:this.downEdge,jumpReleased:this.upEdge};this.downEdge=this.upEdge=false;return result;}
}
export class MouseChord {
 private latched=false;private buttons=0;private leftSince=0;
 update(buttons:number,now:number){
  const old=this.buttons;
  this.buttons=buttons&3;
  if((this.buttons&1)&&!(old&1))this.leftSince=now;
  if(this.buttons===3)this.latched=true;else if(!this.buttons)this.latched=false;
 }
 get jump(){return this.buttons===3;}
 // Give the second button a brief chance to arrive, and don't fire when releasing a chord.
 firing(now:number){return this.buttons===1&&!this.latched&&now-this.leftSince>=65;}
 clear(){this.buttons=0;this.latched=false;this.leftSince=0;}
}
export function combatPose(facing:number,aimX:number,aimY:number,firing:boolean){
 return firing?{facing:Math.abs(aimX)>.08?Math.sign(aimX):facing,aimX,aimY}:{facing,aimX:facing,aimY:0};
}

export function keyboardMovement(keys:ReadonlySet<string>){
 const left=keys.has('KeyA')||keys.has('ArrowLeft');
 const right=keys.has('KeyD')||keys.has('ArrowRight');
 return {move:Number(right)-Number(left),up:keys.has('KeyW')||keys.has('ArrowUp'),down:keys.has('KeyS')||keys.has('ArrowDown')};
}
