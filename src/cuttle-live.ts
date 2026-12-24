import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MToonMaterial} from '@pixiv/three-vrm-materials-mtoon';
import type {CuttleFrame} from './cuttle-atlas.ts';

const ranges={idle:[0,10],walk:[10,8],shoot:[18,5],walkshoot:[23,8],jump:[31,6],fall:[37,2],land:[39,3],squid:[42,2],bomb:[44,6]} as const;

export class LiveCuttle{
 private readonly mixer:T.AnimationMixer;
 private readonly gun:T.Object3D;
 private readonly bomb:T.Object3D;
 private readonly materials=new Map<T.Material,MToonMaterial>();
 readonly group=new T.Group();
 constructor(private readonly model:T.Group,clip:T.AnimationClip){
  this.gun=model.getObjectByName('Ink_sprayer')??model.getObjectByName('Ink sprayer')!;
  this.bomb=model.getObjectByName('Held_bomb')??model.getObjectByName('Held bomb')!;
  if(!this.gun||!this.bomb)throw new Error('Choose the Splat-Former Cuttle export.');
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
  this.mixer=new T.AnimationMixer(model);
  const action=this.mixer.clipAction(clip);
  action.setLoop(T.LoopRepeat,Infinity);
  action.play();
  model.rotation.y=Math.atan2(3.35,2.60);
  model.scale.setScalar(1.09);
  this.group.position.z=1.62;
  this.group.add(model);this.group.visible=false;
 }
 show(frame:CuttleFrame){
  if(frame.row==='roll'||(frame.row==='squid'&&frame.index>=2)){this.group.visible=false;return false;}
  const [start,length]=ranges[frame.row];
  this.mixer.setTime((start+Math.min(length-1,frame.index)+1)/24);
  this.gun.visible=frame.row!=='bomb'&&frame.row!=='squid';
  this.bomb.visible=frame.row==='bomb'&&frame.index<3;
  this.group.visible=true;
  return true;
 }
 dispose(){
  this.mixer.stopAllAction();
  const geometry=new Set<T.BufferGeometry>(),textures=new Set<T.Texture>();
  this.model.traverse(object=>{
   if(object instanceof T.Mesh)geometry.add(object.geometry);
  });
  for(const material of this.materials.values()){
   if(material.map)textures.add(material.map);
   material.dispose();
  }
  for(const mesh of geometry)mesh.dispose();
  for(const texture of textures)texture.dispose();
  this.group.removeFromParent();
 }
}
export async function loadLiveCuttle(file:File){
 const bytes=await file.arrayBuffer(),view=new DataView(bytes);
 if(view.byteLength<20||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2)
  throw new Error('Choose the local Cuttle GLB export.');
 const length=view.getUint32(12,true);
 if(length>bytes.byteLength-20||view.getUint32(16,true)!==0x4e4f534a)throw new Error('The Cuttle GLB is incomplete.');
 const json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,length)));
 if([...(json.buffers??[]),...(json.images??[])].some(item=>item.uri))
  throw new Error('Choose the self-contained Cuttle GLB export.');
 const gltf=await new GLTFLoader().parseAsync(bytes,'');
 const duration=Math.max(0,...gltf.animations.map(clip=>clip.duration));
 if(duration<2)throw new Error('The local Cuttle export is missing its gameplay animations.');
 const tracks=gltf.animations.flatMap(clip=>clip.tracks);
 return new LiveCuttle(gltf.scene,new T.AnimationClip('Gameplay poses',duration+1/24,tracks));
}
