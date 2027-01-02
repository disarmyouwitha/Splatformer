import * as T from 'three';
import {crateSize as size} from './maps.ts';
import type {ModelLook} from './model-look.ts';
import {hitBlock,type Block} from './physics.ts';

const boardGeometry=new T.BoxGeometry(1,1,1);
const splinterGeometry=boardGeometry.clone();
const vertices=splinterGeometry.getAttribute('position');
for(let i=0;i<vertices.count;i++){
 if(vertices.getX(i)>0){
  vertices.setY(i,vertices.getY(i)*.10+.21);
  vertices.setZ(i,vertices.getZ(i)*.24);
 }
}
const tackGeometry=new T.CylinderGeometry(.034,.034,.018,8);
const tack=new T.MeshBasicMaterial({color:'#4f4541',toneMapped:false});
const backing=new T.MeshBasicMaterial({color:'#442829',toneMapped:false});
const fracture=new T.MeshBasicMaterial({color:'#351d19',toneMapped:false});

// A shared grain map keeps the fibers parallel to the length of each board.
function grainMap(){
 const w=256,h=64,data=new Uint8Array(w*h*4);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const x=i/w,y=j/h;
  const knot=Math.hypot((x-.37)*2.8,(y-.58)*1.8);
  const wave=y*41+Math.sin(11*x+y*17)*.24+Math.exp(-knot*3)*6;
  const fiber=Math.pow(.5+.5*Math.sin(wave*3),5);
  const rim=Math.min(1,Math.min(i,w-1-i,j,h-1-j)/2.5);
  const tone=.91+.07*Math.sin(wave*.52)-fiber*.17-.26*Math.exp(-knot*13);
  const value=255*tone*(.72+.28*rim)+(j===1?27:0);
  const k=(j*w+i)*4;
  data[k]=data[k+1]=data[k+2]=Math.min(255,value);
  data[k+3]=255;
 }
 const texture=new T.DataTexture(data,w,h);
 texture.colorSpace=T.SRGBColorSpace;
 texture.magFilter=T.LinearFilter;
 texture.minFilter=T.LinearMipmapLinearFilter;
 texture.generateMipmaps=true;
 texture.needsUpdate=true;
 return texture;
}
const grain=grainMap();
const timber=['#d78e4a','#bf713c','#efad65','#f2bd7e','#a15d34'].map(color=>
 new T.MeshBasicMaterial({map:grain,color,toneMapped:false})
);
const clamp=T.MathUtils.clamp;
type Impact={x:number;y:number};
type Fragment={mesh:T.Object3D;vx:number;vy:number;spin:number;life:number;length:number;width:number;resting:boolean};
export type WoodCrate={group:T.Group;shake:number;boards:T.Mesh[];
 /** Where its planked face is, in front of its middle. */
 face:number};

function plank(parent:T.Group,x:number,y:number,z:number,length:number,width:number,angle:number,shade:number){
 const board=new T.Mesh(boardGeometry,timber[shade]);
 board.scale.set(length,width,.07);
 board.position.set(x,y,z);
 board.rotation.z=angle;
 parent.add(board);
 return board;
}

/** The planks are drawn for a crate this big, and made to fit. */
const fit=size/1.15;
/** A cube with planks on every side looks the same from all four views of a room. Its outermost planks end at its sides. */
export function woodenCrate():WoodCrate{
 const group=new T.Group();
 group.name='Breakable shipping crate';
 const core=new T.Mesh(boardGeometry,backing);
 core.scale.set(size*.87,size,size*.87);
 core.position.y=size/2;group.add(core);
 const boards:T.Mesh[]=[];
 for(let i=0;i<5;i++)boards.push(plank(group,0,.132+i*.222,.442,1.12,.212,0,i%2));
 for(const side of [-1,1]){
  boards.push(plank(group,side*.495,.575,.464,1.15,.15,Math.PI/2,2));
  boards.push(plank(group,0,.575+side*.49,.466,.865,.152,0,3));
  for(const height of [.096,1.055]){
   const bolt=new T.Mesh(tackGeometry,tack);
   bolt.position.set(side*.495,height,.478);
   bolt.rotation.x=Math.PI/2;
   group.add(bolt);
  }
 }
 // Two scarf joints split as the lateral braces pull away.
 boards.push(plank(group,0,.575,.489,1.12,.115,Math.PI/4,4));
 for(const sign of [-1,1])boards.push(plank(group,sign*.215,.575-sign*.215,.489,.465,.115,-Math.PI/4,2));
 const planks=group.children.filter(part=>part!==core);
 for(const part of planks){
  part.position.set(part.position.x*fit,part.position.y*fit,part.position.z*size);
  part.scale.set(part.scale.x*fit,part.scale.y*fit,part.scale.z*.3);
 }
 for(let turn=1;turn<4;turn++){
  const side=new T.Group();side.rotation.y=turn*Math.PI/2;
  side.add(...planks.map(part=>part.clone()));group.add(side);
 }
 return {face:size/2+.005,group,shake:0,boards};
}

/** Reuse the original planks. Splinters and boards have no gameplay collision body. */
export class CrateBreakup{
 private readonly fragments:Fragment[]=[];
 private launch(mesh:T.Object3D,length:number,width:number,vx:number,vy:number,spin:number){
  this.fragments.push({mesh,length,width,vx,vy,spin,life:1.35+Math.random()*.55,resting:false});
 }
 /** `hp` is what the crate has left after this hit. */
 impact(parent:T.Group,crate:WoodCrate,body:Block,hp:number,source:Impact,explosive:boolean,look?:ModelLook){
  const home=body.x+size/2,centerY=body.y+size/2;
  const direction=Math.sign(home-source.x)||1;
  const x=clamp(source.x,home-.55*fit,home+.55*fit);
  const y=clamp(source.y,centerY-.48*fit,centerY+.48*fit);
  const broken=hp<=0,middle=crate.group.position.z;
  for(let i=0;i<(broken?11:4);i++){
   const length=.06+.20*Math.random(),width=.018+.03*Math.random();
   const chip=plank(parent,x,y,middle+crate.face+.275+Math.random()*.5,length,width,Math.random()*Math.PI,i%4);
   chip.geometry=splinterGeometry;
   chip.scale.z=width;
   look?.attach(chip);
   this.launch(chip,length,width,(Math.random()-.5)*7+direction*(broken?1:-1),1+Math.random()*5,(Math.random()-.5)*28);
  }
  if(!broken){
   crate.shake=.13;
   const edge=x-home;
   let dx=edge,dy=y-body.y;
   for(let i=0;i<4;i++){
    const endX=clamp(dx+(Math.random()-.5)*.16-edge*.34,-.545*fit,.545*fit);
    const endY=clamp(dy+(Math.random()-.5)*.29+(dy>.6?-.08:.08),.05,1.1*fit);
    const crack=new T.Mesh(boardGeometry,fracture);
    crack.position.set((dx+endX)/2,(dy+endY)/2,crate.face);
    crack.rotation.z=Math.atan2(endY-dy,endX-dx);
    crack.scale.set(Math.hypot(endX-dx,endY-dy)+.018,.025,.014);
    look?.attach(crack);
    crate.group.add(crack);
    dx=endX;dy=endY;
   }
   // The first hit loosens a brace. The second takes it off.
   const loose=crate.boards.at(-1)!;
   if(hp===2){loose.rotation.z+=.23;loose.position.y-=.048;return;}
  }
  const pieces=broken?crate.boards:[crate.boards.pop()!];
  for(const part of pieces){
   const {x:length,y:width}=part.scale;
   part.position.x+=home;part.position.y+=body.y;
   part.position.z+=middle+.22+Math.random()*.3;
   parent.add(part);
   const impulse=explosive?1.45:1;
   const radial=(part.position.x-source.x)*2.9;
   const speed=clamp(radial,-3,3)+(Math.random()-.5)*4;
   this.launch(part,length,width,speed*impulse,(1.6+Math.random()*3.5)*impulse,(Math.random()-.5)*17);
  }
 }

 clear(){
  for(const {mesh} of this.fragments)mesh.removeFromParent();
  this.fragments.length=0;
 }
 step(blocks:Block[],dt:number){
  for(let i=this.fragments.length-1;i>=0;i--){
   const fragment=this.fragments[i],{mesh,length,width}=fragment;
   fragment.life-=dt;
   if(fragment.life<=0){
    mesh.removeFromParent();
    this.fragments.splice(i,1);
    continue;
   }
   if(fragment.life<.24)mesh.scale.multiplyScalar(fragment.life/(fragment.life+dt));
   if(fragment.resting)continue;
   const point=mesh.position;
   const height=()=>.5*(length*Math.abs(Math.sin(mesh.rotation.z))+width*Math.abs(Math.cos(mesh.rotation.z)));
   const bottom=point.y-height();
   fragment.vy-=19*dt;
   mesh.rotation.z+=fragment.spin*dt;
   const nx=point.x+fragment.vx*dt,ny=point.y+fragment.vy*dt;
   const radius=height();
   const hit=hitBlock(blocks,point.x,bottom,nx,ny-radius);
   if(hit?.face==='top'){
    point.set(hit.x,hit.y+radius+.002,point.z);
    fragment.vx*=.58;
    fragment.vy=Math.abs(fragment.vy)*.29;
    fragment.spin*=-.36;
    if(fragment.vy<.93){
     mesh.rotation.z=Math.round(mesh.rotation.z/Math.PI)*Math.PI;
     point.y=hit.y+width*.5;
     fragment.resting=true;
    }
   }else if(hit&&(hit.face==='left'||hit.face==='right')){
    point.x=hit.x+(hit.face==='left'?-.012:.012);
    fragment.vx*=-.34;fragment.spin*=-.6;
   }else{
    point.x=nx;point.y=ny;
   }
  }
 }
}
