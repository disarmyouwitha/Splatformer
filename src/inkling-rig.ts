import * as T from 'three';
import {solveLimb} from './cuttle-gait.ts';
import {MIRE_LOOP} from './weapon-pose.ts';
export type RigMotionInput={overhang?:number;wallNormal?:-1|1;wallPeek?:boolean;wallStruggle?:boolean;dt:number;vx:number;vy:number;
 grounded:boolean;facing:number;stride?:boolean;hostileFooting?:boolean;charge?:number;aimX?:number;aimY?:number;aiming?:boolean;
 shooting?:boolean;recoil?:number;legacyFire?:boolean;landingDistance?:number;weapon?:WeaponPlace;teeter?:Teeter};
/** Losing her balance at an edge: how far into it she is from 0 to 1, whether the drop is in front of her or behind, and the time. */
export type Teeter={weight:number;ahead:boolean;time:number};
/** Where the game holds the weapon: its muzzle from her feet, how far it points up, and how far she is through her stride. */
export type WeaponPlace={x:number;y:number;under:number;pitch:number;stride:number;raised:boolean};

type Strand={bone:T.Bone;rest:T.Quaternion;depth:number;side:number;angle:number;velocity:number};
const up=new T.Vector3(0,1,0);
const right=new T.Vector3(1,0,0);
const normal=new T.Vector3(0,0,1);
const rotation=new T.Quaternion();
const axis=new T.Vector3();
// The runner mirrors its entire hierarchy with scale.x = -1. A reflected
// world matrix cannot be represented by a quaternion. Read just the local
// joint rotations, stopping before the mirrored presentation transform.
export function rigRotation(node:T.Object3D,root:T.Object3D,out:T.Quaternion){
 out.identity();
 for(let part:T.Object3D|null=node;part&&part!==root;part=part.parent){
  out.premultiply(part.quaternion);
 }
 return out;
}

function joint(root:T.Object3D,name:string){
 const bone=root.getObjectByName(name);
 if(!(bone instanceof T.Bone))throw new Error('Missing Inkling joint '+name);
 return bone;
}
function strand(bone:T.Bone,depth:number,side:number):Strand{
 return {bone,rest:bone.quaternion.clone(),depth,side,angle:0,velocity:0};
}


export class InklingRig{
 readonly squid=new T.Group();
 readonly tentacles:Strand[]=[];
 private readonly hair:Strand[]=[];
 private readonly arms:{upper:T.Bone;lower:T.Bone;wrist:T.Bone;side:number;fingers:Strand[]}[]=[];
 private readonly hips:T.Bone;
 private readonly workshop:T.AnimationMixer;
 private activeClip?:T.AnimationClip;
 private runTime=0;
 private throwRotations?:{base:T.Quaternion;raised:T.Quaternion};
 private planted=false;
 private readonly spine:T.Bone;
 private readonly stance:{bone:T.Bone;pose:T.Quaternion}[];
 private readonly holdPoses:{wrist:T.Quaternion;fingers:T.Quaternion[];offset:T.Vector3}[]=[];
 private captureHold(index:number){
  const {wrist,fingers}=this.arms[index];
  const socket=joint(this.girl,'Weapon_R');
  const relative=rigRotation(socket,this.driver,new T.Quaternion()).invert();
  const offset=socket.worldToLocal(wrist.getWorldPosition(new T.Vector3())).multiplyScalar(this.girl.children[0].scale.x);
  return {offset,wrist:relative.multiply(rigRotation(wrist,this.driver,new T.Quaternion())),
   fingers:fingers.map(finger=>finger.bone.quaternion.clone())};
 }
 bindHold(clip:T.AnimationClip){
  this.previewClip(clip,0);
  this.holdPoses.push(this.captureHold(0),this.captureHold(1));
  this.stopClip();
 }
 private readonly legs:{thigh:T.Bone;knee:T.Bone;ankle:T.Bone;side:number}[]=[];
 private readonly head:T.Bone;
 private readonly headPosition=new T.Vector3();
 private readonly headVelocity=new T.Vector3();
 private readonly headRotation=new T.Quaternion();
 private headTurn=0;
 private age=0;
 private speed=0;
 readonly girl:T.Group;
 private readonly driver:T.Group;
 constructor(girl:T.Group,squid:T.Group,driver:T.Group){
  this.girl=girl;
  this.workshop=new T.AnimationMixer(girl);
  this.driver=driver;
  girl.updateMatrixWorld(true);
  this.hips=joint(girl,'Skl_Root');
  this.head=joint(girl,'Head');
  this.spine=joint(girl,'Spine_1');
  this.stance=[this.spine,this.head,joint(girl,'Arm_1_R'),joint(girl,'Arm_2_R')].map(bone=>({bone,pose:bone.quaternion.clone()}));
  for(const side of ['L','R']){
   const fingers:Strand[]=[];
   for(const finger of ['B','C','D','E','A'])for(let depth=0;depth<3;depth++){
    fingers.push(strand(joint(girl,'Finger_'+finger+'_'+(depth+1)+'_'+side),depth,side==='L'?1:-1));
   }
   this.arms.push({upper:joint(girl,'Arm_1_'+side),lower:joint(girl,'Arm_2_'+side),wrist:joint(girl,'Wrist_'+side),side:side==='L'?1:-1,
    fingers});
   this.legs.push({thigh:joint(girl,'Leg_1_'+side),knee:joint(girl,'Leg_2_'+side),
    ankle:joint(girl,'Ankle_'+side),side:side==='L'?1:-1});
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
  this.workshop.setTime(T.MathUtils.euclideanModulo(time,clip.duration));
  if(clip.name==='inkling_idle')this.flow({dt,vx:0,vy:0,facing:1,grounded:true});
 }
 /** `place` moves the weapon to where the game holds it, before the arms reach for it. */
 animate(input:RigMotionInput,grips?:ReadonlyArray<{wrist:T.Object3D;palm:T.Object3D}>,run?:T.AnimationClip,weapon?:T.Object3D,
  blaster=false,place?:()=>void){
  if(run){
   const planted=!!input.hostileFooting&&Math.abs(input.vx)<.08;
   const entering=this.activeClip!==run||this.planted!==planted;
   if(entering){
    this.runTime=0;
    // Restore the authored arm pose when leaving the planted struggle.
    this.stopClip();
   }
   this.planted=planted;
   // Fit the full damage gesture into a four-unit crossing at normal speed.
   const playback=input.hostileFooting ? (planted?1:run.duration/2) : input.vx*input.facing/3.7;
   this.runTime+=input.dt*playback;
   // Keep in step with the game, which bobs the weapon in the same rhythm.
   if(input.weapon)this.runTime=input.weapon.stride*(planted?MIRE_LOOP:run.duration);
   this.previewClip(run,planted?0:this.runTime);
   if(planted){
    // The mixer skips unchanged samples. Always bend from the original pose.
    if(entering){
     this.plantFeet();
     for(const {bone,pose} of this.stance)pose.copy(bone.quaternion);
    }
    this.inkStruggle();
   }
  }else{
   this.stopClip();
  }
  if(!input.grounded&&!run)this.airPose(input);
  if(input.hostileFooting&&run&&grips&&weapon&&!input.shooting&&!input.aiming){
   // The original struggling pose drives the whole body. Mount the weapon
   // at the right hand's authored socket and leave both arms untouched.
   const socket=joint(this.girl,'Weapon_R');
   const parent=weapon.parent!;
   weapon.quaternion.copy(rigRotation(parent,this.driver,this.basis).invert())
    .multiply(rigRotation(socket,this.driver,rotation));
   const target=parent.worldToLocal(socket.getWorldPosition(new T.Vector3()));
   const offset=weapon.worldToLocal(grips[1].palm.getWorldPosition(new T.Vector3()));
   weapon.position.copy(target).sub(offset.applyQuaternion(weapon.quaternion));
   if(this.planted)this.flow(input);
   else this.age=0; // Re-sample head motion after authored playback.
   return;
  }
  // The wrist joints in the weapon-hold clip are expressed relative to
  // Weapon_R. Use both authored hand poses on the Tentatek at its native size.
  const holdAt=(i:number)=>blaster&&!(input.legacyFire&&i===1)?this.holdPoses[i]:undefined;
  const wristTarget=(i:number,wrist:T.Object3D)=>{
   const hold=holdAt(i);
   return hold&&weapon?weapon.localToWorld(hold.offset.clone()):wrist.getWorldPosition(new T.Vector3());
  };
  if(grips&&weapon){
   // Follow the animated shoulder line, including the forward lean in runhold_shtr.dmx.
   const local=(node:T.Object3D)=>this.driver.worldToLocal(node.getWorldPosition(new T.Vector3()));
   const center=local(this.arms[0].upper).lerp(local(this.arms[1].upper),.5);
   const anchor=local(weapon);
   if(run&&!input.shooting&&!input.aiming)weapon.rotation.x=.18;
   const pitch=weapon.rotation.x;
   const lift=Math.max(0,-Math.sin(pitch));
   const base=center.clone().add(new T.Vector3(-.025,(run?-.42:-.35)+.075*lift,(run ? .33:.28)+.22*lift));
   // Local -X points toward her right shoulder and the camera in either facing.
   const clearance=1-T.MathUtils.smoothstep(Math.abs(pitch),.25,.75);
   base.x-=(run ? .215 : .17)*clearance;
   if(input.grounded&&!run&&!input.legacyFire)base.z-=.024*(input.recoil??0);
   anchor.lerp(base,run ? .95:.87);
   weapon.position.copy(weapon.parent!.worldToLocal(this.driver.localToWorld(anchor.clone())));
   for(let pass=0;pass<8;pass++){
    let adjusted=false;
    for(const [i,{upper,lower,wrist}] of this.arms.entries()){
     const delta=local(upper).sub(this.driver.worldToLocal(wristTarget(i,grips[i].wrist)));
     const reach=(lower.position.length()+wrist.position.length())*this.girl.children[0].scale.x-.012;
     if(delta.lengthSq()<=reach*reach)continue;
     anchor.addScaledVector(delta,1-reach/delta.length());
     adjusted=true;
     weapon.position.copy(weapon.parent!.worldToLocal(this.driver.localToWorld(anchor.clone())));
    }
    if(!adjusted)break;
   }
   place?.();
  }
  for(const [i,arm] of this.arms.entries()){
   const {upper,lower,wrist,side,fingers}=arm;
   const grip=grips?.[i];
   if(run&&!grip)continue;
   if(grip){
    const shoulder=upper.getWorldPosition(new T.Vector3());
    const elbow=lower.getWorldPosition(new T.Vector3());
    const hand=wrist.getWorldPosition(new T.Vector3());
    const target=wristTarget(i,grip.wrist);
    const palm=grip.palm.getWorldPosition(new T.Vector3());
    const bend=new T.Vector3(side*.5,-1,-.45);
    // During a stride the shifted wrist can line up with the idle bend
    // direction. Keep the elbow on the outside of that line as she runs.
    if(run&&side<0&&weapon){
     const down=T.MathUtils.smoothstep(weapon.rotation.x,.55,.84);
     bend.set(-1,-.25-.4*down,-.28+.28*down);
    }
    bend.transformDirection(this.driver.matrixWorld);
    const result=solveLimb(shoulder,target,shoulder.distanceTo(elbow),elbow.distanceTo(hand),bend);
    const aim=(bone:T.Bone,child:T.Bone,point:T.Vector3)=>{
     const to=bone.parent!.worldToLocal(point).sub(bone.position).normalize();
     const from=child.position.clone().applyQuaternion(bone.quaternion).normalize();
     bone.quaternion.premultiply(rotation.setFromUnitVectors(from,to));
    };
    aim(upper,lower,result.knee);
    aim(lower,wrist,result.ankle);
    const hold=holdAt(i);
    if(hold&&weapon){
     // The DMX weapon joint follows the trigger hand. Preserve the other
     // hand's rotation relative to that joint, including its palm-up roll.
     const basis=rigRotation(wrist.parent!,this.driver,this.basis).invert();
     wrist.quaternion.copy(basis).multiply(weapon.quaternion).multiply(hold.wrist);
     fingers.forEach((finger,index)=>finger.bone.quaternion.copy(hold.fingers[index]));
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
  if(input.teeter?.weight)this.flail(input.teeter);
  this.flow(input);
 }
 /** One arm windmills and a leg kicks out while her body folds the other way. */
 private flail({weight,ahead,time}:Teeter){
  const beat=time*9,way=ahead?1:-1;
  const swing=(bone:T.Bone,angle:number)=>{
   const local=rigRotation(bone.parent!,this.driver,this.basis).invert();
   bone.quaternion.premultiply(rotation.setFromAxisAngle(axis.copy(right).applyQuaternion(local),angle*weight));
  };
  swing(this.head,-way*.18+.12*Math.sin(beat));
  const leg=this.legs[ahead?0:1];
  swing(leg.thigh,-way*(.55+.2*Math.sin(beat)));
  swing(leg.knee,.5+.25*Math.cos(beat));
  // The hand goes round in a circle beside her shoulder.
  const {upper,lower,wrist}=this.arms[0];
  const at=(bone:T.Object3D)=>this.driver.worldToLocal(bone.getWorldPosition(new T.Vector3()));
  const shoulder=at(upper),elbow=at(lower),hand=at(wrist),near=shoulder.distanceTo(elbow),far=elbow.distanceTo(hand);
  const goal=shoulder.clone().add(new T.Vector3(.35,Math.sin(beat),way*Math.cos(beat)).normalize().multiplyScalar((near+far)*.93));
  const pose=solveLimb(shoulder,goal,near,far,new T.Vector3(1,-.2,-.3));
  for(const [bone,child,end] of [[upper,lower,pose.knee],[lower,wrist,pose.ankle]] as const){
   const to=bone.parent!.worldToLocal(this.driver.localToWorld(end.clone())).sub(bone.position).normalize();
   const from=child.position.clone().applyQuaternion(bone.quaternion).normalize();
   rotation.setFromUnitVectors(from,to);
   bone.quaternion.slerp(rotation.clone().multiply(bone.quaternion),weight);
   bone.updateWorldMatrix(false,true);
  }
 }
 resetBombPose(){
  this.throwRotations=undefined;
 }
 // Keep the gun cradled in the left hand and the bomb in the raised right.
 bombPose(index:number,gun:T.Object3D,support:T.Object3D,bomb:T.Object3D,blend:number,blaster:boolean){
  const left=this.arms[0],rightArm=this.arms[1];
  const local=(obj:T.Object3D)=>this.driver.worldToLocal(obj.getWorldPosition(new T.Vector3()));
  const shoulder=local(rightArm.upper);
  const release=T.MathUtils.smoothstep(index,2,3);
  const recover=T.MathUtils.smoothstep(index,3,5);
  const windup=.72+.28*T.MathUtils.smoothstep(index,0,2);
  const target=shoulder.clone().add(new T.Vector3(-.15,.31*windup,-.085)
   .lerp(new T.Vector3(-.09,.12,.32),release));
  target.lerp(shoulder.clone().add(new T.Vector3(-.12,-.18,.21)),recover);
  // Place the support grip under the left arm with the muzzle pointing back.
  const carryRotation=new T.Quaternion().setFromEuler(new T.Euler(.51,Math.PI-.21,-.14));
  const gripOffset=gun.worldToLocal(support.getWorldPosition(new T.Vector3()));
  const carryGrip=local(left.upper).add(new T.Vector3(.105,-.24,.067));
  const carryOrigin=carryGrip.sub(gripOffset.applyQuaternion(carryRotation));
  gun.position.lerp(carryOrigin,blend);
  const turn=new T.Quaternion().setFromEuler(new T.Euler(.25,Math.PI/2-.21,-.07));
  if(blend<.5)gun.quaternion.slerp(turn,blend*2);
  else gun.quaternion.copy(turn).slerp(carryRotation,blend*2-1);
  const aim=(arm:typeof left,goal:T.Vector3,pole:T.Vector3,weight:number)=>{
   const upper=local(arm.upper),lower=local(arm.lower),wrist=local(arm.wrist);
   const pose=solveLimb(upper,goal,upper.distanceTo(lower),lower.distanceTo(wrist),pole);
   for(const [bone,child,end] of [[arm.upper,arm.lower,pose.knee],[arm.lower,arm.wrist,pose.ankle]] as const){
    const to=bone.parent!.worldToLocal(this.driver.localToWorld(end)).sub(bone.position).normalize();
    const from=child.position.clone().applyQuaternion(bone.quaternion).normalize();
    rotation.setFromUnitVectors(from,to);
    bone.quaternion.slerp(rotation.multiply(bone.quaternion),weight);
   }
  };
  const supportWrist=rigRotation(left.wrist,this.driver,new T.Quaternion());
  const throwWrist=rigRotation(rightArm.wrist,this.driver,new T.Quaternion());
  aim(left,local(support),new T.Vector3(.65,-1,-.4),blend);
  aim(rightArm,target,new T.Vector3(-1,-.35,-.55),blend);
  const carryHold=blaster?this.holdPoses[0]:undefined;
  if(carryHold)supportWrist.slerp(carryRotation.clone().multiply(carryHold.wrist),blend);
  left.wrist.quaternion.copy(rigRotation(left.wrist.parent!,this.driver,this.basis).invert().multiply(supportWrist));

  // The fingers point along -X. Keep the wrist aligned with the forearm
  // and build its roll from a fixed sideways axis through the whole throw.
  const fingers=local(rightArm.lower).sub(local(rightArm.wrist)).normalize();
  const palmSide=new T.Vector3().crossVectors(right,fingers).normalize();
  const knuckles=new T.Vector3().crossVectors(fingers,palmSide);
  const raisedWrist=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(fingers,palmSide,knuckles));
  // Roll the thumb toward the head for the windup, then open the hand forward.
  raisedWrist.multiply(rotation.setFromAxisAngle(right,-Math.PI/2*(1-.55*release)));
  // Keep the same quaternion signs while recovering. Picking the shortest
  // rotation each frame can suddenly reverse the wrist near a half-turn.
  const previous=this.throwRotations;
  const align=(q:T.Quaternion,reference:T.Quaternion)=>{
   if(q.dot(reference)<0)q.set(-q.x,-q.y,-q.z,-q.w);
  };
  if(previous)align(throwWrist,previous.base);
  align(raisedWrist,previous?.raised??throwWrist);
  this.throwRotations={base:throwWrist.clone(),raised:raisedWrist};
  const mix=T.MathUtils.lerp;
  throwWrist.set(mix(throwWrist.x,raisedWrist.x,blend),mix(throwWrist.y,raisedWrist.y,blend),
   mix(throwWrist.z,raisedWrist.z,blend),mix(throwWrist.w,raisedWrist.w,blend)).normalize();
  rightArm.wrist.quaternion.copy(rigRotation(rightArm.wrist.parent!,this.driver,this.basis).invert().multiply(throwWrist));
  bomb.position.copy(local(rightArm.wrist)).add(new T.Vector3(-.048,-.038,0).applyQuaternion(throwWrist));
  bomb.quaternion.setFromAxisAngle(up,.14);
  for(const finger of rightArm.fingers){
   const thumb=finger.bone.name.startsWith('Finger_A_');
   const curl=thumb?-.26:.32+.32*(1-release);
   finger.bone.quaternion.slerp(finger.rest.clone().multiply(rotation.setFromAxisAngle(normal,curl)),blend);
  }
 }

 // Adjust the planted pose once, preserving sole height and shoe orientation.
 // Walking always samples the untouched workshop clip.
 private plantFeet(){
  const local=(bone:T.Bone)=>this.driver.worldToLocal(bone.getWorldPosition(new T.Vector3()));
  const feet=this.legs.map(({ankle})=>local(ankle));
  const inward=feet[1].clone().sub(feet[0]).multiplyScalar(.09);
  inward.y=0;
  for(const [i,{thigh,knee,ankle,side}] of this.legs.entries()){
   const hip=local(thigh),shin=local(knee),foot=feet[i];
   const sole=rigRotation(ankle,this.driver,new T.Quaternion());
   const target=foot.clone().addScaledVector(inward,side);
   const pose=solveLimb(hip,target,hip.distanceTo(shin),shin.distanceTo(foot),shin.sub(hip));
   const aim=(bone:T.Bone,child:T.Bone,to:T.Vector3)=>{
    const direction=bone.parent!.worldToLocal(this.driver.localToWorld(to)).sub(bone.position).normalize();
    const from=child.position.clone().applyQuaternion(bone.quaternion).normalize();
    bone.quaternion.premultiply(rotation.setFromUnitVectors(from,direction));
   };
   aim(thigh,knee,pose.knee);
   aim(knee,ankle,pose.ankle);
   rigRotation(ankle.parent!,this.driver,this.basis).invert();
   ankle.quaternion.copy(this.basis).multiply(sole);
  }
 }
 // Keep the stance from the opening frame fixed while the shoulders and
 // head alternate between folding over the gun and pulling back for air.
 private inkStruggle(){
  const beat=this.runTime*Math.PI*2/1.55;
  const bend=.5-.5*Math.cos(beat);
  const twist=Math.sin(beat);
  for(const {bone,pose} of this.stance)bone.quaternion.copy(pose);
  this.spine.quaternion.premultiply(rotation.setFromAxisAngle(right,.63*bend-.33));
  this.spine.rotateX(.085*twist);
  this.head.rotateZ(.34*bend-.15);
  // Raise the forearm across the chest, carrying the weapon with the wrist.
  const {upper,lower}=this.arms[1];
  for(const [bone,angle] of [[upper,-.30],[lower,-.69-.08*bend+.08*twist]] as const){
   const localAxis=rigRotation(bone.parent!,this.driver,this.basis).invert();
   bone.quaternion.premultiply(rotation.setFromAxisAngle(axis.copy(right).applyQuaternion(localAxis),angle));
   if(bone===upper)bone.quaternion.premultiply(rotation.setFromAxisAngle(axis.copy(normal).applyQuaternion(localAxis),.46));
  }
 }
 private airPose(input:RigMotionInput){
  const {vx,vy,landingDistance}=input;
  const stride=input.stride?1:T.MathUtils.smoothstep(Math.abs(vx),.5,5.5);
  const rise=T.MathUtils.smoothstep(vy,0,8);
  const fall=T.MathUtils.smoothstep(-vy,0,8);
  const brace=1-T.MathUtils.smoothstep(landingDistance??Infinity,.04,.62);
  const lean=(.035+.47*stride)*(1-.25*fall)+.16*brace;
  this.hips.quaternion.setFromAxisAngle(right,lean);
  const torso=joint(this.girl,'Spine_1');
  torso.quaternion.set(.5,.5,.5,.5).premultiply(rotation.setFromAxisAngle(right,.12*stride-.05*rise));
  this.head.quaternion.setFromAxisAngle(normal,-lean*.67+.1*rise-.08*fall);
  for(const {thigh,knee,ankle,side} of this.legs){
   const lead=side===1;
   const upright=lead?.17+.07*rise:.06+.06*fall;
   const reach=lead?1.22+.13*rise-.24*fall:-.69-.13*rise+.22*fall;
   const hip=T.MathUtils.lerp(upright,reach,stride);
   const bend=T.MathUtils.lerp(lead?.69:.94,lead?.43:1.14,stride);
   const flex=T.MathUtils.lerp(hip,lead?.63:.29,brace);
   const tuck=T.MathUtils.lerp(bend,lead?.85:.92,brace);
   thigh.quaternion.setFromAxisAngle(normal,(lead?0:Math.PI)+flex+lean);
   knee.quaternion.setFromAxisAngle(normal,-tuck);
   ankle.quaternion.setFromAxisAngle(normal,Math.PI/2+T.MathUtils.lerp(-.23,lead?-.32:.47,stride)*(1-brace));
  }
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
  const previousSpeed=this.headVelocity.z;
  this.headVelocity.lerp(measured,1-Math.exp(-dt*12));
  const headPose=rigRotation(this.head,this.driver,new T.Quaternion());
  const delta=headPose.clone().multiply(this.headRotation.clone().invert());
  const turn=dt&&this.age>dt?2*delta.x*Math.sign(delta.w)/dt:0;
  this.headRotation.copy(headPose);
  this.headTurn=T.MathUtils.lerp(this.headTurn,turn,1-Math.exp(-dt*9));
  const sway=T.MathUtils.clamp(this.headVelocity.z*1.25+this.headTurn*.13,-.34,.34);
  const speed=Math.min(1,Math.abs(input.vx)/8);
  const acceleration=dt?T.MathUtils.clamp((speed-this.speed)/dt,-6,6):0;
  this.speed=speed;
  const fall=input.grounded?0:T.MathUtils.clamp(-input.vy/9,0,1);
  const lift=input.grounded?0:T.MathUtils.clamp(input.vy/10,0,1);
  // A hanging strand lags the accelerating head. Each successive joint
  // responds to the parent joint's velocity, with softer tips and drag.
  const headAccel=dt?T.MathUtils.clamp((this.headVelocity.z-previousSpeed)/dt,-8,8):0;
  const bias=speed*.66+fall*.73+lift*.15+acceleration*.022+sway;
  const steps=Math.max(1,Math.ceil(dt*120));
  const h=dt/steps;
  for(let i=0;i<steps;i++){
   let parentVelocity=0;
   for(const part of this.hair){
    const {depth}=part;
    if(depth===0)parentVelocity=0;
    const target=bias*(1-depth*.17);
    const stiffness=96-depth*15;
    const drag=1.7*Math.sqrt(stiffness);
    const inertia=depth===0?headAccel*1.6:parentVelocity*4;
    part.velocity+=((target-part.angle)*stiffness-part.velocity*drag+inertia)*h;
    part.angle+=part.velocity*h;
    parentVelocity=part.velocity;
   }
  }
  for(const {bone,depth,rest,angle} of this.hair){
   // Positive rotation about X sends the hanging hair behind the shoulders.
   const parent=bone.parent!;
   rigRotation(parent,this.driver,this.basis).invert();
   axis.copy(right).applyQuaternion(this.basis);
   bone.quaternion.copy(rest).premultiply(rotation.setFromAxisAngle(axis,angle*(depth===0?.92:.42)));
  }
 }
}
