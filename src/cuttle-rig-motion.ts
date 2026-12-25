import * as T from 'three';
import type {CuttleFrame} from './cuttle-live.ts';
import {runFoot,runPelvis,solveKnee,solveLimb} from './cuttle-gait.ts';

export type RigMotionInput={dt:number;vx:number;vy:number;grounded:boolean;facing:number;stride?:boolean;hostileFooting?:boolean;charge?:number;aimX?:number;aimY?:number;aiming?:boolean;shooting?:boolean;recoil?:number;legacyFire?:boolean;landingDistance?:number};
type Leg={upper:T.Bone;shin:T.Bone;foot:T.Bone;ankleRest:T.Vector3;footRest:T.Quaternion};
type Arm={upper:T.Bone;lower:T.Bone;hand:T.Bone;finger:T.Bone;pole:T.Vector3};
type PoseTransform={position:T.Vector3;rotation:T.Quaternion};
type PoseJoint={node:T.Object3D;sample:PoseTransform;previous:PoseTransform;from:PoseTransform};
const transform=():PoseTransform=>({position:new T.Vector3(),rotation:new T.Quaternion()});
type Secondary={bone:T.Bone;kind:'lobe'|'hair'|'bow'|'skirt';depth:number;side:number;panel:number;angle:number;velocity:number};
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
 private readonly spine:T.Bone;
 private readonly chest:T.Bone;
 private readonly head:T.Bone;
 private readonly cloth:Secondary[]=[];
 private readonly animatedJoints:PoseJoint[];
 private previousVx=0;
 private previousVy=0;
 private runningWeight=0;
 private phase=0;
 private sprint=0;
 private age=0;
 constructor(model:T.Group,gun:T.Object3D){
  this.rig=model.getObjectByName('Armature')!;
  this.hips=model.getObjectByName('Hips') as T.Bone;
  if(!this.rig||!this.hips)throw new Error('The Cuttle model is missing the humanoid rig.');
  this.spine=model.getObjectByName('Spine') as T.Bone;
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
   const kind=match[1].startsWith('skirt')?'skirt':match[1]==='ribbonhip'?'bow':match[1]==='tentacle'?'lobe':'hair';
   const parent=object.parent&&accessoryBones.get(object.parent);
   const depth=parent?.kind===kind?parent.depth+1:0;
   const panel=match[1]==='skirtfront'?1:match[1]==='skirtback'?-1:0;
   const side=match[2]==='L'?1:match[2]==='R'?-1:0;
   const part:Secondary={bone:object,kind,depth,panel,side,angle:0,velocity:0};
   this.cloth.push(part);
   accessoryBones.set(object,part);
  });
  this.animatedJoints=[
   this.rig,this.hips,this.spine,this.chest,this.head,gun,
   ...this.legs.flatMap(({upper,shin,foot})=>[upper,shin,foot]),
   ...this.arms.flatMap(({upper,lower,hand})=>[upper,lower,hand]),
   ...this.cloth.map(({bone})=>bone)
  ].map(node=>({node,sample:transform(),previous:transform(),from:transform()}));
 }
 advance(input:RigMotionInput,running:boolean){
  const dt=clamp(input.dt,0,.06),speed=Math.abs(input.vx);
  this.age+=dt;
  this.sprint=lerp(this.sprint,T.MathUtils.smoothstep(speed,3.2,5.8),1-Math.exp(-12*dt));
  this.runningWeight=lerp(this.runningWeight,running?1:0,1-Math.exp(-24*dt));
  if(running)this.phase=(this.phase+dt*lerp(1.65,3.7,clamp(speed/9,0,1)))%1;
  return this.phase;
 }
 restorePose(){
  // AnimationMixer skips identical samples. Put back the sampled pose before
  // applying any new procedural offsets so those offsets never accumulate.
  for(const {node,sample} of this.animatedJoints){
   node.position.copy(sample.position);
   node.quaternion.copy(sample.rotation);
  }
 }
 capturePose(){
  for(const {node,sample} of this.animatedJoints){
   sample.position.copy(node.position);
   sample.rotation.copy(node.quaternion);
  }
 }
 blendPose(weight:number,begin:boolean){
  for(const {node,sample,previous,from} of this.animatedJoints){
   if(begin){
    from.position.copy(previous.position);
    from.rotation.copy(previous.rotation);
   }
   if(weight<1){
    node.position.lerpVectors(from.position,sample.position,weight);
    node.quaternion.slerpQuaternions(from.rotation,sample.rotation,weight);
   }
   previous.position.copy(node.position);
   previous.rotation.copy(node.quaternion);
  }
 }
 apply(input:RigMotionInput,row:CuttleFrame['row'],gun:T.Object3D){
  const dt=clamp(input.dt,0,.06);
  const speed=Math.abs(input.vx);
  if(row==='squid')this.morphLegPose();
  else if(input.grounded&&row!=='land'&&this.runningWeight>.015)this.legPose(speed);
  if((row==='idle'||row==='shoot')&&input.grounded)this.plantedPose(gun,row==='shoot'?input:undefined);
  else if(row==='walk'||row==='walkshoot'){
   const twist=Math.sin(this.phase*2*Math.PI);
   this.spine.rotateX(.43*this.sprint);
   this.chest.rotateX(.09*this.sprint);
   this.chest.rotateY(twist*(.14+.17*this.sprint));
   this.head.rotateZ(twist*(-.07-.05*this.sprint));
   this.head.rotateX(-.27*this.sprint);
   gun.position.x+=twist*(.016+.023*this.sprint);
   gun.position.y+=Math.cos(this.phase*4*Math.PI)*.034*this.sprint;
   const recoil=clamp(input.recoil??0,0,1);
   if(row==='walkshoot'){
    this.chest.rotateX(-.15*recoil);
    gun.position.z-=.065*recoil;
   }
  }
  const velocity=input.vx*input.facing;
  const forwardAcceleration=dt>0?clamp((velocity-this.previousVx)/dt,-75,75):0;
  const upwardAcceleration=dt>0?clamp((input.vy-this.previousVy)/dt,-80,80):0;
  this.previousVx=velocity;this.previousVy=input.vy;
  const thighAngle=this.legs.map(({upper,shin})=>{
   const leg=armaturePoint(this.rig,shin).sub(armaturePoint(this.rig,upper));
   return Math.atan2(leg.z,Math.max(.06,-leg.y));
  });
  const frontLift=Math.max(...thighAngle);
  const backLift=-Math.min(...thighAngle);
  const fall=input.grounded?0:clamp(-input.vy/9,-.43,1);
  const wind=clamp(velocity/10,-1,1);
  for(const part of this.cloth){
   const {bone,kind,depth,side,panel}=part;
   const lobe=kind==='lobe';
   const airflow=lobe?[1.16,.79,.49,.24][Math.min(3,depth)]:kind==='skirt'?.44:kind==='bow'?.51:.56;
   const travel=kind==='skirt'?.05:.12;
   const target=fall*(lobe?airflow:airflow/(1+depth*1.8))
    +(wind*travel-upwardAcceleration*.0013+forwardAcceleration*.0009)/(1+depth*1.8)
    +Math.sin(this.age*(lobe?8.2:kind==='skirt'?6.1:5.3)+side*1.28-depth*.86)*(.033+Math.abs(fall)*(lobe?.091:.042));
   const limit=lobe?[1.23,.84,.54,.28][Math.min(3,depth)]:(kind==='hair'?.47:kind==='bow'?.40:.33)/(1+depth*1.8);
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
   let flare=side*(lobe?Math.max(0,part.angle)*.35:Math.max(0,fall)*(isSkirt?.085:.040)/(1+depth*2));
   const parent=parentInRig(this.rig,bone).invert();
   if(isSkirt&&depth===0){
    const thigh=thighAngle[side===1?0:1];
    if(panel){
     // Keep the front and back panels outside the active leg's arc. The
     // authored pose may already provide some of the needed clearance.
     axis.set(0,1,0).applyQuaternion(bone.quaternion).applyQuaternion(parent.clone().invert());
     const current=Math.atan2(axis.z,Math.max(.06,-axis.y));
     // The center pleat follows the highest thigh. Share some of its lift
     // with the neighboring pleats so the fabric between them stays clear.
     const peak=panel===1?frontLift:backLift;
     const swing=Math.max(0,(side?lerp(thigh*panel,peak,.42):peak)-.1);
     const required=Math.min(1.76,.42+swing*1.14)*T.MathUtils.smoothstep(swing,0,.18);
     const clearance=clamp(required-panel*current,0,1.7);
     angle=panel*Math.min(lift*panel,-clearance);
    }else{
     // Side chains share a name, but their roots sit at the front,
     // middle and back of the hip. Only lift the leading edge with the knee.
     const forward=bone.position.z>.02;
     const rear=bone.position.z<-.02;
     const swing=forward?Math.max(0,thigh):rear?Math.min(0,thigh):thigh*.25;
     angle-=swing*(forward?1.35:.55);
     if(forward)angle-=T.MathUtils.smoothstep(thigh,.45,1.3)*.33;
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
 grip(weapon:T.Object3D,markers:ReadonlyArray<{wrist:T.Object3D;palm:T.Object3D}>,reachLimit=false){
  if(reachLimit){
   // Keep the authored dip of the barrel, but bring the whole weapon back
   // inside both arms' reach before solving the wrist and elbow joints.
   const center=new T.Vector3(),wrist=new T.Vector3(),offset=new T.Vector3();
   for(let pass=0;pass<3;pass++){
    let adjusted=false;
    for(const [i,{upper,lower,hand}] of this.arms.entries()){
     this.rig.worldToLocal(upper.getWorldPosition(center));
     this.rig.worldToLocal(markers[i].wrist.getWorldPosition(wrist));
     const reach=lower.position.length()+hand.position.length()-.008;
     offset.subVectors(center,wrist);
     const distance=offset.length();
     if(distance<=reach)continue;
     this.rig.worldToLocal(weapon.getWorldPosition(wrist));
     wrist.addScaledVector(offset,1-reach/distance);
     weapon.parent!.worldToLocal(this.rig.localToWorld(wrist));
     weapon.position.copy(wrist);
     adjusted=true;
    }
    if(!adjusted)break;
   }
  }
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
 private plantedPose(gun:T.Object3D,firing?:RigMotionInput){
  const cycle=this.age*3.1;
  const sway=.72*Math.sin(cycle)+.28*Math.sin(cycle*2-.45);
  const plant=.5+.5*Math.sin(cycle-.6);
  const raw=clamp(firing?.recoil??0,0,1);
  const steady=firing&&!firing.legacyFire;
  const kick=(steady?1:.5)*raw**1.6;
  const follow=.5*Math.sin((1-raw)*Math.PI*2)*raw;
  const drop=steady ? .057+.009*plant+.017*kick : .030+.033*plant+(firing ? .037:0)+.048*kick;
  const anchors=this.legs.map(({foot},index)=>{
   const target=armaturePoint(this.rig,foot);
   target.x+=index===0?(firing ? .063:.045):(firing?-.060:-.040);
   target.z=index===0?(firing ? .185:.168):(firing?-.195:-.168);
   return target;
  });
  this.hips.position.x+=(steady ? .013:.051)*sway;
  this.hips.position.y-=drop;
  this.hips.position.z+=steady ? .005*sway-.004*kick : .024*sway-.048*kick;
  this.spine.rotateZ((steady ? .018:.11)*sway);
  this.spine.rotateX(steady ? .18+.01*Math.sin(cycle-.6)-.012*kick : .105+.052*Math.sin(cycle-.6)+(firing ? .16:0)-.24*kick);
  this.chest.rotateY((steady?-.035:-.22)*sway);
  this.chest.rotateX(steady ? -.012*kick+.008*follow : -.12*kick+.045*follow);
  this.head.rotateY((steady ? .018:.17)*Math.sin(cycle-.75));
  this.head.rotateZ((steady?-.018:-.12)*sway);
  this.head.rotateX((steady ? .009:.095)*kick);
  gun.position.x+=.048*sway;
  gun.position.y+=-drop*.66+.038*kick;
  gun.position.z+=steady ? .008*follow-.038*kick : .022*follow-.095*kick;
  gun.rotateX(.13*Math.sin(cycle-.65));
  for(const [i,{upper,shin,foot,footRest}] of this.legs.entries()){
   const hip=armaturePoint(this.rig,upper);
   const {knee,ankle}=solveKnee(hip,anchors[i],shin.position.length(),foot.position.length());
   aimBone(this.rig,upper,shin,knee);
   aimBone(this.rig,shin,foot,ankle);
   foot.quaternion.copy(parentInRig(this.rig,foot).invert().multiply(footRest));
  }
 }
 private morphLegPose(){
  // Blend the stance at the hips, then solve the knees in the same forward
  // plane as the run cycle. Slerping two leg poses can otherwise flip a knee.
  for(const {upper,shin,foot} of this.legs){
   const hip=armaturePoint(this.rig,upper);
   const target=armaturePoint(this.rig,foot);
   const shoe=parentInRig(this.rig,foot).clone().multiply(foot.quaternion);
   const {knee,ankle}=solveKnee(hip,target,shin.position.length(),foot.position.length());
   aimBone(this.rig,upper,shin,knee);
   aimBone(this.rig,shin,foot,ankle);
   foot.quaternion.copy(parentInRig(this.rig,foot).invert().multiply(shoe));
  }
 }
 private legPose(speed:number){
  const weight=this.runningWeight;
  this.hips.position.y=lerp(this.hips.position.y,runPelvis(this.phase,speed,this.sprint),weight);
  this.hips.updateWorldMatrix(true,true);
  for(const [i,leg] of this.legs.entries()){
   const {upper,shin,foot,ankleRest,footRest}=leg;
   const sample=runFoot(this.phase+i*.5,speed,this.sprint);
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
