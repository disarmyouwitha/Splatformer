import * as T from 'three';
import {atlasRows,type InklingFrame} from './inkling-motion.ts';
export const INKLING_SOURCE='/characters/friendalias/source.png';
const SOURCE_WIDTH=844,SOURCE_HEIGHT=681;
// The original nominal rectangles crop several hair-tip pixels. Give those
// rows just enough headroom while preserving the ground pivot and muzzle.
const topPadding={idle:0,walk:0,shoot:3,walkshoot:4,squid:2,jump:0,fall:2,land:3} as const;
export const INKLING_UNIT=1.49/(46*SOURCE_HEIGHT/673);
/** Render-time chroma key and UV selection only. The artist's source file is not modified. */
let pending:Promise<T.CanvasTexture>|undefined;
function loadAtlas(){
 if(!pending)pending=new Promise((resolve,reject)=>{
  const image=new Image();
  image.onload=()=>{
   const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
   const ctx=canvas.getContext('2d')!;ctx.drawImage(image,0,0);
   const frame=ctx.getImageData(0,0,canvas.width,canvas.height),p=frame.data;
   // Key only the lossless source sheet’s exact cyan background.
   for(let i=0;i<p.length;i+=4){const r=p[i],g=p[i+1],b=p[i+2];if(r===0&&g===174&&b===240)p[i+3]=0;}
   ctx.putImageData(frame,0,0);
   const tex=new T.CanvasTexture(canvas);
   tex.colorSpace=T.SRGBColorSpace;
   tex.magFilter=T.NearestFilter;
   tex.minFilter=T.NearestFilter;
   tex.generateMipmaps=false;
   resolve(tex);
  };image.onerror=()=>reject(new Error('Unable to load FriendAlias atlas'));image.src=INKLING_SOURCE;
 });
 return pending;
}
export class InklingAtlas {
 mesh:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
 ready=false;private key='';private atlas:T.Texture|null=null;
 constructor(){
  this.mesh=new T.Mesh(new T.PlaneGeometry(1,1),
   new T.MeshBasicMaterial({transparent:true,alphaTest:.2,side:T.DoubleSide,depthWrite:false,toneMapped:false}));
  this.mesh.visible=false;
  loadAtlas().then(tex=>{
   this.atlas=tex;
   this.mesh.material.map=tex;
   this.mesh.material.needsUpdate=true;
   this.ready=true;
  }).catch(console.warn);
 }
 show(frame:InklingFrame,unit=INKLING_UNIT,z=1.27){
  const mesh=this.mesh;if(!this.ready||!this.atlas){mesh.visible=false;return;}
  const r=atlasRows[frame.row][frame.index],key=frame.row+frame.index,pad=topPadding[frame.row];
  if(key!==this.key){
   this.key=key;
   const uv=mesh.geometry.attributes.uv as T.BufferAttribute;
   const x=Math.floor(r.x*SOURCE_WIDTH/835)/SOURCE_WIDTH,x2=Math.ceil((r.x+r.w)*SOURCE_WIDTH/835)/SOURCE_WIDTH;
   const y=1-(Math.floor(r.y*SOURCE_HEIGHT/673)-pad)/SOURCE_HEIGHT,y2=1-Math.ceil((r.y+r.h)*SOURCE_HEIGHT/673)/SOURCE_HEIGHT;
   uv.setXY(0,x,y);uv.setXY(1,x2,y);uv.setXY(2,x,y2);uv.setXY(3,x2,y2);uv.needsUpdate=true;
  }
  mesh.scale.set(r.w*unit*SOURCE_WIDTH/835,r.h*unit*SOURCE_HEIGHT/673+pad*unit,1);
  const xOffset=(frame.row==='shoot'||frame.row==='walkshoot')?3*unit:0;
  mesh.position.set(xOffset,(r.baseline-r.y-r.h/2)*unit*SOURCE_HEIGHT/673+pad*unit/2,z);
  mesh.visible=true;
 }
}
