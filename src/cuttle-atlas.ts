import * as T from 'three';
import {rollFrame} from './friendalias-roll.ts';
import type {InklingFrame} from './inkling-motion.ts';
import data from './cuttle-frames.json' with {type:'json'};

export type CuttleStyle='mtoon';
export type CharacterStyle='friendalias'|CuttleStyle;
export type CuttleFrame={row:InklingFrame['row']|'roll'|'bomb'|'run'|'runshoot'|'launch';index:number};
export const CUTTLE_GAME_SCALE=1.16;
export const characterStyles=['friendalias','mtoon'] as const;
export const characterNames:Record<CharacterStyle,string>={friendalias:'FriendAlias 2D',mtoon:'Cuttle MToon 2D'};

type Frame={
 rect:[number,number,number,number];position:[number,number];size:[number,number];muzzle:[number,number]|null
};
type Sheet={width:number;height:number;frames:Record<string,Frame>};
type SheetName='body'|'action'|'fluid';
const atlases=data as unknown as Record<CuttleStyle,Record<SheetName,Sheet>>;

function frameKey(frame:CuttleFrame):[SheetName,string]{
 const {row,index}=frame;
 if(row==='squid')return index<4?['body','morph-'+index]:['fluid','swim-'+Math.max(0,index-4)];
 if(row==='roll'||row==='launch')return ['fluid',row+'-'+index];
 return [row==='shoot'||row==='walkshoot'||row==='runshoot'||row==='bomb'?'action':'body',row+'-'+index];
}
export function cuttleFrame(style:CuttleStyle,frame:CuttleFrame){
 const [sheet,key]=frameKey(frame),atlas=atlases[style];
 const art=atlas[sheet].frames[key];
 return art?{sheet,key,...art}:{sheet:'body' as const,key:'idle-0',...atlas.body.frames['idle-0']};
}
export function cuttleMuzzle(style:CuttleStyle,frame:CuttleFrame,facing:number,scale=1){
 const muzzle=cuttleFrame(style,frame).muzzle;
 const [x,y]=muzzle??[.47,.95];
 return {x:x*facing*scale,y:y*scale};
}
export function cuttleRoll(progress:number):CuttleFrame{return {row:'roll',index:rollFrame(progress)};}

const textures=new Map<string,T.Texture>();
function loadSheet(style:CuttleStyle,sheet:SheetName){
 const path=style+'-'+sheet;
 let texture=textures.get(path);
 if(!texture){
  texture=new T.TextureLoader().load('/characters/cuttle/'+path+'.webp');
  texture.colorSpace=T.SRGBColorSpace;texture.generateMipmaps=false;
  texture.minFilter=T.LinearFilter;texture.magFilter=T.LinearFilter;
  textures.set(path,texture);
 }
 return texture;
}
export class CuttleAtlas{
 readonly mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
  side:T.DoubleSide,transparent:true,depthWrite:false,alphaTest:.13,toneMapped:false
 }));
 private frame='';
 private readonly presentationScale:number;
 constructor(presentationScale=1){this.presentationScale=presentationScale;this.mesh.visible=false;}
 preload(style:CuttleStyle){for(const sheet of ['body','action','fluid'] as const)loadSheet(style,sheet);}
 show(style:CuttleStyle,frame:CuttleFrame,z=1.27,heading=Math.PI/2){
  const art=cuttleFrame(style,frame);
  const texture=loadSheet(style,art.sheet);
  if(!texture.image){this.mesh.visible=false;return false;}
  const key=style+'/'+art.key;
  if(this.frame!==key){
   const {width,height}=atlases[style][art.sheet];
   const [x,y,w,h]=art.rect;
   const uv=this.mesh.geometry.attributes.uv as T.BufferAttribute;
   uv.setXY(0,x/width,1-y/height);uv.setXY(1,(x+w)/width,1-y/height);
   uv.setXY(2,x/width,1-(y+h)/height);uv.setXY(3,(x+w)/width,1-(y+h)/height);
   uv.needsUpdate=true;
   if(this.mesh.material.map!==texture){this.mesh.material.map=texture;this.mesh.material.needsUpdate=true;}
   this.frame=key;
  }
  const [w,h]=art.size;
  const [x,y]=art.position;
  const spins=frame.row==='roll'||frame.row==='launch';
  const angle=spins?heading-Math.PI/2:0;
  const cx=x+w/2,cy=y+h/2-(spins?.40:0);
  const scale=this.presentationScale;
  this.mesh.scale.set(w*scale,h*scale,1);
  this.mesh.position.set((cx*Math.cos(angle)-cy*Math.sin(angle))*scale,(cx*Math.sin(angle)+cy*Math.cos(angle)+(spins?.40:0))*scale,z);
  this.mesh.rotation.z=angle;
  this.mesh.visible=true;
  return true;
 }
}
