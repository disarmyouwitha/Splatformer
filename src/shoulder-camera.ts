import {MathUtils,PerspectiveCamera,Vector3} from 'three';
import {hitBlock,type Block} from './physics.ts';

export class ShoulderCamera{
 readonly camera=new PerspectiveCamera(50,1,.055,140);
 private readonly anchor=new Vector3();
 private readonly desired=new Vector3();
 private readonly aim=new Vector3();
 private yaw=0;
 private enabled=false;

 disable(){this.enabled=false;}

 place(dt:number,x:number,y:number,direction:1|-1,aspect:number,ease:number,blocks:Block[]){
  const targetYaw=-direction*1.34;
  const blend=!this.enabled||!ease?1:1-Math.exp(-3*dt/ease);
  this.yaw=MathUtils.lerp(this.yaw,targetYaw,blend);
  this.anchor.set(x,y+1.45,0);
  this.desired.set(x+2.95*Math.sin(this.yaw),y+1.95,.28+2.95*Math.cos(this.yaw));
  const obstruction=hitBlock(blocks,x,this.anchor.y,this.desired.x,this.desired.y);
  if(obstruction){
   const length=this.desired.distanceTo(this.anchor);
   this.desired.lerpVectors(this.anchor,this.desired,Math.max(.03,obstruction.t-.12/length));
  }
  if(this.enabled)this.camera.position.lerp(this.desired,blend);
  else this.camera.position.copy(this.desired);
  // A moving wall or sudden reversal can cross the eased position.
  const clipped=hitBlock(blocks,x,this.anchor.y,this.camera.position.x,this.camera.position.y);
  if(clipped){
   const length=this.camera.position.distanceTo(this.anchor);
   this.camera.position.lerpVectors(this.anchor,this.camera.position,Math.max(.03,clipped.t-.12/length));
  }
  this.aim.set(x-3.6*Math.sin(this.yaw),y+1.10,0);
  this.camera.lookAt(this.aim);
  if(this.camera.aspect!==aspect){
   this.camera.aspect=aspect;this.camera.updateProjectionMatrix();
  }
  this.camera.updateMatrixWorld();
  this.enabled=true;
  return this.camera;
 }
}
