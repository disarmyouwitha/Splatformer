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
 private readonly workshop:T.AnimationMixer;
 private activeClip?:T.AnimationClip;
 private runTime=0;
 private supportPose?:{wrist:T.Quaternion;fingers:T.Quaternion[]};
 private captureSupport(){
  const {wrist,fingers}=this.arms[0];
  const anchor=joint(this.girl,'Weapon_R');
  const relative=rigRotation(anchor,this.driver,new T.Quaternion()).invert();
  return {wrist:relative.multiply(rigRotation(wrist,this.driver,new T.Quaternion())),
   fingers:fingers.map(finger=>finger.bone.quaternion.clone())};
 }
 bindHold(clip:T.AnimationClip){
  this.previewClip(clip,0);
  this.supportPose=this.captureSupport();
  this.stopClip();
 }
 private readonly head:T.Bone;
 private readonly headPosition=new T.Vector3();
 private readonly headVelocity=new T.Vector3();
 private age=0;
 private speed=0;
 readonly girl:T.Group;
 private readonly driver:T.Group;
 constructor(girl:T.Group,squid:T.Group,driver:T.Group){
  this.girl=girl;
  this.workshop=new T.AnimationMixer(girl);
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
  this.head=joint(girl,'Head');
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
   for(const finger of ['B','C','D','E','A'])for(let depth=0;depth<3;depth++){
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
 stopClip(){
  if(!this.activeClip)return;
  this.workshop.stopAllAction();
  this.workshop.uncacheClip(this.activeClip);
  this.activeClip=undefined;
 }
 previewClip(clip:T.AnimationClip,time:number,dt=0){
  if(this.activeClip!==clip){
   this.stopClip();
   this.workshop.clipAction(clip).play();
   this.activeClip=clip;
  }
  this.workshop.setTime(time%clip.duration);
  if(clip.name==='inkling_idle')this.flow({dt,vx:0,vy:0,facing:1,grounded:true});
 }
 animate(input:RigMotionInput,grips?:ReadonlyArray<{wrist:T.Object3D;palm:T.Object3D}>,run?:T.AnimationClip,weapon?:T.Object3D,blaster=false){
  if(run){
   if(this.activeClip!==run)this.runTime=0;
   this.runTime+=input.dt*Math.abs(input.vx)/(input.hostileFooting?3.2:3.7);
   this.previewClip(run,this.runTime);
  }else{
   this.stopClip();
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
  }
  const support=blaster&&this.supportPose?(run&&!input.hostileFooting?this.captureSupport():this.supportPose):undefined;
  if(grips&&weapon){
   // Follow the animated shoulder line, including the forward lean in runhold_shtr.dmx.
   const local=(node:T.Object3D)=>this.driver.worldToLocal(node.getWorldPosition(new T.Vector3()));
   const center=local(this.arms[0].upper).lerp(local(this.arms[1].upper),.5);
   const anchor=local(weapon);
   const pitch=weapon.rotation.x;
   const lift=Math.max(0,-Math.sin(pitch));
   const base=center.add(new T.Vector3(-.025,-.35+.075*lift,.28+.22*lift));
   anchor.lerp(base,run?.95:.87);
   weapon.position.copy(weapon.parent!.worldToLocal(this.driver.localToWorld(anchor.clone())));
   for(let pass=0;pass<8;pass++){
    let adjusted=false;
    for(const [i,{upper,lower,wrist}] of this.arms.entries()){
     const delta=local(upper).sub(local(grips[i].wrist));
     const reach=(lower.position.length()+wrist.position.length())*this.girl.children[0].scale.x-.012;
     const excess=delta.length()-reach;
     if(excess<=0)continue;
     adjusted=true;
     anchor.addScaledVector(delta.normalize(),excess);
     weapon.position.copy(weapon.parent!.worldToLocal(this.driver.localToWorld(anchor.clone())));
    }
    if(!adjusted)break;
   }
  }
  for(const [i,arm] of this.arms.entries()){
   const {upper,lower,wrist,side,fingers}=arm;
   const grip=grips?.[i];
   if(run&&!grip)continue;
   if(grip){
    const shoulder=upper.getWorldPosition(new T.Vector3());
    const elbow=lower.getWorldPosition(new T.Vector3());
    const hand=wrist.getWorldPosition(new T.Vector3());
    const target=grip.wrist.getWorldPosition(new T.Vector3());
    const palm=grip.palm.getWorldPosition(new T.Vector3());
    const bend=new T.Vector3(side*.5,-1,-.45);
    bend.transformDirection(this.driver.matrixWorld);
    const result=solveLimb(shoulder,target,shoulder.distanceTo(elbow),elbow.distanceTo(hand),bend);
    const aim=(bone:T.Bone,child:T.Bone,point:T.Vector3)=>{
     const to=bone.parent!.worldToLocal(point).sub(bone.position).normalize();
     const from=child.position.clone().applyQuaternion(bone.quaternion).normalize();
     bone.quaternion.premultiply(rotation.setFromUnitVectors(from,to));
    };
    aim(upper,lower,result.knee);
    aim(lower,wrist,result.ankle);
    if(i===0&&support&&weapon){
     // The DMX weapon joint follows the trigger hand. Preserve the other
     // hand's rotation relative to that joint, including its palm-up roll.
     const basis=rigRotation(wrist.parent!,this.driver,this.basis).invert();
     wrist.quaternion.copy(basis).multiply(weapon.quaternion).multiply(support.wrist);
     fingers.forEach((finger,index)=>finger.bone.quaternion.copy(support.fingers[index]));
     continue;
    }
    // Match the knuckles to the grip and turn the fingers toward the handle.
    wrist.parent!.updateWorldMatrix(true,false);
    const inverse=wrist.parent!.matrixWorld.clone().invert();
    const localX=palm.sub(target).transformDirection(inverse).multiplyScalar(side);
    const localZ=right.clone().transformDirection(grip.palm.matrixWorld).transformDirection(inverse).multiplyScalar(side);
    const localY=new T.Vector3().crossVectors(localZ,localX).normalize();
    localZ.crossVectors(localX,localY);
    wrist.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(localX,localY,localZ));
   }
   for(const finger of fingers){
    finger.bone.quaternion.copy(finger.rest);
    if(!grip)continue;
    if(finger.bone.name.startsWith('Finger_A_')){
     finger.bone.rotateZ(side*[.55,.68,.6][finger.depth]);
    }else finger.bone.rotateZ(-side*[.37,.95,.8][finger.depth]);
   }
  }
  this.flow(input);
 }
 private readonly basis=new T.Quaternion();
 private flow(input:RigMotionInput){
  const dt=Math.min(.05,input.dt);
  this.age+=dt;
  // Measure motion in the character's own space so camera movement and
  // left/right mirroring never kick the strands. Each segment lags the last.
  const head=this.driver.worldToLocal(this.head.getWorldPosition(new T.Vector3()));
  const measured=dt&&this.age>dt?head.clone().sub(this.headPosition).divideScalar(dt):new T.Vector3();
  this.headPosition.copy(head);
  this.headVelocity.lerp(measured,1-Math.exp(-dt*12));
  const sway=T.MathUtils.clamp(this.headVelocity.z*.75,-.23,.23);
  const speed=Math.min(1,Math.abs(input.vx)/8);
  const acceleration=dt?T.MathUtils.clamp((speed-this.speed)/dt,-6,6):0;
  this.speed=speed;
  const fall=input.grounded?0:T.MathUtils.clamp(-input.vy/9,0,1);
  const lift=input.grounded?0:T.MathUtils.clamp(input.vy/10,0,1);
  for(const part of this.hair){
   const {bone,depth,side,rest}=part;
   const wave=Math.sin(this.age*(3.2+speed*6)-depth*.85+side*.7);
   const target=(speed*.66+fall*.73+lift*.15+acceleration*.022+sway+wave*(.055+.08*speed))*(1-depth*.17);
   const steps=Math.max(1,Math.ceil(dt*120));
   const stiffness=115-depth*16;
   for(let i=0;i<steps;i++){
    part.velocity+=((target-part.angle)*stiffness-part.velocity*(17-depth*1.5))*dt/steps;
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
