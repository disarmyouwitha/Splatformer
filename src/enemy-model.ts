import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {fetchCharacterAsset} from './character-assets';
import {loadEnemyModel} from './salmon-enemy';
import type {ModelLook} from './model-look';
import type {AnimationState} from './enemy-visual';
import {MAWS_RADIUS,MAWS_WINDUP} from './enemy-tactics';

export type ModelEnemy='rival'|'sentry'|'maws'|'scrapper';
export function hasEnemyModel(kind:string):kind is ModelEnemy{
 return kind==='rival'||kind==='sentry'||kind==='maws'||kind==='scrapper';
}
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
let blaster:Promise<T.Group>|undefined;
function weapon(){
 return blaster??=fetchCharacterAsset('/characters/inkling/Tentatek.glb').then(async r=>
  (await new GLTFLoader().parseAsync(await r.arrayBuffer(),'')).scene);
}

export function enemyModel(kind:ModelEnemy,height:number,look?:ModelLook){
 const body=new T.Group(),pivot=new T.Group(),lure=new T.Group();
 body.position.z=1.65;
 body.add(pivot);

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
  pivot.add(model);
  pivot.updateMatrixWorld(true);
  model.traverse(bone=>{
   if(!(bone instanceof T.Bone)||!bone.parent)return;
   const axis=new T.Vector3(1,0,0).applyQuaternion(bone.parent.getWorldQuaternion(new T.Quaternion()).invert());
   joints.set(bone.name,{bone,rest:bone.quaternion.clone(),axis});
  });
  if(kind==='rival'){
   // Aim each arm segment in the character's space before binding the gun.
   function point(name:string,next:string,goal:T.Vector3){
    const bone=model.getObjectByName(name),end=model.getObjectByName(next);
    if(!bone?.parent||!end)return;
    const base=bone.getWorldPosition(new T.Vector3());
    const current=end.getWorldPosition(new T.Vector3()).sub(base).normalize();
    const target=pivot.localToWorld(goal).sub(base).normalize();
    const local=bone.parent.getWorldQuaternion(new T.Quaternion()).invert();
    bone.quaternion.premultiply(new T.Quaternion().setFromUnitVectors(current.applyQuaternion(local),target.applyQuaternion(local)));
   }
   for(const side of ['L','R']){
    const sign=side==='L'?1:-1;
    point('arm1_'+side,'arm2_'+side,new T.Vector3(sign*.24,.88,.25));
    point('arm2_'+side,'hand_'+side,new T.Vector3(sign*.07,1.01,side==='L'?.54:.34));
   }
   const gun=(await weapon()).clone();
   const hand=model.getObjectByName('hand_R');

   gun.scale.setScalar(1.05);
   gun.position.set(-.022,1.05,.36);
   gun.traverse(node=>{
    if(node instanceof T.Mesh&&node.material instanceof T.MeshStandardMaterial){
     node.material=node.material.clone();
     if(node.name.includes('Bottle'))node.material.color.set(0xb632ff);
    }
   });
   pivot.add(gun);
   if(hand){
    gun.position.copy(pivot.worldToLocal(hand.getWorldPosition(new T.Vector3())));
    gun.position.add(new T.Vector3(.04,.02,.055));
    hand.attach(gun);
   }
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
  pivot.rotation.y=direction*(kind==='scrapper'?1.28:1.1);
  pivot.rotation.z=direction*(hitTime*.5+(hp<=0?.55-deathTime:0));
  pivot.position.y=Math.abs(gait)*.04;
  if(kind==='rival'){
   for(const side of ['L','R']){
    const step=gait*(side==='L'?1:-1);
    turn('leg1_'+side,step*.52);
    turn('leg2_'+side,Math.max(0,-step)*.65);
   }
   turn('chest',-.12+kick*.12-aim*.58);
   turn('head',-aim*.4);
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
