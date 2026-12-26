import type {PhysicsTuning} from './physics-tuning';

const turn=2*Math.PI;
const wrap=(value:number,period:number)=>((value+period/2)%period+period)%period-period/2;

type CameraSettings=Pick<PhysicsTuning,'cameraOrbit'|'directionalCamera'|'shoulderCamera'|'cameraFlipDelay'|'cameraEaseTime'>;

export class TravelCamera{
 direction:1|-1=1;
 orbit=0;
 private reversingFor=0;
 private initialized=false;
 private goal=0;
 private backingDirection:1|-1|null=null;

 movement(horizontal:number,forward:number,settings:CameraSettings){
  const vertical=Math.abs(forward)>Math.abs(horizontal);
  // Keep the initial heading through a shoulder turn so a held stick
  // doesn't reverse movement and flip the camera back again.
  const backing=vertical&&forward<0&&settings.shoulderCamera&&settings.directionalCamera;
  this.backingDirection=backing?(this.backingDirection??this.direction):null;
  if(!vertical||(!settings.shoulderCamera&&!settings.directionalCamera)){
   return {move:horizontal,trackMove:horizontal};
  }
  const heading=settings.shoulderCamera?(this.backingDirection??this.direction):1;
  const move=forward*heading;
  return {move,trackMove:settings.directionalCamera?move:0};
 }

 track(dt:number,move:number,velocity:number,settings:CameraSettings){
  const opposite=move*this.direction<-.06&&velocity*this.direction<-.28;
  if(!settings.directionalCamera&&!settings.shoulderCamera){
   if(opposite)this.direction=this.direction===1?-1:1;
   this.reversingFor=0;
   return;
  }
  if(!opposite){
   this.reversingFor=0;
   return;
  }
  this.reversingFor+=dt;
  if(this.reversingFor+1e-8<settings.cameraFlipDelay)return;
  this.direction=this.direction===1?-1:1;
  this.reversingFor=0;
 }

 clearReversal(){this.reversingFor=0;this.backingDirection=null;}

 stepOrbit(degrees:number,settings:CameraSettings){
  const orientation=settings.directionalCamera?this.direction:1;
  return wrap(settings.cameraOrbit+degrees*orientation,360);
 }

 update(dt:number,settings:CameraSettings){
  const target=settings.cameraOrbit*Math.PI/180*(settings.directionalCamera?this.direction:1);
  // Unwrap the goal rather than the interpolated angle. Rapid presses keep
  // turning the same way even when the camera is still easing toward the target.
  this.goal=this.initialized?this.goal+wrap(target-this.goal,turn):target;
  const blend=!this.initialized||settings.cameraEaseTime===0?1:1-Math.exp(-3*dt/settings.cameraEaseTime);
  this.orbit+=(this.goal-this.orbit)*blend;
  this.initialized=true;
  return this.orbit;
 }
}
