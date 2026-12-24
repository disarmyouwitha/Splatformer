import * as T from 'three';
import {runFoot,runPelvis,solveKnee,solveLimb} from './cuttle-gait.ts';

export type RigMotionInput={dt:number;vx:number;vy:number;grounded:boolean;facing:number;aimX?:number;aimY?:number};
type Leg={upper:T.Bone;shin:T.Bone;foot:T.Bone;ankleRest:T.Vector3;footRest:T.Quaternion};
type Arm={upper:T.Bone;lower:T.Bone;hand:T.Bone;finger:T.Bone;pole:T.Vector3};
type Secondary={bone:T.Bone;kind:'hair'|'bow'|'skirt';depth:number;side:number;panel:number;angle:number;velocity:number};
const {clamp,lerp}=T.MathUtils;
const xAxis=new T.Vector3(1,0,0),zAxis=new T.Vector3(0,0,1);
const world=new T.Vector3(),inverse=new T.Matrix4(),relative=new T.Matrix4();
const parentRotation=new T.Quaternion(),delta=new T.Quaternion();
const a=new T.Vector3(),b=new T.Vector3(),axis=new T.Vector3();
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
 private readonly arms:Arm[];
 private readonly chest:T.Bone;
 private readonly head:T.Bone;
 private readonly cloth:Secondary[]=[];
 private readonly animatedJoints:{bone:T.Bone;rotation:T.Quaternion}[];
 private hipPosition=new T.Vector3();
 private previousVx=0;
 private previousVy=0;
 private runningWeight=0;
 private phase=0;
 private age=0;
 constructor(model:T.Group){
  this.rig=model.getObjectByName('Armature')!;
  this.hips=model.getObjectByName('Hips') as T.Bone;
  if(!this.rig||!this.hips)throw new Error('The Cuttle model is missing the humanoid rig.');
  this.chest=model.getObjectByName('Chest') as T.Bone;
  this.head=model.getObjectByName('Head') as T.Bone;
  model.updateWorldMatrix(true,true);
  this.legs=['L','R'].map(side=>{
   const upper=model.getObjectByName('upper_leg'+side) as T.Bone;
   const shin=model.getObjectByName('lower_leg'+side) as T.Bone;
   const foot=model.getObjectByName('foot'+side) as T.Bone;
   if(!upper||!shin||!foot)throw new Error('The Cuttle model is missing the leg rig.');
   return {upper,shin,foot,ankleRest:armaturePoint(this.rig,foot),footRest:parentInRig(this.rig,foot).clone().multiply(foot.quaternion)};
  });
  this.arms=['L','R'].map((side,index)=>{
   const upper=model.getObjectByName('upper_arm'+side) as T.Bone;
   const lower=model.getObjectByName('lower_arm'+side) as T.Bone;
   const hand=model.getObjectByName('hand'+side) as T.Bone;
   const finger=hand?.children.find(bone=>bone.name.startsWith('Middle_Proximal')) as T.Bone;
   if(!upper||!lower||!hand||!finger)throw new Error('The Cuttle model is missing the arm rig.');
   return {upper,lower,hand,finger,pole:new T.Vector3(index===0?.68:-.55,-1,-.14)};
  });
  const accessoryBones=new Map<T.Object3D,Secondary>();
  this.rig.traverse(object=>{
   if(!(object instanceof T.Bone))return;
   const match=/^(tentacle|Hairback|Hairside|ribbonhip|skirt(?:back|side|front))([LR]?)(\d*)$/.exec(object.name);
   if(!match)return;
   const kind=match[1].startsWith('skirt')?'skirt':match[1]==='ribbonhip'?'bow':'hair';
   const parent=object.parent&&accessoryBones.get(object.parent);
   const depth=parent?.kind===kind?parent.depth+1:0;
   const panel=match[1]==='skirtfront'?1:match[1]==='skirtback'?-1:0;
   const side=match[2]==='L'?1:match[2]==='R'?-1:0;
   const part:Secondary={bone:object,kind,depth,panel,side,angle:0,velocity:0};
   this.cloth.push(part);
   accessoryBones.set(object,part);
  });
  this.animatedJoints=[
   this.chest,this.head,
   ...this.legs.flatMap(({upper,shin,foot})=>[upper,shin,foot]),
   ...this.arms.flatMap(({upper,lower,hand})=>[upper,lower,hand]),
   ...this.cloth.map(({bone})=>bone)
  ].map(bone=>({bone,rotation:bone.quaternion.clone()}));
 }
 advance(input:RigMotionInput,running:boolean){
  const dt=clamp(input.dt,0,.06),speed=Math.abs(input.vx);
  this.age+=dt;
  this.runningWeight=lerp(this.runningWeight,running?1:0,1-Math.exp(-24*dt));
  if(running)this.phase=(this.phase+dt*lerp(1.65,3.7,clamp(speed/9,0,1)))%1;
  return this.phase;
 }
 restorePose(){
  // AnimationMixer skips identical samples. Put back the sampled pose before
  // applying any new procedural offsets so those offsets never accumulate.
  this.hips.position.copy(this.hipPosition);
  for(const {bone,rotation} of this.animatedJoints)bone.quaternion.copy(rotation);
 }
 capturePose(){
  this.hipPosition.copy(this.hips.position);
  for(const {bone,rotation} of this.animatedJoints)rotation.copy(bone.quaternion);
 }
 apply(input:RigMotionInput,idle=false){
  const dt=clamp(input.dt,0,.06);
  const speed=Math.abs(input.vx);
  if(input.grounded&&this.runningWeight>.015)this.legPose(speed);
  if(idle&&input.grounded){
   this.chest.rotateZ(Math.sin(this.age*2.4)*.036);
   this.chest.rotateX(Math.sin(this.age*3.8)*.027);
   this.head.rotateY(Math.sin(this.age*2.4-.65)*.08);
   this.head.rotateZ(Math.sin(this.age*2.4-.3)*-.044);
  }
  const velocity=input.vx*input.facing;
  const forwardAcceleration=dt>0?clamp((velocity-this.previousVx)/dt,-75,75):0;
  const upwardAcceleration=dt>0?clamp((input.vy-this.previousVy)/dt,-80,80):0;
  this.previousVx=velocity;this.previousVy=input.vy;
  const thighAngle=this.legs.map(({upper,shin})=>{
   const leg=armaturePoint(this.rig,shin).sub(armaturePoint(this.rig,upper));
   return Math.atan2(leg.z,Math.max(.06,-leg.y));
  });
  const fall=input.grounded?0:clamp(-input.vy/9,-.43,1);
  const wind=clamp(velocity/10,-1,1);
  for(const part of this.cloth){
   const {bone,kind,depth,side,panel}=part;
   const airflow=kind==='skirt'?.44:kind==='bow'?.51:.56;
   const travel=kind==='skirt'?.05:.12;
   const target=(fall*airflow+wind*travel-upwardAcceleration*.0013+forwardAcceleration*.0009)/(1+depth*1.8)
    +Math.sin(this.age*(kind==='skirt'?6.1:5.3)+side*.82-depth*.72)*(.033+Math.abs(fall)*.042);
   const limit=(kind==='hair'?.47:kind==='bow'?.40:.33)/(1+depth*1.8);
   const stiffness=kind==='skirt'?144:105,damping=kind==='skirt'?22:18;
   const steps=Math.max(1,Math.ceil(dt*120)),step=dt/steps;
   for(let i=0;i<steps;i++){
    part.velocity+=(stiffness*(target-part.angle)-damping*part.velocity)*step;
    const next=part.angle+part.velocity*step;
    part.angle=clamp(next,-limit*.55,limit);
    if(part.angle!==next)part.velocity=0;
   }
   const isSkirt=kind==='skirt';
   const lift=isSkirt&&panel?-panel*part.angle:part.angle;
   let angle=lift;
   let flare=Math.max(0,fall)*side*(isSkirt?.085:.040)/(1+depth*2);
   const parent=parentInRig(this.rig,bone).invert();
   if(isSkirt&&depth===0){
    const thigh=side?thighAngle[side===1?0:1]:panel*Math.max(...thighAngle.map(value=>panel*value));
    if(panel){
     // Keep the front and back panels outside the active leg's arc. The
     // authored pose may already provide some of the needed clearance.
     axis.set(0,1,0).applyQuaternion(bone.quaternion).applyQuaternion(parent.clone().invert());
     const current=Math.atan2(axis.z,Math.max(.06,-axis.y));
     const swing=Math.max(0,thigh*panel-.22);
     const required=swing>.01?Math.min(.96,.15+swing*.98):0;
     const clearance=clamp(required-panel*current,0,.56);
     angle=panel*Math.min(lift*panel,-clearance);
    }else{
     flare+=side*clamp((Math.abs(thigh)-.27)*.56,0,.28);
    }
   }
   // Bend across the chain without adding a twist around the bone's length.
   axis.set(0,1,0).applyQuaternion(bone.quaternion);
   a.copy(xAxis).multiplyScalar(angle).addScaledVector(zAxis,flare).applyQuaternion(parent);
   a.addScaledVector(axis,-a.dot(axis));
   const bend=a.length();
   if(bend>1e-5)bone.quaternion.premultiply(delta.setFromAxisAngle(a.divideScalar(bend),bend));
   bone.updateWorldMatrix(false,false);
  }
 }
 grip(markers:ReadonlyArray<{wrist:T.Object3D;palm:T.Object3D}>){
  for(const [i,{upper,lower,hand,finger,pole}] of this.arms.entries()){
   const {wrist,palm}=markers[i];
   const shoulder=armaturePoint(this.rig,upper);
   const target=this.rig.worldToLocal(wrist.getWorldPosition(new T.Vector3()));
   const result=solveLimb(shoulder,target,lower.position.length(),hand.position.length(),pole);
   aimBone(this.rig,upper,lower,result.knee);
   aimBone(this.rig,lower,hand,result.ankle);
   const palmPoint=this.rig.worldToLocal(palm.getWorldPosition(new T.Vector3()));
   aimBone(this.rig,hand,finger,palmPoint);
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
