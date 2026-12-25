import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {fetchCharacterAsset} from './character-assets';
import type {EnemyKind} from './maps';

const salmonStats={
 smallfry:{speed:4.9,pace:1.65,reach:.64,recovery:.85,damage:12,windup:.23,trail:.28},
 chum:{speed:2.05,pace:.95,reach:1.08,recovery:1.25,damage:20,windup:.40,trail:.36},
 cohock:{speed:1.35,pace:.7,reach:1.5,recovery:1.85,damage:32,windup:.55,trail:.58}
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
 const joints:{bone:T.Object3D;rest:T.Quaternion;role:'right'|'left'|'tail'|'leg'}[]=[];
 const loaded=model.then(source=>{
  const instance=clone(source);
  if(kind==='smallfry')instance.getObjectByName('Enm_CoopWeaponS00__M_CoopWeaponS00')?.removeFromParent();
  // Refresh the skin bind transforms before measuring the cloned mesh.
  instance.updateMatrixWorld(true);
  if(kind==='chum'){
   const original=instance.getObjectByName('Enm_CoopWeapon01__M_CoopWeapon01');
   if(original instanceof T.SkinnedMesh&&original.parent){
    // Bake the pan at rest. Its separate skin otherwise cancels the movement
    // inherited from the hand socket.
    const geometry=original.geometry.clone();
    const position=geometry.getAttribute('position');
    const vertex=new T.Vector3();
    for(let i=0;i<position.count;i++){
     original.getVertexPosition(i,vertex);
     position.setXYZ(i,vertex.x,vertex.y,vertex.z);
    }
    geometry.deleteAttribute('skinIndex');
    geometry.deleteAttribute('skinWeight');
    geometry.computeVertexNormals();
    const pan=new T.Mesh(geometry,original.material);
    pan.name=original.name;
    pan.position.copy(original.position);
    pan.quaternion.copy(original.quaternion);
    pan.scale.copy(original.scale);
    original.parent.add(pan);
    original.removeFromParent();
    instance.updateMatrixWorld(true);
   }
  }
  const bounds=new T.Box3().setFromObject(instance,true);
  const scale=height/(bounds.max.y-bounds.min.y);
  instance.scale.multiplyScalar(scale);
  instance.position.y=-bounds.min.y*scale;
  root.add(instance);
  const bind=(name:string,role:(typeof joints)[number]['role'])=>{
   const bone=instance.getObjectByName(name);
   if(bone)joints.push({bone,rest:bone.quaternion.clone(),role});
  };
  bind('HandR_0','right');
  bind('HandL_0','left');
  bind('Tail','tail');
  bind(kind==='cohock'?'Leg_0':'Leg0','leg');
 });
 return {root,loaded,pose(stride:number,swing:number){
  for(const {bone,rest,role} of joints){
   bone.quaternion.copy(rest);
   if(role==='tail')bone.rotateY(stride*.48);
   else if(role==='leg')bone.rotateX(stride*.32);
   else if(role==='left')bone.rotateX(-stride*.32);
   else{
    bone.rotateX(stride*.32+swing);
    if(kind==='chum'){
     bone.rotateY(-swing*.68);
     bone.rotateZ(swing*.30);
    }
   }
  }
 }};
}
