import * as T from 'three';
import manifest from './variant-frames.json' with {type:'json'};
import {atlasRows,type InklingRow,type InklingFrame} from './inkling-motion.ts';
import type {IllustratedStyle} from './character-styles.ts';
import type {GunVisual} from './arm-rig.ts';

type SheetKey='idle'|'walk'|'air'|'fluid'|'bomb';
type FrameInfo={box:number[];shoulder:number[]};
type Sheet={width:number;height:number;frames:FrameInfo[]};
type Manifest=Record<IllustratedStyle,Record<SheetKey,Sheet>>;
const art=manifest as unknown as Manifest;
export type VariantRow=InklingRow|'roll'|'charger'|'bomb';
export type VariantFrame={row:VariantRow;index:number};

const layout:Record<VariantRow,{sheet:SheetKey;first:number;count:number}>={
 idle:{sheet:'idle',first:0,count:10},shoot:{sheet:'idle',first:10,count:5},
 walk:{sheet:'walk',first:0,count:8},walkshoot:{sheet:'walk',first:8,count:8},
 jump:{sheet:'air',first:0,count:6},fall:{sheet:'air',first:6,count:2},
 land:{sheet:'air',first:8,count:3},charger:{sheet:'air',first:11,count:5},
 squid:{sheet:'fluid',first:0,count:8},roll:{sheet:'fluid',first:8,count:8},
 bomb:{sheet:'bomb',first:0,count:6}
};
export const variantFrameCount=(row:VariantRow)=>layout[row].count;
const unit=1.49/46;
export function frameMetrics(style:IllustratedStyle,frame:VariantFrame){
 const set=layout[frame.row],sheet=art[style][set.sheet];
 const index=set.first+Math.max(0,Math.min(set.count-1,frame.index));
 const info=sheet.frames[index],[x,y,x2,y2]=info.box;
 const aspect=(x2-x)/(y2-y);
 const body=frame.row!=='roll'&&frame.row!=='squid';
 const original=atlasRows[frame.row as InklingRow]?.[frame.index];
 const fluid=frame.row==='squid';
 const roll=frame.row==='roll';
 // Use the original pixel frame's height and baseline for the corresponding
 // animation phase. This keeps silhouettes in the same gameplay dimensions.
 let height=original?Math.min(1.54,original.h*unit):1.40;
 let baseline=original?Math.max(0,original.baseline-original.y-original.h)*unit:0;
 if(fluid&&frame.index>=4){height=.38;baseline=0;}
 if(roll){height=1.13;baseline=.31-height/2;}
 const width=fluid&&frame.index>=4&&original?original.w*unit:height*aspect;
 const pivot=body?Math.max(.37,Math.min(.68,info.shoulder[0]-.04)):.5;
 const shoulder={x:(info.shoulder[0]-pivot)*width,y:baseline+(1-info.shoulder[1])*height};
 return {sheet:set.sheet,index,info,width,height,pivot,baseline,shoulder,body,roll};
}

const textures=new Map<string,T.Texture>();
function sheetTexture(style:IllustratedStyle,sheet:SheetKey){
 const key=style+'/'+sheet;
 let texture=textures.get(key);
 if(!texture){
  texture=new T.TextureLoader().load('/characters/variants/'+key+'.png');
  texture.colorSpace=T.SRGBColorSpace;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearFilter;
  texture.generateMipmaps=false;textures.set(key,texture);
 }
 return texture;
}
const weapons=new Map<IllustratedStyle,GunVisual>();
export function illustratedGun(style:IllustratedStyle):GunVisual{
 let gun=weapons.get(style);
 if(!gun){
  const sheet=art[style].idle,box=sheet.frames[15].box as [number,number,number,number];
  const width=.69,height=width*(box[3]-box[1])/(box[2]-box[0]);
  gun={texture:sheetTexture(style,'idle'),box,sheetWidth:sheet.width,sheetHeight:sheet.height,
   dimensions:{width,height,gripX:style==='paint'?.23:.26,gripY:.79,muzzleX:.97,muzzleY:.49}};
  weapons.set(style,gun);
 }
 return gun;
}
export class VariantAtlas{
 readonly mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
  transparent:true,alphaTest:.58,depthWrite:false,side:T.DoubleSide,toneMapped:false
 }));
 private key='';
 constructor(){this.mesh.visible=false;}
 show(style:IllustratedStyle,frame:VariantFrame,z=1.27,heading=Math.PI/2){
  const m=frameMetrics(style,frame),sheet=art[style][m.sheet],texture=sheetTexture(style,m.sheet);
  if(!texture.image){this.mesh.visible=false;return false;}
  const key=style+'/'+m.sheet+'/'+m.index;
  if(this.key!==key){
   const [x,y,x2,y2]=m.info.box,uv=this.mesh.geometry.attributes.uv as T.BufferAttribute;
   uv.setXY(0,x/sheet.width,1-y/sheet.height);uv.setXY(1,x2/sheet.width,1-y/sheet.height);
   uv.setXY(2,x/sheet.width,1-y2/sheet.height);uv.setXY(3,x2/sheet.width,1-y2/sheet.height);uv.needsUpdate=true;
   this.mesh.material.map=texture;this.mesh.material.needsUpdate=true;this.key=key;
  }
  this.mesh.scale.set(m.width,m.height,1);
  this.mesh.position.set((.5-m.pivot)*m.width,m.baseline+m.height/2,z);
  this.mesh.rotation.z=m.roll?heading-Math.PI/2:0;
  this.mesh.visible=true;return true;
 }
 preload(style:IllustratedStyle){for(const sheet of ['idle','walk','air','fluid','bomb'] as const)sheetTexture(style,sheet);}
}
export function variantLabFrame(motion:string,time:number):VariantFrame|undefined{
 if(motion==='roll')return {row:'roll',index:Math.floor(time*10)%8};
 if(motion==='charger')return {row:'charger',index:Math.floor(time*8)%5};
 if(motion==='bomb')return {row:'bomb',index:Math.floor(time*8)%6};
 return undefined;
}
