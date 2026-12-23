import * as T from 'three';
import {atlasRows,type InklingFrame} from './inkling-motion.ts';
export const INKLING_SOURCE='/characters/friendalias/source.png';
const SOURCE_WIDTH=844,SOURCE_HEIGHT=681;
export const INKLING_UNIT=1.49/(46*SOURCE_HEIGHT/673);
/** Render-time chroma key and UV selection only. The artist's source file is not modified. */
let pending:Promise<T.CanvasTexture>|undefined;
let bodyTexture:Promise<T.CanvasTexture>|undefined;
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
   const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.magFilter=T.NearestFilter;tex.minFilter=T.NearestFilter;tex.generateMipmaps=false;
   resolve(tex);
  };image.onerror=()=>reject(new Error('Unable to load FriendAlias atlas'));image.src=INKLING_SOURCE;
 });
 return pending;
}
// The original is retained in full. A second render texture hides the baked
// weapons on runner poses so the independently rotated item can be layered on.
function loadRunnerAtlas(){
 if(!bodyTexture)bodyTexture=loadAtlas().then(original=>{
  const source=original.image as HTMLCanvasElement;
  const canvas=document.createElement('canvas');canvas.width=source.width;canvas.height=source.height;
  const ctx=canvas.getContext('2d')!;ctx.drawImage(source,0,0);
  for(const row of ['idle','walk','shoot','walkshoot','jump','fall','land'] as const){
   for(const [index,r] of atlasRows[row].entries()){
    const x=Math.floor(r.x*SOURCE_WIDTH/835),y=Math.floor(r.y*SOURCE_HEIGHT/673);
    const w=Math.ceil((r.x+r.w)*SOURCE_WIDTH/835)-x,h=Math.ceil((r.y+r.h)*SOURCE_HEIGHT/673)-y;
    const data=ctx.getImageData(x,y,w,h);
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
     const u=i/w,v=j/h;
     const horizontal=row==='shoot'||row==='walkshoot';
     const mask=row==='idle'?u>.47&&v>.40&&v<.66||u>.57&&v>=.66&&v<.76
      :row==='walk'?u>.53&&v>.32&&v<.64
      :horizontal
      ?u>.63&&v>.15&&v<.29||u>.54&&v>=.29&&v<.61||u>.76&&v>.10&&v<.62
      :row==='jump'
       ?index<4?u>.53&&v>.53&&v<.88:u>.55&&v>.18&&v<.56
       :row==='fall'?u>.57&&v>.19&&v<.55:u>.54&&v>.47&&v<.82;
     if(mask)data.data[(j*w+i)*4+3]=0;
    }
    ctx.putImageData(data,x,y);
   }
  }
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.magFilter=T.NearestFilter;tex.minFilter=T.NearestFilter;tex.generateMipmaps=false;
  return tex;
 });
 return bodyTexture;
}
export function runnerFrame(frame:InklingFrame):InklingFrame{
 if(frame.row==='squid')return {row:'idle',index:0};
 if(frame.row==='shoot'&&frame.index===0)return {row:'shoot',index:1};
 return frame;
}
export function pixelWeaponAnchor(frame:InklingFrame,facing:number){
 const f=runnerFrame(frame),r=atlasRows[f.row][f.index],unit=INKLING_UNIT;
 const horizontal=f.row==='shoot'||f.row==='walkshoot';
 const u=horizontal?.48:.47;
 const v=f.row==='idle'?.59:f.row==='walk'?.53:horizontal?.51:f.row==='jump'?(f.index<4?.58:.44):f.row==='fall'?.48:.61;
 return {x:facing*((u-.5)*r.w*unit*SOURCE_WIDTH/835+(horizontal?3*unit:0)),y:(r.baseline-r.y-v*r.h)*unit*SOURCE_HEIGHT/673};
}

export class InklingAtlas {
 mesh:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
 ready=false;private key='';private atlas:T.Texture|null=null;
 constructor(runner=false){
  this.mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({transparent:true,alphaTest:.2,side:T.DoubleSide,depthWrite:false,toneMapped:false}));
  this.mesh.visible=false;
  (runner?loadRunnerAtlas():loadAtlas()).then(tex=>{this.atlas=tex;this.mesh.material.map=tex;this.mesh.material.needsUpdate=true;this.ready=true;}).catch(console.warn);
 }
 show(frame:InklingFrame,unit=INKLING_UNIT,z=1.27){
  const mesh=this.mesh;if(!this.ready||!this.atlas){mesh.visible=false;return;}
  const r=atlasRows[frame.row][frame.index],key=frame.row+frame.index;
  if(key!==this.key){
   this.key=key;
   const uv=mesh.geometry.attributes.uv as T.BufferAttribute;
   const x=Math.floor(r.x*SOURCE_WIDTH/835)/SOURCE_WIDTH,x2=Math.ceil((r.x+r.w)*SOURCE_WIDTH/835)/SOURCE_WIDTH;
   const y=1-Math.floor(r.y*SOURCE_HEIGHT/673)/SOURCE_HEIGHT,y2=1-Math.ceil((r.y+r.h)*SOURCE_HEIGHT/673)/SOURCE_HEIGHT;
   uv.setXY(0,x,y);uv.setXY(1,x2,y);uv.setXY(2,x,y2);uv.setXY(3,x2,y2);uv.needsUpdate=true;
  }
  mesh.scale.set(r.w*unit*SOURCE_WIDTH/835,r.h*unit*SOURCE_HEIGHT/673,1);
  const xOffset=(frame.row==='shoot'||frame.row==='walkshoot')?3*unit:0;
  mesh.position.set(xOffset,(r.baseline-r.y-r.h/2)*unit*SOURCE_HEIGHT/673,z);
  mesh.visible=true;
 }
}
