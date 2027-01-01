import * as T from 'three';
import {enemyStats,isSalmon,salmonStats} from './enemy-stats';
import {enemySpriteMaterial} from './combat-art';
import {bossArtStage,enemyVertex} from './enemy-motion';
import {salmonModel} from './salmon-enemy';
import type {ModelLook} from './model-look';
import type {EnemyKind} from './maps';

import {enemyModel,hasEnemyModel,modelLean} from './enemy-model';
export type AnimationState={
 speed?:number;rise?:number;stunned?:boolean;
 time:number;cameraYaw?:number;moving:boolean;aim:number;direction:number;attackTime:number;attackSlot:number;hitTime:number;hp:number;
  deathTime:number;
};
const salmonLean=.95;
/** How far a model turns from the camera to face right or left. Flat pictures do not turn. */
export const leanOf=(kind:EnemyKind)=>hasEnemyModel(kind)?modelLean[kind]:isSalmon(kind)?salmonLean:0;
const loader=new T.TextureLoader();
const frameMaterials=new Map<string,T.MeshBasicMaterial>();
function loadFrame(name:string){
 let material=frameMaterials.get(name);
 if(!material){
  const texture=loader.load('/characters/enemies/animated/'+name+'.png');
  texture.colorSpace=T.SRGBColorSpace;
  material=enemySpriteMaterial(texture,.28);
  frameMaterials.set(name,material);
 }
 return material;
}
function readyFrame(name:string,fallback:T.Material){
 const material=loadFrame(name);
 return material.map?.image?material:fallback;
}

export function createEnemyVisual(kind:EnemyKind,fallback:T.Material,look?:ModelLook){
 const {width,height,hp}=enemyStats[kind];
 if(hasEnemyModel(kind))return enemyModel(kind,height,look);
 if(isSalmon(kind)){
  const {root,loaded,pose}=salmonModel(kind,height,look);
  const standIn=new T.Mesh(new T.SphereGeometry(1,12,8),fallback);
  standIn.scale.set(width*.4,height*.44,width*.3);
  standIn.position.y=height*.44;
  root.add(standIn);
  void loaded.then(()=>{
   standIn.removeFromParent();
   standIn.geometry.dispose();
  }).catch(error=>console.warn('Enemy model unavailable',error));
  root.position.z=1.62;
  let hand:'right'|'left'='right';
  return {body:root,update(state:AnimationState){
   const stride=state.time*(kind==='smallfry'||kind==='goldie'?21:kind==='chum'?13:8);
   const phase=state.attackTime>0?1-state.attackTime/salmonStats[kind].windup:0;
   const recoil=Math.sin(Math.PI*phase);
   const death=state.hp<=0?1-state.deathTime/.55:0;
   const gait=state.moving?Math.sin(stride):Math.sin(state.time*5)*.12;
   const strideSwing=gait*.11;
   root.rotation.y=state.direction*salmonLean+strideSwing;
   const cameraSide=Math.sin((state.cameraYaw??0)-root.rotation.y);
   if(Math.abs(cameraSide)>.04)hand=cameraSide<0?'right':'left';
   // Load the pan behind the fin, drive it forward at the hit frame, then settle.
   const impact=1-.14/salmonStats[kind].windup;
   const load=impact*.57;
   const follow=impact+(1-impact)*.35;
   const attack=kind==='smallfry'||kind==='goldie'?0:
    -.58*T.MathUtils.smoothstep(phase,0,load)
    +1.65*T.MathUtils.smoothstep(phase,load,impact)
    +.17*T.MathUtils.smoothstep(phase,impact,follow)
    -1.24*T.MathUtils.smoothstep(phase,follow,1);
   pose(gait,attack,hand);
   root.rotation.z=state.direction*(strideSwing+recoil*.26+death*.55);
   root.scale.setScalar(1-.4*death);
   root.scale.y*=1-.13*recoil+.018*Math.sin(state.time*6)+(state.hitTime>0?.03*Math.cos(state.hitTime*45):0);
   root.position.y=(state.moving?Math.abs(Math.sin(stride))*.08:0)+(kind==='smallfry'||kind==='goldie'?recoil*.10:0)-death*.21;
  }};
 }
 const geometry=new T.PlaneGeometry(width,height,24,20);
 const body=new T.Mesh(geometry,fallback);
 body.position.set(0,height/2,1.55);
 const base=new Float32Array(geometry.attributes.position.array);
 const deformation=geometry.attributes.position;

 if(kind==='boss')for(let i=1;i<=3;i++)loadFrame('boss-'+i);
 return {
  body,
  update(state:AnimationState){
   const {time,moving,aim,direction,attackTime,attackSlot,hitTime,deathTime}=state;
   const recoil=Math.min(1,attackTime/.20);
   if(kind==='boss'){
    const stage=bossArtStage(state.hp,hp);
    body.material=stage?readyFrame('boss-'+stage,fallback):fallback;
   }
   const dying=state.hp<=0,death=dying?1-Math.max(0,deathTime)/.55:0;
   const pulse=hitTime>0?Math.sin(hitTime*45)*.025:0;
   body.scale.set((direction<0?1:-1)*(1+.035*recoil+pulse)*(1-.35*death), (1-.045*recoil-pulse)*(1-.35*death),1);
   body.position.y=height/2+(kind==='boss'?Math.sin(time*5.2)*.04:0);
   body.position.x=0;
   body.rotation.z=kind==='lobber'?Math.sin(time*4)*.045+recoil*.08:kind==='drone'?Math.sin(time*3)*.04:0;
   body.rotation.z+=death*.42*(direction<0?1:-1);
   body.position.y-=death*.25;
   for(let i=0;i<deformation.count;i++){
    const x=base[i*3]/width,y=base[i*3+1]/height;
    const point=enemyVertex(kind,x,y,time,aim,recoil,attackSlot,moving);
    deformation.setXYZ(i,point.x*width,point.y*height,base[i*3+2]);
   }
   deformation.needsUpdate=true;
   // The vertices move only a few percent beyond the initial geometry.
   geometry.computeBoundingSphere();
  }
 };
}
