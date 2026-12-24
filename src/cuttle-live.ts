import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MToonMaterial} from '@pixiv/three-vrm-materials-mtoon';
import type {CuttleFrame} from './cuttle-atlas.ts';
import {CuttleRigMotion,type RigMotionInput} from './cuttle-rig-motion.ts';

const ranges={idle:[0,10],walk:[10,8],shoot:[18,5],walkshoot:[23,8],jump:[31,6],fall:[37,2],land:[39,3],squid:[42,2],bomb:[44,6]} as const;

const squidAxis=new T.Vector3(0,1,0),screenNormal=new T.Vector3(0,0,1),squidWave=new T.Vector3(1,0,0);
const squidSwim=new T.Quaternion().setFromEuler(new T.Euler(Math.PI*.41,Math.PI*.46,0,'YXZ'));

export class LiveCuttle{
 private readonly mixer:T.AnimationMixer;
 private readonly gun:T.Object3D;
 private readonly bomb:T.Object3D;
 private readonly materials=new Map<T.Material,MToonMaterial>();
 readonly group=new T.Group();
 readonly fluidGroup=new T.Group();
 private readonly squid:T.Object3D|null;
 private readonly rig:CuttleRigMotion;
 private readonly squidBones:{bone:T.Bone;rest:T.Quaternion;depth:number;side:number}[]=[];
 private swimPhase=0;
 private readonly spin=new T.Quaternion();
 private readonly model:T.Group;
 constructor(model:T.Group,clip:T.AnimationClip){
  this.model=model;
  this.squid=model.getObjectByName('Cuttle_Squid_Rig')??null;
  this.gun=model.getObjectByName('Ink_sprayer')??model.getObjectByName('Ink sprayer')!;
  this.bomb=model.getObjectByName('Held_bomb')??model.getObjectByName('Held bomb')!;
  if(!this.gun||!this.bomb)throw new Error('The Cuttle model is missing its weapon rig.');
  model.traverse(object=>{
   if(!(object instanceof T.Mesh))return;
   const convert=(source:T.MeshStandardMaterial)=>{
    let result=this.materials.get(source);
    if(!result){
     const color=source.color.clone().multiplyScalar(.83);
     result=new MToonMaterial({
      color,...(source.map?{map:source.map,shadeMultiplyTexture:source.map}:{}),
      shadeColorFactor:color.clone().multiply(new T.Color(.54,.42,.58)),
      shadingToonyFactor:.89,shadingShiftFactor:-.02,giEqualizationFactor:1,
      side:source.side,alphaTest:source.alphaTest,transparent:source.transparent,toneMapped:true
     });
     this.materials.set(source,result);
    }
    return result;
   };
   object.material=Array.isArray(object.material)?object.material.map(convert):convert(object.material);
   object.frustumCulled=false;
  });
  this.rig=new CuttleRigMotion(model);
  if(this.squid){
   const squidNodes=new Set<string>();
   this.squid.traverse(object=>squidNodes.add(object.name));
   const belongsToSquid=(track:T.KeyframeTrack)=>squidNodes.has(track.name.split('.')[0]);
   const bindPose=new T.AnimationClip('Trailing squid pose',clip.duration,clip.tracks.filter(belongsToSquid));
   const poseMixer=new T.AnimationMixer(model);
   poseMixer.clipAction(bindPose).play();
   poseMixer.setTime(1/24);
   // Capture the posed tail before removing the squid from the human mixer.
   clip.tracks=clip.tracks.filter(track=>!belongsToSquid(track));
   this.fluidGroup.add(this.squid);
   this.squid.traverse(object=>{
    if(!(object instanceof T.Bone))return;
    const match=/^(?:tentacle|leg(?:front|back))([LR])(\d*)/.exec(object.name);
    if(!match||object.name.includes('_end'))return;
    this.squidBones.push({bone:object,rest:object.quaternion.clone(),depth:Number(match[2]||0)%4,side:match[1]==='L'?1:-1});
   });
   this.squid.scale.setScalar(2.62);
   this.fluidGroup.position.z=1.62;
  }
  this.fluidGroup.visible=false;
  this.mixer=new T.AnimationMixer(model);
  const action=this.mixer.clipAction(clip);
  action.setLoop(T.LoopRepeat,Infinity);
  action.play();
  this.mixer.setTime(1/24);
  model.rotation.y=Math.atan2(3.35,2.60);
  model.scale.setScalar(1.09);
  this.group.position.z=1.62;
  this.group.add(model);this.group.visible=false;
 }
 show(frame:CuttleFrame,motion:RigMotionInput){
  if(frame.row==='roll'||(frame.row==='squid'&&frame.index>=2)){this.group.visible=false;return false;}
  const running=motion.grounded&&Math.abs(motion.vx)>.55&&frame.row!=='land'&&frame.row!=='squid';
  const phase=this.rig.advance(motion,running);
  const row=frame.row;
  const [start,length]=ranges[row];
  const stride=row==='walk'||row==='walkshoot';
  const index=stride?phase*length:frame.index;
  this.mixer.setTime((start+Math.min(length-1,index)+1)/24);
  this.rig.apply(motion);
  this.gun.visible=frame.row!=='bomb'&&frame.row!=='squid';
  this.bomb.visible=frame.row==='bomb'&&frame.index<3;
  this.group.visible=true;
  return true;
 }
 showSquid(input:RigMotionInput,progress:number|null,heading:number){
  if(!this.squid)return false;
  this.swimPhase=(this.swimPhase+input.dt*(7+Math.min(9,Math.abs(input.vx))*.42))%(Math.PI*2);
  if(progress===null){
   this.squid.position.set(0,.37+Math.sin(this.swimPhase)*.027,0);
   // Point the mantle toward the side of the screen with the eyes toward the camera.
   this.squid.quaternion.copy(squidSwim).multiply(this.spin.setFromAxisAngle(squidAxis,-.67));
  }else{
   const spin=Math.min(1,progress/.8)*Math.PI*2;
   this.squid.position.set(0,.44,0);
   this.squid.quaternion.setFromAxisAngle(screenNormal,heading-Math.PI/2);
   this.squid.quaternion.multiply(this.spin.setFromAxisAngle(squidAxis,spin-.45));
  }
  const amplitude=progress===null?.14:.058;
  for(const part of this.squidBones){
   part.bone.quaternion.copy(part.rest).multiply(this.spin.setFromAxisAngle(squidWave,
    Math.sin(this.swimPhase-part.depth*.85+part.side*.75)*amplitude));
  }
  this.fluidGroup.visible=true;
  return true;
 }
 dispose(){
  this.mixer.stopAllAction();
  const geometry=new Set<T.BufferGeometry>(),textures=new Set<T.Texture>();
  for(const root of [this.model,this.fluidGroup])root.traverse(object=>{
   if(object instanceof T.Mesh)geometry.add(object.geometry);
  });
  for(const material of this.materials.values()){
   if(material.map)textures.add(material.map);
   material.dispose();
  }
  for(const mesh of geometry)mesh.dispose();
  for(const texture of textures)texture.dispose();
  this.group.removeFromParent();this.fluidGroup.removeFromParent();
 }
}
export async function fetchLiveCuttle(){
 const response=await fetch('/characters/cuttle/cuttle.glb',{cache:'no-cache'});
 if(!response.ok)throw new Error('Could not fetch the Cuttle model ('+response.status+').');
 return loadLiveCuttle(await response.arrayBuffer());
}

export async function loadLiveCuttle(bytes:ArrayBuffer){
 const view=new DataView(bytes);
 if(view.byteLength<20||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2)
  throw new Error('The Cuttle asset is not a glTF 2.0 binary.');
 const length=view.getUint32(12,true);
 if(length>bytes.byteLength-20||view.getUint32(16,true)!==0x4e4f534a)throw new Error('The Cuttle GLB is incomplete.');
 const json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,length)));
 if([...(json.buffers??[]),...(json.images??[])].some(item=>item.uri))
  throw new Error('The Cuttle asset references external resources.');
 const gltf=await new GLTFLoader().parseAsync(bytes,'');
 const duration=Math.max(0,...gltf.animations.map(clip=>clip.duration));
 if(duration<2)throw new Error('The Cuttle asset is missing its gameplay animations.');
 const tracks=gltf.animations.flatMap(clip=>clip.tracks);
 return new LiveCuttle(gltf.scene,new T.AnimationClip('Gameplay poses',duration+1/24,tracks));
}
