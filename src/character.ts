import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils, MToonMaterial, type VRM, type VRMHumanBoneName } from '@pixiv/three-vrm';

export type Motion = 'idle'|'walk'|'run'|'rise'|'fall'|'land';
export type CharacterInput = {dt:number; time:number; vx:number; vy:number; grounded:boolean; facing:number; shooting:boolean; aimX:number; aimY:number; visible:boolean};
type Pose=Partial<Record<VRMHumanBoneName,[number,number,number]>>;
const clamp=T.MathUtils.clamp;
const lerp=T.MathUtils.lerp;
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const q=new T.Quaternion();
const e=new T.Euler();
const up=vec(0,1);
const crouch=(p:Pose,amount:number)=>{p.leftUpperLeg=[amount,0,0];p.rightUpperLeg=[amount,0,0];p.leftLowerLeg=[-amount*1.8,0,0];p.rightLowerLeg=[-amount*1.8,0,0];p.leftFoot=[amount*.8,0,0];p.rightFoot=[amount*.8,0,0];};
// VRM0's original normalized forward direction is -Z. VRM1 uses +Z;
// account for that difference rather than hard-coding signed joint angles.
export function getMotionPose(state:Motion,phase:number,speed:number,land:number):Pose{
 const p:Pose={spine:[0,0,0],chest:[0,0,0],head:[0,0,0],leftUpperLeg:[0,0,0],rightUpperLeg:[0,0,0],leftLowerLeg:[0,0,0],rightLowerLeg:[0,0,0],leftFoot:[0,0,0],rightFoot:[0,0,0],leftUpperArm:[0,0,1.25],rightUpperArm:[0,0,-1.25],leftLowerArm:[0,0,0],rightLowerArm:[0,0,0]};
 const s=Math.sin(phase),c=Math.cos(phase);
 if(state==='walk'||state==='run'){
  const a=state==='run'?.75:.4;
  // Knee flexion only occurs toward the back during swing, never hyperextends.
  p.leftUpperLeg=[s*a,0,0];p.rightUpperLeg=[-s*a,0,0];
  p.leftLowerLeg=[-Math.max(0,-s)*(.5+a),0,0];p.rightLowerLeg=[-Math.max(0,s)*(.5+a),0,0];
  p.leftFoot=[Math.max(0,-s)*.25,0,0];p.rightFoot=[Math.max(0,s)*.25,0,0];
  p.spine=[-speed*.022,.05*c,0];p.head=[speed*.012,0,0];
  p.leftUpperArm=[-s*.5,0,1.2];p.rightUpperArm=[s*.5,0,-1.2];
 } else if(state==='rise'){p.spine=[-.12,0,0];p.leftUpperLeg=[.6,0,0];p.rightUpperLeg=[.25,0,0];p.leftLowerLeg=[-.95,0,0];p.rightLowerLeg=[-.5,0,0];}
 else if(state==='fall'){p.spine=[.12,0,0];p.leftUpperLeg=[.15,0,0];p.rightUpperLeg=[-.25,0,0];p.leftLowerLeg=[-.4,0,0];p.rightLowerLeg=[-.45,0,0];p.leftUpperArm=[0,0,.88];p.rightUpperArm=[0,0,-.88];}
 else if(state==='land'){crouch(p,.6*land);p.spine=[-.35*land,0,0];}
 else {p.spine=[Math.sin(phase)*.018,0,0];}
 return p;
}
export async function loadCharacter(url:string,host:T.Group,weapon:T.Group){
 const loader=new GLTFLoader();loader.register(p=>new VRMLoaderPlugin(p));
 const gltf=await loader.loadAsync(url);const vrm=gltf.userData.vrm as VRM;if(!vrm)throw new Error('Expected a rigged VRM model');
 const oldVersion=vrm.meta.metaVersion==='0'; const direction=oldVersion?1:-1;
 VRMUtils.rotateVRM0(vrm);VRMUtils.removeUnnecessaryVertices(vrm.scene);VRMUtils.combineSkeletons(vrm.scene);
 const pivot=new T.Group();host.add(pivot);pivot.add(vrm.scene);vrm.scene.updateMatrixWorld(true);
 const bounds=new T.Box3().setFromObject(vrm.scene),size=bounds.getSize(vec()),center=bounds.getCenter(vec());
 const scale=1.49/size.y;vrm.scene.scale.setScalar(scale);vrm.scene.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
 vrm.scene.traverse(o=>{if(o instanceof T.Mesh){o.frustumCulled=false;for(const m of Array.isArray(o.material)?o.material:[o.material])if(m instanceof MToonMaterial){m.shadingToonyFactor=.93;m.shadingShiftFactor=-.1;m.outlineColorFactor.set(0x2a2037);m.toneMapped=false;if(m.isOutline)m.outlineWidthFactor=Math.max(m.outlineWidthFactor,.0025);}}});
 const h=vrm.humanoid;let phase=0,wasGrounded=true,landing=0,yaw=Math.PI*.41,shootBlend=0;
 const bones=new Map<VRMHumanBoneName,T.Object3D>();
 for(const name of Object.keys(getMotionPose('idle',0,0,0)) as VRMHumanBoneName[]){const bone=h.getNormalizedBoneNode(name);if(bone)bones.set(name,bone);}
 // Solve the two-joint arm toward the world-space grip with a stable down-facing elbow pole.
 function aimArm(side:'left'|'right',target:T.Vector3,weight:number){
  const upper=h.getNormalizedBoneNode(side==='left'?'leftUpperArm':'rightUpperArm');
  const lower=h.getNormalizedBoneNode(side==='left'?'leftLowerArm':'rightLowerArm');
  const hand=h.getNormalizedBoneNode(side==='left'?'leftHand':'rightHand');if(!upper||!lower||!hand)return;
  const shoulder=upper.getWorldPosition(vec()),elbow=lower.getWorldPosition(vec()),wrist=hand.getWorldPosition(vec());
  const l1=shoulder.distanceTo(elbow),l2=elbow.distanceTo(wrist);const toward=target.clone().sub(shoulder),d=clamp(toward.length(),Math.abs(l1-l2)+.001,l1+l2-.001);toward.normalize();
  const pole=vec(0,-1,.15).addScaledVector(toward,-vec(0,-1,.15).dot(toward)).normalize();
  const along=(l1*l1-l2*l2+d*d)/(2*d);const bend=Math.sqrt(Math.max(0,l1*l1-along*along));
  const elbowTarget=shoulder.clone().addScaledVector(toward,along).addScaledVector(pole,bend);
  const wristTarget=shoulder.clone().addScaledVector(toward,d);
  function rotateBone(b:T.Object3D,from:T.Vector3,to:T.Vector3){
   const world=b.getWorldQuaternion(new T.Quaternion());const delta=new T.Quaternion().setFromUnitVectors(from.normalize(),to.normalize());const parent=b.parent!.getWorldQuaternion(new T.Quaternion()).invert();const local=parent.multiply(delta.multiply(world));b.quaternion.slerp(local,weight);b.updateWorldMatrix(true,true);
  }
  rotateBone(upper,elbow.clone().sub(shoulder),elbowTarget.clone().sub(shoulder));
  const newElbow=lower.getWorldPosition(vec()),newWrist=hand.getWorldPosition(vec());
  rotateBone(lower,newWrist.sub(newElbow),wristTarget.sub(newElbow));
 }
 return {vrm,pivot,update(a:CharacterInput){
  const dt=clamp(a.dt,0,.05);phase+=dt*(a.grounded&&Math.abs(a.vx)>.3?5+Math.abs(a.vx)*1.55:2.7);
  if(a.grounded&&!wasGrounded)landing=1;
  landing=Math.max(0,landing-dt*5);wasGrounded=a.grounded;
  const speed=Math.abs(a.vx);const motion:Motion=!a.grounded?(a.vy>0?'rise':'fall'):landing>.12?'land':speed>3?'run':speed>.25?'walk':'idle';
  const pose=getMotionPose(motion,phase,speed,landing);
  // Retarget the canonical VRM0 motion across the VRM normalized humanoid rig.
  for(const [name,b] of bones){const r=pose[name]??[0,0,0];e.set(r[0]*direction,r[1]*direction,r[2]);q.setFromEuler(e);b.quaternion.slerp(q,1-Math.exp(-dt*19));}
  const moving=motion==='walk'||motion==='run';pivot.position.y=moving?Math.abs(Math.sin(phase))*.038:motion==='land'?-.13*landing:0;
  const desiredYaw=a.facing*Math.PI*.42;
  yaw+=Math.atan2(Math.sin(desiredYaw-yaw),Math.cos(desiredYaw-yaw))*(1-Math.exp(-dt*17));pivot.rotation.y=yaw;
  shootBlend=lerp(shootBlend,a.shooting?1:0,1-Math.exp(-dt*16));
  host.updateWorldMatrix(true,true);
  // Weapon stays aligned with the gameplay aim ray in the XY plane.
  const aim=vec(a.aimX,a.aimY,0);if(aim.lengthSq()<.01)aim.set(a.facing,0,0);aim.normalize();
  weapon.rotation.z=Math.atan2(aim.y,aim.x);weapon.position.set(aim.x*.26,.77+aim.y*.26,.38);weapon.visible=a.visible;
  weapon.updateWorldMatrix(true,true);
  const grip=weapon.localToWorld(vec(-.085,-.075,0));const support=weapon.localToWorld(vec(.105,-.044,0));
  const right=h.getNormalizedBoneNode('rightUpperArm'),left=h.getNormalizedBoneNode('leftUpperArm');
  const near=right&&left&&right.getWorldPosition(vec()).z>left.getWorldPosition(vec()).z?'right':'left';
  // Hold a ready stance even when not firing; recoil is blended rather than snapped.
  if(a.visible){aimArm(near,grip,.92);aimArm(near==='right'?'left':'right',support,.78);}
  weapon.translateX(-.045*shootBlend*(.5+.5*Math.sin(a.time*54)));
  vrm.expressionManager?.setValue('blink',Math.pow(Math.max(0,Math.sin(a.time*1.23-1)),120));
  vrm.update(dt);
 }};
}
