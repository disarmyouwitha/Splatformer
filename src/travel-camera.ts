import type {PhysicsTuning} from './physics-tuning';

type CameraSettings=Pick<PhysicsTuning,'cameraOrbit'|'directionalCamera'|'cameraFlipDelay'|'cameraEaseTime'>;

export class TravelCamera{
 direction:1|-1=1;
 orbit=0;
 private reversingFor=0;
 private initialized=false;

 track(dt:number,move:number,velocity:number,settings:CameraSettings){
  const opposite=move*this.direction<-.06&&velocity*this.direction<-.28;
  if(!settings.directionalCamera||!opposite){
   this.reversingFor=0;
   return;
  }
  this.reversingFor+=dt;
  if(this.reversingFor+1e-8<settings.cameraFlipDelay)return;
  this.direction=this.direction===1?-1:1;
  this.reversingFor=0;
 }

 clearReversal(){this.reversingFor=0;}

 setAngle(degrees:number,settings:CameraSettings){
  // Preserve the chosen side until the next deliberate movement reversal.
  return degrees*(settings.directionalCamera?this.direction:1);
 }

 update(dt:number,settings:CameraSettings){
  const target=settings.cameraOrbit*Math.PI/180*(settings.directionalCamera?this.direction:1);
  const blend=!this.initialized||settings.cameraEaseTime===0?1:1-Math.exp(-3*dt/settings.cameraEaseTime);
  this.orbit+=(target-this.orbit)*blend;
  this.initialized=true;
  return this.orbit;
 }
}
