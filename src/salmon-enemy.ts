import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {fetchCharacterAsset} from './character-assets';
import type {EnemyKind} from './maps';

const salmonStats={
 smallfry:{speed:3.4,reach:.84,recovery:.85,damage:12,windup:.24,trail:.25},
 chum:{speed:2.2,reach:1.08,recovery:1.25,damage:20,windup:.36,trail:.36},
 cohock:{speed:1.35,reach:1.5,recovery:1.85,damage:32,windup:.55,trail:.58}
};
type SalmonKind=keyof typeof salmonStats;
export function isSalmon(kind:EnemyKind):kind is SalmonKind{
 return Object.hasOwn(salmonStats,kind);
}
export {salmonStats};

const loader=new GLTFLoader();
const models=new Map<SalmonKind,Promise<T.Group>>();
export function salmonModel(kind:SalmonKind,height:number){
 const root=new T.Group();
 let model=models.get(kind);
 if(!model){
  model=fetchCharacterAsset('/characters/enemies/'+kind+'.glb').then(async response=>{
   if(!response.ok)throw new Error('Could not load '+kind);
   return (await loader.parseAsync(await response.arrayBuffer(),'')).scene;
  });
  models.set(kind,model);
  model.catch(()=>models.delete(kind));
 }
 let fin:T.Object3D|undefined;
 const rest=new T.Quaternion();
 const loaded=model.then(source=>{
  const instance=clone(source);
  const bounds=new T.Box3().setFromObject(instance,true);
  const scale=height/(bounds.max.y-bounds.min.y);
  instance.scale.multiplyScalar(scale);
  instance.position.y=-bounds.min.y*scale;
  root.add(instance);
  fin=instance.getObjectByName('HandR_0');
  if(fin)rest.copy(fin.quaternion);
 });
 return {root,loaded,swing(angle:number){
  fin?.quaternion.copy(rest);
  fin?.rotateX(angle);
 }};
}
