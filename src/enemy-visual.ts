import * as T from 'three';
import {enemyStats} from './combat-art';
import {bossArtStage,enemyVertex} from './enemy-motion';
import type {EnemyKind} from './maps';

type AnimationState={
 time:number;moving:boolean;aim:number;direction:number;attackTime:number;attackSlot:number;hitTime:number;hp:number;deathTime:number;
};
const loader=new T.TextureLoader();
const frameMaterials=new Map<string,T.MeshBasicMaterial>();
function loadFrame(name:string){
 let material=frameMaterials.get(name);
 if(!material){
  const texture=loader.load('/characters/enemies/animated/'+name+'.png');
  texture.colorSpace=T.SRGBColorSpace;
  material=new T.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.28,depthWrite:false,toneMapped:false});
  frameMaterials.set(name,material);
 }
 return material;
}
function readyFrame(name:string,fallback:T.Material){
 const material=loadFrame(name);
 return material.map?.image?material:fallback;
}

export function createEnemyVisual(kind:EnemyKind,fallback:T.Material){
 const {width,height,hp}=enemyStats[kind];
 const geometry=new T.PlaneGeometry(width,height,24,20);
 const body=new T.Mesh(geometry,fallback);
 body.position.set(0,height/2,1.55);
 const base=new Float32Array(geometry.attributes.position.array);
 const deformation=geometry.attributes.position;
 if(kind==='rival')for(let i=0;i<6;i++)loadFrame('rival-'+i);
 if(kind==='boss')for(let i=1;i<=3;i++)loadFrame('boss-'+i);
 return {
  body,
  update(state:AnimationState){
   const {time,moving,aim,direction,attackTime,attackSlot,hitTime,deathTime}=state;
   const recoil=Math.min(1,attackTime/.20);
   if(kind==='rival'){
    const frame=attackTime>.14?4:attackTime>.045?5:moving?Math.floor(time*9)%3:3;
    body.material=readyFrame('rival-'+frame,fallback);
   }else if(kind==='boss'){
    const stage=bossArtStage(state.hp,hp);
    body.material=stage?readyFrame('boss-'+stage,fallback):fallback;
   }
   const dying=state.hp<=0,death=dying?1-Math.max(0,deathTime)/.55:0;
   const pulse=hitTime>0?Math.sin(hitTime*45)*.025:0;
   body.scale.set((direction<0?1:-1)*(1+.035*recoil+pulse)*(1-.35*death), (1-.045*recoil-pulse)*(1-.35*death),1);
   body.position.y=height/2+(kind==='rival'&&moving?Math.abs(Math.sin(time*9))*.07:kind==='boss'?Math.sin(time*5.2)*.04:0);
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
