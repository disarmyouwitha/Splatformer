import * as T from 'three';
import {solveLimb} from './cuttle-gait.ts';
import type {RigMotionInput} from './cuttle-rig-motion.ts';

type Joint={source:T.Bone;target:T.Bone;inverseBind:T.Quaternion;rest:T.Quaternion};
type Strand={bone:T.Bone;rest:T.Quaternion;depth:number;side:number;angle:number;velocity:number};
const up=new T.Vector3(0,1,0);
const right=new T.Vector3(1,0,0);
const normal=new T.Vector3(0,0,1);
const rotation=new T.Quaternion();
const axis=new T.Vector3();
// The runner mirrors its entire hierarchy with scale.x = -1. A reflected
// world matrix cannot be represented by a quaternion. Read just the local
// joint rotations, stopping before the mirrored presentation transform.
function rigRotation(node:T.Object3D,root:T.Object3D,out:T.Quaternion){
 out.identity();
 for(let part:T.Object3D|null=node;part&&part!==root;part=part.parent){
  out.premultiply(part.quaternion);
 }
 return out;
}
const position=new T.Vector3();

function joint(root:T.Object3D,name:string){
 const bone=root.getObjectByName(name);
 if(!(bone instanceof T.Bone))throw new Error('Missing Inkling joint '+name);
 return bone;
}
function strand(bone:T.Bone,depth:number,side:number):Strand{
 return {bone,rest:bone.quaternion.clone(),depth,side,angle:0,velocity:0};
}

/** Map the animated world-space change from bind pose, independent of bone roll. */
export class InklingRig{
 readonly squid=new T.Group();
 readonly tentacles:Strand[]=[];
 private readonly joints:Joint[]=[];
 private readonly hair:Strand[]=[];
 private readonly arms:{upper:T.Bone;lower:T.Bone;wrist:T.Bone;side:number;fingers:Strand[]}[]=[];
 private readonly hips:T.Bone;
 private readonly hipRest:T.Vector3;
 private readonly sourceHips:T.Bone;
 private readonly sourceRest:T.Vector3;
 private age=0;
 private speed=0;
 readonly girl:T.Group;
 private readonly driver:T.Group;
 constructor(girl:T.Group,squid:T.Group,driver:T.Group){
  this.girl=girl;
  this.driver=driver;
  const body=driver.getObjectByName('Bodybase') as T.SkinnedMesh;
  const skeleton=body.skeleton;
  girl.updateMatrixWorld(true);
  const add=(sourceName:string,targetName:string)=>{
   const source=joint(driver,sourceName),target=joint(girl,targetName);
   const bind=skeleton.boneInverses[skeleton.bones.indexOf(source)];
   const inverseBind=new T.Quaternion().setFromRotationMatrix(bind);
   this.joints.push({source,target,inverseBind,rest:target.getWorldQuaternion(new T.Quaternion())});
  };
  this.hips=joint(girl,'Skl_Root');
  this.hipRest=this.hips.position.clone();
  this.sourceHips=joint(driver,'Hips');
  this.sourceRest=new T.Vector3().setFromMatrixPosition(skeleton.boneInverses[skeleton.bones.indexOf(this.sourceHips)].clone().invert());
  add('Hips','Skl_Root');
  add('Spine','Spine_1');
  add('Chest','Spine_3');
  add('Neck','Neck');
  add('Head','Head');
  for(const side of ['L','R']){
   add('shoulder'+side,'Clavicle_'+side);
   add('upper_arm'+side,'Arm_1_'+side);
   add('lower_arm'+side,'Arm_2_'+side);
   add('hand'+side,'Wrist_'+side);
   const fingers:Strand[]=[];
   for(const finger of ['B','C','D','E'])for(let depth=0;depth<3;depth++){
    fingers.push(strand(joint(girl,'Finger_'+finger+'_'+(depth+1)+'_'+side),depth,side==='L'?1:-1));
   }
   this.arms.push({upper:joint(girl,'Arm_1_'+side),lower:joint(girl,'Arm_2_'+side),wrist:joint(girl,'Wrist_'+side),side:side==='L'?1:-1,fingers});
   add('upper_leg'+side,'Leg_1_'+side);
   add('lower_leg'+side,'Leg_2_'+side);
   add('foot'+side,'Ankle_'+side);
   for(let depth=0;depth<4;depth++){
    this.hair.push(strand(joint(girl,'Hair_'+(depth+1)+'_'+side),depth,side==='L'?1:-1));
   }
  }
  // The supplied squid points down +Z. Its eyes are on the +Y side.
  // Align it to the existing roll rig's +Y travel axis and +Z face.
  const mount=new T.Group();
  mount.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right.clone().negate(),normal,up));
  squid.position.y=-.115;
  mount.add(squid);
  this.squid.add(mount);
  squid.traverse(bone=>{
   if(!(bone instanceof T.Bone))return;
   const match=/^Sqd_(?:arm(\d)_([LR])|leg([ABCD])(\d))$/.exec(bone.name);
   if(!match)return;
   this.tentacles.push(strand(bone,Number(match[1]??match[4])-1,match[2]==='L'||/[AB]/.test(match[3])?1:-1));
  });
 }
 animate(input:RigMotionInput,grips?:ReadonlyArray<{wrist:T.Object3D;palm:T.Object3D}>){
  this.driver.updateWorldMatrix(true,false);
  this.driver.worldToLocal(this.sourceHips.getWorldPosition(position));
  position.sub(this.sourceRest);
  this.hips.position.copy(this.hipRest);
  const parent=this.hips.parent!;
  parent.worldToLocal(this.driver.localToWorld(position));
  parent.worldToLocal(this.driver.localToWorld(axis.set(0,0,0)));
  this.hips.position.add(position.sub(axis));
  for(const {source,target,inverseBind,rest} of this.joints){
   rigRotation(source,this.driver,rotation).multiply(inverseBind).multiply(rest);
   rigRotation(target.parent!,this.driver,this.basis).invert();
   target.quaternion.copy(rotation).premultiply(this.basis);
  }
  for(const [i,arm] of this.arms.entries()){
   const {upper,lower,wrist,side,fingers}=arm;
   const grip=grips?.[i];
   if(grip){
    const shoulder=upper.getWorldPosition(new T.Vector3());
    const elbow=lower.getWorldPosition(new T.Vector3());
    const hand=wrist.getWorldPosition(new T.Vector3());
    const target=grip.wrist.getWorldPosition(new T.Vector3());
    const palm=grip.palm.getWorldPosition(new T.Vector3());
    target.addScaledVector(palm.clone().sub(target).normalize(),-.05);
    const bend=elbow.clone().sub(shoulder);
    const result=solveLimb(shoulder,target,shoulder.distanceTo(elbow),elbow.distanceTo(hand),bend);
    const aim=(bone:T.Bone,child:T.Bone,point:T.Vector3)=>{
     const to=bone.parent!.worldToLocal(point).sub(bone.position).normalize();
     const from=child.position.clone().applyQuaternion(bone.quaternion).normalize();
     bone.quaternion.premultiply(rotation.setFromUnitVectors(from,to));
    };
    aim(upper,lower,result.knee);
    aim(lower,wrist,result.ankle);
    aim(wrist,fingers[3].bone,palm);
   }
   for(const finger of fingers){
    finger.bone.quaternion.copy(finger.rest);
    if(!grip)continue;
    rigRotation(finger.bone.parent!,wrist,this.basis).invert();
    axis.copy(normal).applyQuaternion(this.basis);
    finger.bone.quaternion.premultiply(rotation.setFromAxisAngle(axis,-side*[.42,.74,.64][finger.depth]));
   }
  }
  this.flow(input);
 }
 private readonly basis=new T.Quaternion();
 private flow(input:RigMotionInput){
  const dt=Math.min(.05,input.dt);
  this.age+=dt;
  const speed=Math.min(1,Math.abs(input.vx)/8);
  const acceleration=dt?T.MathUtils.clamp((speed-this.speed)/dt,-6,6):0;
  this.speed=speed;
  const fall=input.grounded?0:T.MathUtils.clamp(-input.vy/9,0,1);
  const lift=input.grounded?0:T.MathUtils.clamp(input.vy/10,0,1);
  for(const part of this.hair){
   const {bone,depth,side,rest}=part;
   const wave=Math.sin(this.age*(5+speed*5)-depth*.85+side*.7);
   const target=(speed*.66+fall*.73+lift*.15+acceleration*.022+wave*(.035+.08*speed))*(1-depth*.17);
   const steps=Math.max(1,Math.ceil(dt*120));
   for(let i=0;i<steps;i++){
    part.velocity+=((target-part.angle)*115-part.velocity*17)*dt/steps;
    part.angle+=part.velocity*dt/steps;
   }
   // Positive rotation about X sends the hanging hair behind the shoulders.
   const parent=bone.parent!;
   rigRotation(parent,this.driver,this.basis).invert();
   axis.copy(right).applyQuaternion(this.basis);
   bone.quaternion.copy(rest).premultiply(rotation.setFromAxisAngle(axis,part.angle*(depth===0?.85:.33)));
  }
 }
}
