import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {fetchCharacterAsset} from './character-assets';
import type {ModelLook} from './model-look';
import type {EnemyKind} from './maps';

const smallfry={speed:4.9,pace:1.65,reach:.64,recovery:.85,damage:12,windup:.23,trail:.28};
const salmonStats={
 goldie:smallfry,
 smallfry,
 chum:{speed:2.8,pace:1.15,reach:1.08,recovery:1.25,damage:20,windup:.40,trail:.36},
 cohock:{speed:1.35,pace:.7,reach:1.5,recovery:1.85,damage:32,windup:.55,trail:.58}
};
type SalmonKind=keyof typeof salmonStats;
export function isSalmon(kind:EnemyKind):kind is SalmonKind{
 return Object.hasOwn(salmonStats,kind);
}
export {salmonStats};

const loader=new GLTFLoader();
const models=new Map<string,Promise<T.Group>>();
export function loadEnemyModel(kind:string){
 let model=models.get(kind);
 if(!model){
  model=fetchCharacterAsset('/characters/enemies/'+kind+'.glb').then(async response=>{
   if(!response.ok)throw new Error('Could not load '+kind);
   return (await loader.parseAsync(await response.arrayBuffer(),'')).scene;
  });
  models.set(kind,model);
  model.catch(()=>models.delete(kind));
 }
 return model.then(source=>clone(source));
}
export function salmonModel(kind:SalmonKind,height:number,look?:ModelLook){
 const root=new T.Group();
 const joints:{bone:T.Object3D;rest:T.Quaternion;role:'right'|'left'|'tail'|'leg'}[]=[];
 let pans:{right:T.Mesh;left:T.Mesh}|undefined;
 const swingRotation=new T.Quaternion();
 const swingAngles=new T.Euler();
 const loaded=loadEnemyModel(kind).then(instance=>{
  if(kind==='smallfry')instance.getObjectByName('Enm_CoopWeaponS00__M_CoopWeaponS00')?.removeFromParent();
  // Refresh the skin bind transforms before measuring the cloned mesh.
  instance.updateMatrixWorld(true);
  if(kind==='chum'||kind==='cohock'){
   const original=instance.getObjectByName('Enm_CoopWeapon01__M_CoopWeapon01');
   const leftHand=instance.getObjectByName('HandL_2');
   if(original instanceof T.SkinnedMesh&&original.parent&&leftHand){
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
    // Reflect the rest grip across the body and express it in the other
    // hand's space. Both hands can now carry the same rigid accessory.
    const other=pan.clone();
    const mirrored=new T.Matrix4().makeScale(-1,1,1).multiply(original.matrixWorld);
    leftHand.matrixWorld.clone().invert().multiply(mirrored).decompose(other.position,other.quaternion,other.scale);
    other.visible=false;
    leftHand.add(other);
    original.parent.add(pan);
    original.removeFromParent();
    pans={right:pan,left:other};
    instance.updateMatrixWorld(true);
   }
  }
  const bounds=new T.Box3().setFromObject(instance,true);
  const scale=height/(bounds.max.y-bounds.min.y);
  instance.scale.multiplyScalar(scale);
  instance.position.y=-bounds.min.y*scale;
  look?.attach(instance);
  if(kind==='goldie')polishGold(instance);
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
 return {root,loaded,pose(stride:number,swing:number,hand:'left'|'right'){
  if(pans){
   pans.right.visible=hand==='right';
   pans.left.visible=hand==='left';
  }
  for(const {bone,rest,role} of joints){
   bone.quaternion.copy(rest);
   if(role==='tail')bone.rotateY(stride*.48);
   else if(role==='leg')bone.rotateX(stride*.32);
   else{
    bone.rotateX(role==='left'?-stride*.32:stride*.32);
    if(pans&&role===hand){
     const side=role==='right'?1:-1;
     const forward=Math.max(0,swing);
     swingAngles.set(swing*.66-forward*.23,side*(swing*.88+forward*.32),-side*swing*.20);
     bone.quaternion.premultiply(swingRotation.setFromEuler(swingAngles));
    }
   }
  }
 }};
}

// Reflect a bright studio strip and a dark horizon on the gold body.
function polishGold(root:T.Object3D){
 root.traverse(node=>{
  if(!(node instanceof T.Mesh)||!(node.material instanceof T.MeshStandardMaterial))return;
  const mat=node.material.clone();
  mat.color.set(0xffc338);
  mat.metalness=.95;
  mat.roughness=.15;
  const compile=node.material.onBeforeCompile;
  mat.onBeforeCompile=(shader,renderer)=>{
   compile.call(mat,shader,renderer);
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 reflected=reflect(-normalize(vViewPosition),normal);
    float strip=1.-smoothstep(.02,.19,abs(reflected.y-.34));
    float horizon=smoothstep(-.45,-.3,reflected.y);
    float glint=pow(max(0.,dot(reflected,normalize(vec3(-.4,.6,.7)))),18.);
    outgoingLight=outgoingLight*vec3(1.,.8,.3)*(.44+horizon*.66)
     +vec3(1.,.64,.07)*(.16+horizon*.22)+vec3(1.,.94,.66)*(strip+glint);
    #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey=()=> 'goldie-reflections';
  node.material=mat;
 });
}
