import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {fetchCharacterAsset} from './character-assets';
import {NativeInklingMotion,loadNativePoses,poseRanges} from './inkling-native';
import {InklingRig,rigRotation} from './inkling-rig';
import {loadWorkshopClip} from './inkling-workshop';
import type {AnimationState} from './enemy-visual';

async function scene(name:string){
 const response=await fetchCharacterAsset('/characters/inkling/'+name+'.glb');
 if(!response.ok)throw new Error('Could not load '+name);
 return (await new GLTFLoader().parseAsync(await response.arrayBuffer(),'')).scene;
}

// The pose driver needs only the joint hierarchy, with the same rest transforms
// as the playable character. Reuse one source for all the rivals in a level.
async function loadDriver(){
 const [girl,weapon,blaster,poses,run]=await Promise.all([
  scene('Inkling-Girl'),scene('Inkling-Weapons'),scene('Tentatek'),loadNativePoses(),loadWorkshopClip('runhold_shtr')
 ]);
 for(const root of [girl,weapon]){
  const surfaces:T.Mesh[]=[];
  root.traverse(node=>{if(node instanceof T.Mesh)surfaces.push(node);});
  for(const mesh of surfaces)mesh.removeFromParent();
 }
 return {girl,weapon,blaster,poses,run};
}
let source:ReturnType<typeof loadDriver>|undefined;
const names=[
 ['Spine_1','spine1'],['Spine_2','spine2'],['Spine_3','chest'],['Neck','neck'],['Head','head'],
 ['Waist','hip']
];
for(const side of ['L','R']){
 for(const [from,to] of [['Clavicle','shoulder'],['Arm_1','arm1'],['Arm_2','arm2'],['Wrist','hand'],
  ['Leg_1','leg1'],['Leg_2','leg2'],['Ankle','foot'],['Toe','toe']]){
  names.push([from+'_'+side,to+'_'+side]);
 }
}

export async function bindRivalMotion(model:T.Object3D){
 const data=await(source??=loadDriver().catch(error=>{source=undefined;throw error;}));
 const driver=data.weapon.clone(),girl=data.girl.clone(),gun=data.blaster.clone();
 const rig=new InklingRig(girl,new T.Group(),driver);
 driver.add(girl);
 const mount=driver.getObjectByName('Ink_sprayer')!;
 // Keep the grip markers on the driver while the visible weapon follows the retargeted wrist.
 const proxy=data.blaster.clone();
 mount.add(proxy);
 gun.traverse(node=>{
  if(node instanceof T.Mesh&&node.material instanceof T.MeshStandardMaterial){
   node.material=node.material.clone();
   if(node.name.includes('Bottle'))node.material.color.set(0xb632ff);
  }
 });
 const grips=['Support','Trigger'].map(name=>({
  wrist:proxy.getObjectByName(name+'Wrist')!,palm:proxy.getObjectByName(name+'Palm')!
 }));
 const native=new NativeInklingMotion(driver,data.poses);
 const anchor=new T.Group();
 anchor.add(model);
 anchor.updateMatrixWorld(true);
 driver.updateMatrixWorld(true);
 // The rigs' local axes differ. Transfer the world-space change from bind
 // pose, in parent-first order, keeping the Octoling's own joint lengths.
 const links=names.map(([from,to])=>{
  const src=girl.getObjectByName(from),dest=model.getObjectByName(to);
  if(!src||!dest?.parent)throw new Error('Missing rival joint '+from+' / '+to);
  const correction=src.getWorldQuaternion(new T.Quaternion()).invert().multiply(dest.getWorldQuaternion(new T.Quaternion()));
  return {src,dest,correction};
 });
 const hips=girl.getObjectByName('Skl_Root')!,target=model.getObjectByName('joint_root')!;
 const rest=hips.position.clone(),origin=target.position.clone();
 const ratio=target.position.y/rest.y;
 const wrist=model.getObjectByName('hand_R')!,driverHand=girl.getObjectByName('Wrist_R')!;
 const q=new T.Quaternion(),basis=new T.Quaternion(),offset=new T.Vector3();
 const qPos=new T.Vector3();
 const gunScale=model.scale.x*model.children[0].scale.x*ratio;
 anchor.add(gun);
 gun.scale.setScalar(gunScale);

 rig.bindHold(data.run);
 let last=-1;
 function pose(state:AnimationState){
  const dt=last<0?0:Math.min(.06,Math.max(0,state.time-last));
  last=state.time;
  const speed=state.speed??(state.moving?3.7:0);
  const running=Math.abs(speed)>2.1,shooting=state.attackTime>0;
  const input={dt,vx:speed,vy:0,facing:1,grounded:true,shooting,recoil:state.attackTime/.24};
  const phase=native.advance(input,state.moving);
  const row=state.moving?(shooting?'walkshoot':'walk'):shooting?'shoot':'idle';
  const [start,count]=poseRanges[row];
  const index=start+(state.moving?Math.min(count-1,phase*count):0);
  if(!running)rig.stopClip();
  native.apply(row,index,input,1,false,running);
  if(shooting)mount.rotation.x=-state.aim;
  rig.animate(input,grips,running?data.run:undefined,mount,true);
  driver.updateMatrixWorld(true);
  target.position.copy(hips.position).sub(rest).multiplyScalar(ratio).add(origin);
  target.quaternion.copy(hips.quaternion);
  target.updateWorldMatrix(true,false);
  for(const {src,dest,correction} of links){
   src.getWorldQuaternion(q).multiply(correction);
   rigRotation(dest.parent!,anchor,basis).invert();
   dest.quaternion.copy(basis).multiply(q);
  }
  gun.quaternion.copy(mount.getWorldQuaternion(q));
  mount.getWorldPosition(offset).sub(driverHand.getWorldPosition(qPos)).multiplyScalar(gunScale);
  gun.position.copy(anchor.worldToLocal(wrist.getWorldPosition(qPos))).add(offset);
 }
 return {anchor,pose};
}
