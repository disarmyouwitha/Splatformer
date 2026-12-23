import * as T from 'three';

export const ROLL_ATLAS='/characters/friendalias/roll-atlas-v2.png';
const WIDTH=1774, HEIGHT=887;
const frames=[
 [161,106,292,349], [595,104,736,359], [1035,98,1181,355], [1469,105,1615,355],
 [156,547,286,796], [595,549,738,793], [1035,545,1180,800], [1481,549,1625,796]
] as const;

// 8 explicit side/front/rear angles, followed by the original forward-facing
// pose during the descent. All views use a shared scale and center baseline.
export function rollFrame(progress:number){
 return Math.min(8,Math.max(0,Math.floor(progress*10)))%8;
}

let texture:T.Texture|undefined;
export class FriendAliasRoll {
 readonly mesh:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
 private frame=-1;
 get ready(){return !!this.mesh.material.map?.image;}
 constructor(){
  if(!texture){
   texture=new T.TextureLoader().load(ROLL_ATLAS);
   texture.colorSpace=T.SRGBColorSpace;
   texture.minFilter=T.NearestFilter;
   texture.magFilter=T.NearestFilter;
   texture.generateMipmaps=false;
  }
  this.mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
   map:texture,transparent:true,alphaTest:.35,side:T.DoubleSide,depthWrite:false,toneMapped:false
  }));
  this.mesh.visible=false;
 }
 show(progress:number,z=1.27,heading=Math.PI/2){
  if(!this.ready){this.mesh.visible=false;return;}
  const i=rollFrame(progress),[x,y,x2,y2]=frames[i];
  if(i!==this.frame){
   const uv=this.mesh.geometry.attributes.uv as T.BufferAttribute;
   uv.setXY(0,x/WIDTH,1-y/HEIGHT);uv.setXY(1,x2/WIDTH,1-y/HEIGHT);
   uv.setXY(2,x/WIDTH,1-y2/HEIGHT);uv.setXY(3,x2/WIDTH,1-y2/HEIGHT);
   uv.needsUpdate=true;
   this.frame=i;
  }
  const unit=1.12/257;
  this.mesh.scale.set((x2-x)*unit,(y2-y)*unit,1);
  this.mesh.position.set(0,.31,z);
  this.mesh.rotation.z=heading-Math.PI/2;
  this.mesh.visible=true;
 }
}
