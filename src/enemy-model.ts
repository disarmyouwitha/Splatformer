import * as T from 'three';
import {bindRivalMotion} from './rival-motion';
import {loadEnemyModel} from './salmon-enemy';
import type {ModelLook} from './model-look';
import type {AnimationState} from './enemy-visual';
import {MAWS_RADIUS,MAWS_WINDUP} from './enemy-tactics';

export type ModelEnemy='rival'|'sentry'|'maws'|'scrapper';
export function hasEnemyModel(kind:string):kind is ModelEnemy{
 return kind==='rival'||kind==='sentry'||kind==='maws'||kind==='scrapper';
}
/** How far each turns from the camera to face right or left. A Maws looks the same from every side. */
export const modelLean:Record<ModelEnemy,number>={rival:1.1,sentry:1.1,maws:0,scrapper:1.28};
function fit(model:T.Object3D,height:number){
 model.updateMatrixWorld(true);
 const bounds=new T.Box3().setFromObject(model,true);
 const scale=height/(bounds.max.y-bounds.min.y);
 model.scale.multiplyScalar(scale);
 model.position.y=-bounds.min.y*scale;
}
export function goldenEgg(look:ModelLook){
 const root=new T.Group();
 void loadEnemyModel('egg').then(model=>{
  fit(model,.72);
  model.traverse(node=>{
   if(node instanceof T.Mesh&&node.material instanceof T.MeshStandardMaterial&&node.name.includes('Drop')){
    node.material=node.material.clone();
    node.material.color.set(0xffb11f);
    node.material.emissive.set(0xff7800);
    node.material.emissiveIntensity=.52;
   }
  });
  look.attach(model);
  root.add(model);
 }).catch(console.warn);
 return root;
}
export function enemyModel(kind:ModelEnemy,height:number,look?:ModelLook){
 const body=new T.Group(),pivot=new T.Group(),lure=new T.Group();
 body.position.z=1.65;
 body.add(pivot);

 let rival:Awaited<ReturnType<typeof bindRivalMotion>>|undefined;
 const joints=new Map<string,{bone:T.Object3D;rest:T.Quaternion;axis:T.Vector3}>();
 const ring=new T.Mesh(new T.RingGeometry(.85,1,64),new T.MeshBasicMaterial({
  color:0xff3039,transparent:true,opacity:.85,side:T.DoubleSide,depthWrite:false,toneMapped:false
 }));
 if(kind==='maws'){
  body.add(lure,ring);
  // Keep the full bite width readable from the orthographic game camera.
  ring.position.y=.14;
  ring.position.z=.62;
  ring.material.depthTest=false;
  ring.renderOrder=5;
  void loadEnemyModel('lure').then(model=>{
   model.rotation.x=-Math.PI/2;
   fit(model,.68);
   look?.attach(model);
   lure.add(model);
  }).catch(console.warn);
 }
 void loadEnemyModel(kind).then(async model=>{
  fit(model,height);
  if(kind==='rival'){
   rival=await bindRivalMotion(model);
   pivot.add(rival.anchor);
  }else{
   pivot.add(model);
   pivot.updateMatrixWorld(true);
   model.traverse(bone=>{
    if(!(bone instanceof T.Bone)||!bone.parent)return;
    const axis=new T.Vector3(1,0,0).applyQuaternion(bone.parent.getWorldQuaternion(new T.Quaternion()).invert());
    joints.set(bone.name,{bone,rest:bone.quaternion.clone(),axis});
   });
  }
  look?.attach(pivot);
 }).catch(console.warn);
 const rotation=new T.Quaternion();
 function turn(name:string,angle:number){
  const joint=joints.get(name);
  if(joint)joint.bone.quaternion.copy(joint.rest).premultiply(rotation.setFromAxisAngle(joint.axis,angle));
 }
 return {body,update(state:AnimationState){
  const {direction,time,aim,attackTime,moving,hitTime,hp,deathTime}=state;
  const gait=moving?Math.sin(time*11):0;
  const kick=Math.min(1,attackTime*5);
  pivot.rotation.y=direction*modelLean[kind];
  pivot.rotation.z=direction*(hitTime*.5+(hp<=0?.55-deathTime:0));
  pivot.position.y=Math.abs(gait)*.04;
  if(kind==='rival'){
   pivot.position.y=0;
   rival?.pose(state);
  }else if(kind==='sentry'){
   turn('gun',-aim);
   turn('barrel1',kick*.04);
  }else if(kind==='maws'){
   const rise=state.rise??0;
   pivot.visible=rise>0||hp<=0;
   pivot.position.y=(rise-1)*height;
   pivot.rotation.y=0;
   pivot.rotation.x=-.72;
   turn('JoeDown_1',rise*.65);
   turn('JoeUp',-rise*.55);
   lure.visible=!pivot.visible;
   lure.rotation.z=Math.sin(time*5)*.16;
   ring.visible=attackTime>0&&hp>0;
   ring.scale.set(MAWS_RADIUS,MAWS_RADIUS*.23,1);
   ring.material.opacity=.75+.25*Math.sin(time*(16+12*(1-attackTime/MAWS_WINDUP)));
  }else{
   turn('RollF',time*(moving?8:0));
   pivot.rotation.z+=state.stunned?Math.sin(time*28)*.08:0;
  }
 }};
}
