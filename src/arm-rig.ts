import * as T from 'three';
import type {IllustratedStyle} from './character-styles.ts';
import type {MuzzleOffset} from './muzzle.ts';
import {bombMaterial} from './combat-art.ts';

type Point=MuzzleOffset;
export type GunDimensions={width:number;height:number;gripX:number;gripY:number;muzzleX:number;muzzleY:number};
export const upperLength=.23,lowerLength=.255;

/** A two-bone arm connects an actual shoulder to a grip whose position follows
 * aim. The elbow changes sides with the weapon, rather than a hand being pasted
 * on a rotating rectangle. The same muzzle transform serves simulation and art. */
export function armPose(shoulder:Point,aimX:number,aimY:number,facing:number,gun:GunDimensions){
 const angle=Math.atan2(aimY,aimX||(!aimY?facing:0));
 const dx=Math.cos(angle),dy=Math.sin(angle),mirror=dx<-.001?-1:dx>.001?1:facing;
 const nx=-dy*mirror,ny=dx*mirror;
 const hand={x:shoulder.x+dx*.35-nx*.13,y:shoulder.y+dy*.35-ny*.13};
 const vx=hand.x-shoulder.x,vy=hand.y-shoulder.y,distance=Math.hypot(vx,vy);
 const reach=(upperLength*upperLength-lowerLength*lowerLength+distance*distance)/(2*distance);
 const bend=Math.sqrt(Math.max(0,upperLength*upperLength-reach*reach));
 const ux=vx/distance,uy=vy/distance;
 const elbow={x:shoulder.x+ux*reach+uy*bend*mirror,y:shoulder.y+uy*reach-ux*bend*mirror};
 const along=(gun.muzzleX-gun.gripX)*gun.width,up=(gun.gripY-gun.muzzleY)*gun.height;
 const muzzle={x:hand.x+dx*along+nx*up,y:hand.y+dy*along+ny*up};
 return {shoulder,elbow,hand,muzzle,angle,mirror};
}

export type GunVisual={texture:T.Texture;box:readonly [number,number,number,number];sheetWidth:number;sheetHeight:number;dimensions:GunDimensions};
const skins:Record<IllustratedStyle,{outline:string;skin:string;shadow:string;light:string}>={
 cell:{outline:'#361b29',skin:'#f7b87d',shadow:'#bc704e',light:'#ffdfaa'},
 comic:{outline:'#17141d',skin:'#f3ab65',shadow:'#a95344',light:'#ffe2a0'},
 paint:{outline:'#62404b',skin:'#e9a07a',shadow:'#a85e56',light:'#fac59c'}
};
export class ArmRig{
 readonly group=new T.Group();
 private canvas=document.createElement('canvas');
 private context=this.canvas.getContext('2d')!;
 private armTexture:T.CanvasTexture;
 private armMesh:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
 private gunMesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({transparent:true,alphaTest:.43,depthWrite:false,side:T.DoubleSide,toneMapped:false}));
 private handCanvas=document.createElement('canvas');
 private handTexture:T.CanvasTexture;
 private handMesh:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
 private handStyle:IllustratedStyle|null=null;
 private lastGun:GunVisual|null=null;
 private bombMesh=new T.Mesh(new T.PlaneGeometry(.31,.28),bombMaterial());
 constructor(){
  this.canvas.width=this.canvas.height=256;
  this.armTexture=new T.CanvasTexture(this.canvas);this.armTexture.colorSpace=T.SRGBColorSpace;
  this.armMesh=new T.Mesh(new T.PlaneGeometry(1.5,1.5),new T.MeshBasicMaterial({map:this.armTexture,transparent:true,alphaTest:.15,depthWrite:false,side:T.DoubleSide,toneMapped:false}));
  this.handCanvas.width=this.handCanvas.height=64;
  this.handTexture=new T.CanvasTexture(this.handCanvas);this.handTexture.colorSpace=T.SRGBColorSpace;
  this.handMesh=new T.Mesh(new T.PlaneGeometry(.15,.16),new T.MeshBasicMaterial({map:this.handTexture,transparent:true,alphaTest:.15,depthWrite:false,side:T.DoubleSide,toneMapped:false}));
  this.group.add(this.armMesh,this.gunMesh,this.handMesh,this.bombMesh);this.bombMesh.visible=false;this.group.visible=false;
 }
 show(shoulder:Point,aimX:number,aimY:number,facing:number,style:IllustratedStyle,gun:GunVisual,z=1.52){
  const pose=armPose(shoulder,aimX,aimY,facing,gun.dimensions),d=gun.dimensions;
  if(this.lastGun!==gun){
   const [x,y,x2,y2]=gun.box,uv=this.gunMesh.geometry.attributes.uv as T.BufferAttribute;
   uv.setXY(0,x/gun.sheetWidth,1-y/gun.sheetHeight);uv.setXY(1,x2/gun.sheetWidth,1-y/gun.sheetHeight);
   uv.setXY(2,x/gun.sheetWidth,1-y2/gun.sheetHeight);uv.setXY(3,x2/gun.sheetWidth,1-y2/gun.sheetHeight);uv.needsUpdate=true;
   this.gunMesh.material.map=gun.texture;this.gunMesh.material.needsUpdate=true;this.lastGun=gun;
  }
  const dx=Math.cos(pose.angle),dy=Math.sin(pose.angle),nx=-dy*pose.mirror,ny=dx*pose.mirror;
  const offsetX=(.5-d.gripX)*d.width,offsetY=(d.gripY-.5)*d.height;
  this.gunMesh.position.set(pose.hand.x+dx*offsetX+nx*offsetY,pose.hand.y+dy*offsetX+ny*offsetY,z+.02);
  this.gunMesh.rotation.z=pose.angle;this.gunMesh.scale.set(d.width,d.height*pose.mirror,1);
  this.gunMesh.visible=true;this.bombMesh.visible=false;
  this.armMesh.position.set(shoulder.x,shoulder.y,z);
  this.drawArm(pose,style);
  this.drawHand(style);
  this.handMesh.position.set(pose.hand.x,pose.hand.y,z+.04);
  this.handMesh.rotation.z=pose.angle;this.handMesh.scale.y=pose.mirror;this.handMesh.visible=true;
  this.group.visible=true;
 }
 showBomb(shoulder:Point,aimX:number,aimY:number,facing:number,style:IllustratedStyle,index:number,z=1.52){
  const angle=Math.atan2(aimY,aimX)+facing*[.35,1.05,1.65,.2,-.25,-.85][Math.max(0,Math.min(5,index))];
  const pose=armPose(shoulder,Math.cos(angle),Math.sin(angle),facing,{width:0,height:0,gripX:0,gripY:0,muzzleX:0,muzzleY:0});
  this.gunMesh.visible=false;this.bombMesh.visible=index<=2&&!!this.bombMesh.material.map;
  this.bombMesh.position.set(pose.hand.x,pose.hand.y+.12,z+.02);this.bombMesh.rotation.z=angle*.2;
  this.armMesh.position.set(shoulder.x,shoulder.y,z);this.drawArm(pose,style);this.drawHand(style);
  this.handMesh.position.set(pose.hand.x,pose.hand.y,z+.04);this.handMesh.rotation.z=angle;this.handMesh.scale.y=pose.mirror;this.handMesh.visible=true;
  this.group.visible=true;
 }
 private drawHand(style:IllustratedStyle){
  if(this.handStyle===style)return;this.handStyle=style;
  const ctx=this.handCanvas.getContext('2d')!,p=skins[style];
  ctx.clearRect(0,0,64,64);
  ctx.lineJoin='round';ctx.lineWidth=4;ctx.strokeStyle=p.outline;ctx.fillStyle=p.skin;
  ctx.beginPath();ctx.moveTo(10,31);ctx.quadraticCurveTo(14,15,29,15);
  ctx.lineTo(45,15);ctx.quadraticCurveTo(54,16,53,24);
  ctx.quadraticCurveTo(58,30,52,35);ctx.quadraticCurveTo(56,41,50,44);
  ctx.quadraticCurveTo(50,54,38,54);ctx.lineTo(24,52);ctx.quadraticCurveTo(10,48,10,31);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.strokeStyle=p.shadow;ctx.lineWidth=3;ctx.lineCap='round';
  for(const y of [27,37,46]){ctx.beginPath();ctx.moveTo(36,y);ctx.lineTo(49,y);ctx.stroke();}
  ctx.strokeStyle=p.light;ctx.beginPath();ctx.moveTo(16,29);ctx.quadraticCurveTo(19,20,30,20);ctx.stroke();
  this.handTexture.needsUpdate=true;
 }
 private drawArm(pose:ReturnType<typeof armPose>,style:IllustratedStyle){
  const ctx=this.context,p=skins[style],unit=256/1.5;
  const local=(point:Point)=>[128+(point.x-pose.shoulder.x)*unit,128-(point.y-pose.shoulder.y)*unit] as const;
  const shoulder=local(pose.shoulder),elbow=local(pose.elbow),hand=local(pose.hand);
  ctx.clearRect(0,0,256,256);ctx.lineCap='round';ctx.lineJoin='round';
  const line=(points:readonly (readonly [number,number])[],color:string,width:number)=>{
   ctx.strokeStyle=color;ctx.lineWidth=width*unit;ctx.beginPath();ctx.moveTo(...points[0]);for(const point of points.slice(1))ctx.lineTo(...point);ctx.stroke();
  };
  // The body art already includes the short sleeve. Meet its edge with a
  // narrower tapered upper arm so the original shoulder remains visible.
  const sleeveEnd=[shoulder[0]+(elbow[0]-shoulder[0])*.22,shoulder[1]+(elbow[1]-shoulder[1])*.22] as const;
  const skinWidth=style==='comic'?.104:.108,outline=style==='paint'?.019:.020;
  line([sleeveEnd,elbow,hand],p.outline,skinWidth+outline);
  line([sleeveEnd,elbow,hand],p.shadow,skinWidth);
  line([sleeveEnd,elbow,hand],p.skin,skinWidth*.79);
  line([elbow,hand],p.light,skinWidth*.25);
  this.armTexture.needsUpdate=true;
 }
}
