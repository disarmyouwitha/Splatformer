import * as T from 'three';
import {CUTTLE_INK,type InkPalette} from './ink-palette.ts';

export class InkTank{
 readonly group=new T.Group();
 private readonly ink:T.Mesh;
 private readonly fill=new T.MeshBasicMaterial({color:CUTTLE_INK.top,toneMapped:false});
 private readonly highlight=new T.MeshBasicMaterial({color:CUTTLE_INK.light,toneMapped:false});
 constructor(){
  const enamel=new T.MeshBasicMaterial({color:'#edd4ea',toneMapped:false});
  const plum=new T.MeshBasicMaterial({color:'#50344e',toneMapped:false});
  const window=new T.MeshBasicMaterial({color:'#843d68',toneMapped:false});
  const capsule=new T.CapsuleGeometry(.087,.21,4,12);
  const cylinder=new T.CylinderGeometry(.092,.092,.055,12);
  const plate=new T.BoxGeometry(1,1,1);
  const add=(geometry:T.BufferGeometry,material:T.Material,x:number,y:number,z:number)=>{
   const part=new T.Mesh(geometry,material);
   part.position.set(x,y,z);
   this.group.add(part);
   return part;
  };
  this.group.name='Rose ink tank';
  add(capsule,plum,0,0,0);
  add(cylinder,enamel,0,.137,0);
  add(cylinder,enamel,0,-.136,0);
  add(cylinder,plum,0,.181,0).scale.set(.58,.76,.58);
  add(plate,enamel,.053,0,.009).scale.set(.109,.20,.092);
  add(plate,window,-.079,0,0).scale.set(.018,.228,.101);
  this.ink=add(plate,this.fill,-.092,0,0);
  this.ink.name='Tank ink level';
  for(const y of [-.079,-.04,0,.04,.079]){
   add(plate,this.highlight,-.101,y,.041).scale.set(.007,.006,.023);
  }
  this.setInk(100);
 }
 setPalette(palette:InkPalette){
  this.fill.color.set(palette.top);
  this.highlight.color.set(palette.light);
 }
 setInk(percent:number){
  const height=.205*T.MathUtils.clamp(percent/100,0,1);
  this.ink.visible=height>.001;
  this.ink.scale.set(.012,height,.088);
  this.ink.position.y=-.1025+height/2;
 }
 dispose(){
  const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();
  this.group.traverse(node=>{
   if(node instanceof T.Mesh){geometries.add(node.geometry);materials.add(node.material);}
  });
  for(const geometry of geometries)geometry.dispose();
  for(const material of materials)material.dispose();
  this.group.removeFromParent();
 }
}

// The supplied reservoir has an Empty morph with a fixed bottom edge.
export function setTankLevel(root:T.Object3D,percent:number){
 const ink=root.getObjectByName('Ink_Back_low__M_Ink');
 if(!(ink instanceof T.Mesh)||!ink.morphTargetInfluences)return;
 ink.morphTargetInfluences[0]=1-T.MathUtils.clamp(percent/100,0,1);
 ink.visible=percent>0;
}
