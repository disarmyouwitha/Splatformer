import * as T from 'three';
import {runFoot,runPelvis,solveKnee} from './cuttle-gait.ts';

export type RigMotionInput={dt:number;vx:number;vy:number;grounded:boolean;facing:number};
type Leg={upper:T.Bone;shin:T.Bone;foot:T.Bone;ankleRest:T.Vector3;footRest:T.Quaternion};
type Secondary={bone:T.Bone;kind:'hair'|'bow'|'skirt';depth:number;side:number;panel:number;angle:number;velocity:number};
const {clamp,lerp}=T.MathUtils;
const xAxis=new T.Vector3(1,0,0),zAxis=new T.Vector3(0,0,1);
const world=new T.Vector3(),inverse=new T.Matrix4(),relative=new T.Matrix4();
const parentRotation=new T.Quaternion(),delta=new T.Quaternion();
const a=new T.Vector3(),b=new T.Vector3();
function armaturePoint(rig:T.Object3D,bone:T.Bone){
 return rig.worldToLocal(bone.getWorldPosition(new T.Vector3()));
}
function parentInRig(rig:T.Object3D,bone:T.Bone){
 const parent=bone.parent!;
 parent.updateWorldMatrix(true,false);rig.updateWorldMatrix(true,false);
 inverse.copy(rig.matrixWorld).invert();
 relative.multiplyMatrices(inverse,parent.matrixWorld);
 return parentRotation.setFromRotationMatrix(relative.extractRotation(relative));
}
function aimBone(rig:T.Object3D,bone:T.Bone,child:T.Bone,target:T.Vector3){
 rig.localToWorld(world.copy(target));bone.parent!.worldToLocal(world);
 a.copy(child.position).applyQuaternion(bone.quaternion).normalize();
 b.copy(world).sub(bone.position).normalize();
 bone.quaternion.premultiply(delta.setFromUnitVectors(a,b));
 bone.updateWorldMatrix(false,false);
}

export class CuttleRigMotion{
 private readonly rig:T.Object3D;
 private readonly hips:T.Bone;
 private readonly legs:Leg[];
 private readonly cloth:Secondary[]=[];
 private previousVx=0;
 private previousVy=0;
 private runningWeight=0;
 private phase=0;
 private age=0;
 constructor(model:T.Group){
  this.rig=model.getObjectByName('Armature')!;
  this.hips=model.getObjectByName('Hips') as T.Bone;
  if(!this.rig||!this.hips)throw new Error('The Cuttle model is missing the humanoid rig.');
  model.updateWorldMatrix(true,true);
  this.legs=['L','R'].map(side=>{
   const upper=model.getObjectByName('upper_leg'+side) as T.Bone;
   const shin=model.getObjectByName('lower_leg'+side) as T.Bone;
   const foot=model.getObjectByName('foot'+side) as T.Bone;
   if(!upper||!shin||!foot)throw new Error('The Cuttle model is missing the leg rig.');
   return {upper,shin,foot,ankleRest:armaturePoint(this.rig,foot),footRest:parentInRig(this.rig,foot).clone().multiply(foot.quaternion)};
  });
  this.rig.traverse(object=>{
   if(!(object instanceof T.Bone))return;
   const match=/^(tentacle|Hairback|Hairside|ribbonhip|skirt(?:back|side|front))([LR]?)(\d*)$/.exec(object.name);
   if(!match)return;
   const kind=match[1].startsWith('skirt')?'skirt':match[1]==='ribbonhip'?'bow':'hair';
   const suffix=Number(match[3]||0);
   const depth=kind==='bow'?suffix===1||suffix===3?1:0:suffix%3;
   const panel=match[1]==='skirtfront'?1:match[1]==='skirtback'?-1:0;
   this.cloth.push({bone:object,kind,depth,panel,side:match[2]==='L'?1:match[2]==='R'?-1:0,angle:0,velocity:0});
  });
 }
 advance(input:RigMotionInput,running:boolean){
  const dt=clamp(input.dt,0,.06),speed=Math.abs(input.vx);
  this.age+=dt;
  this.runningWeight=lerp(this.runningWeight,running?1:0,1-Math.exp(-24*dt));
  if(running)this.phase=(this.phase+dt*lerp(1.65,3.7,clamp(speed/9,0,1)))%1;
  return this.phase;
 }
 apply(input:RigMotionInput){
  const dt=clamp(input.dt,0,.06);
  const speed=Math.abs(input.vx);
  if(input.grounded&&this.runningWeight>.015)this.legPose(speed);
  const velocity=input.vx*input.facing;
  const forwardAcceleration=dt>0?clamp((velocity-this.previousVx)/dt,-75,75):0;
  const upwardAcceleration=dt>0?clamp((input.vy-this.previousVy)/dt,-80,80):0;
  this.previousVx=velocity;this.previousVy=input.vy;
  const thighTravel=this.legs.map(leg=>armaturePoint(this.rig,leg.shin).z-armaturePoint(this.rig,leg.upper).z);
  const fall=input.grounded?0:clamp(-input.vy/9,-.43,1);
  const wind=clamp(velocity/10,-1,1);
  for(const part of this.cloth){
   const {bone,kind,depth,side,panel}=part;
   const airflow=kind==='skirt'?.37:kind==='bow'?.71:.83;
   const target=(fall*airflow+wind*(kind==='skirt'?.11:.23)-upwardAcceleration*.0028+forwardAcceleration*.0019)/(1+depth*.58)
    +Math.sin(this.age*(kind==='skirt'?11:9)+side*.9-depth*.83)*(.04+Math.abs(fall)*.10+Math.abs(wind)*.038);
   const stiffness=kind==='skirt'?126:kind==='bow'?70:86,damping=kind==='skirt'?17:kind==='bow'?9:12;
   const steps=Math.max(1,Math.ceil(dt*120)),step=dt/steps;
   for(let i=0;i<steps;i++){
    part.velocity+=(stiffness*(target-part.angle)-damping*part.velocity)*step;
    part.angle=clamp(part.angle+part.velocity*step,-.46,.94);
   }
   // Push front and rear panels away from the side of the swinging thigh.
   // The roots get most of the clearance, with the hem still free to flutter.
   const thigh=side?panel*thighTravel[side===1?0:1]:Math.max(...thighTravel.map(value=>panel*value));
   const clearance=kind==='skirt'&&panel?-panel*clamp((thigh-.06)*2.5,0,.52)/(1+depth*2):0;
   const parent=parentInRig(this.rig,bone).invert();
   a.copy(xAxis).applyQuaternion(parent);
   bone.quaternion.premultiply(delta.setFromAxisAngle(a,part.angle+clearance));
   if(side){
    b.copy(zAxis).applyQuaternion(parent);
    const flare=Math.max(0,fall)*side*(kind==='skirt'?.17:.11)/(1+depth);
    bone.quaternion.premultiply(delta.setFromAxisAngle(b,flare));
   }
   bone.updateWorldMatrix(false,false);
  }
 }
 private legPose(speed:number){
  const weight=this.runningWeight;
  this.hips.position.y=lerp(this.hips.position.y,runPelvis(this.phase,speed),weight);
  this.hips.updateWorldMatrix(true,true);
  for(const [i,leg] of this.legs.entries()){
   const {upper,shin,foot,ankleRest,footRest}=leg;
   const sample=runFoot(this.phase+i*.5,speed);
   const hip=armaturePoint(this.rig,upper);
   // Cancel the authored root bob at contact so the shoe stays on the visual deck.
   const target=armaturePoint(this.rig,foot).lerp(new T.Vector3(
    ankleRest.x,
    ankleRest.y+sample.lift+Math.max(0,sample.pitch)*.066-this.rig.position.y,
    sample.forward
   ),weight);
   const {knee,ankle}=solveKnee(hip,target,shin.position.length(),foot.position.length());
   aimBone(this.rig,upper,shin,knee);
   aimBone(this.rig,shin,foot,ankle);
   const pitch=delta.setFromAxisAngle(xAxis,sample.pitch*weight);
   const desired=pitch.multiply(footRest);
   const parent=parentInRig(this.rig,foot);
   foot.quaternion.copy(parent.invert().multiply(desired));
  }
 }
}
