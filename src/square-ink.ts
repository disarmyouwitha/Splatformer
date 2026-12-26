import * as T from 'three';
import {quarterTurn, type SquareCourse,type SquareSplat} from './square-course';

const grain=(n:number)=>.5+.5*Math.sin(n*127.1+31.7);
const trim=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));

export class SquareInkRender{
 readonly group=new T.Group();
 private course:SquareCourse|undefined;
 private view=-1;
 private last=-1;
 private length=0;
 private readonly layers=new Map<number,T.Mesh<T.BufferGeometry,T.Material>>();

 private stamp(points:number[],arena:SquareCourse,mark:SquareSplat){
  const {block:b,z,depth}=arena.surfaces[mark.platform];
  const delta=arena.view-mark.view;
  const horizontal=mark.face==='top'||mark.face==='bottom';
  const normal=quarterTurn(horizontal?0:mark.face==='left'?-1:1,0,delta);
  const ny=horizontal?(mark.face==='top'?1:-1):0;
  const main=quarterTurn(mark.x,mark.z,delta);
  // Raise the silhouette only for the solid on the camera side of the stack.
  const screenX=main.x-normal.x*.035,screenY=mark.y-ny*.035;
  const edgeOn=normal.z===0;
  const nearest=edgeOn&&!arena.surfaces.some(other=>!other.glass&&other.block!==b&&
   other.z+other.depth/2>z+depth/2+.001&&screenX>other.block.x&&screenX<other.block.x+other.block.w&&
   screenY>other.block.y&&screenY<other.block.y+other.block.h);
  const point=(u:number,v:number,lift:number)=>{
   const p=quarterTurn(mark.x+(horizontal?u:0),mark.z+v,delta);
   return [
    trim(p.x,b.x,b.x+b.w)+normal.x*lift,
    trim(mark.y+(horizontal?0:u),b.y,b.y+b.h)+ny*lift,
    trim(p.z,z-depth/2,z+depth/2)+normal.z*lift
   ];
  };
  const fan=(u:number,v:number,ru:number,rv:number,sides:number,seed:number)=>{
   const center=point(u,v,nearest?.12:.025);
   const ring=Array.from({length:sides},(_,i)=>{
    const theta=i*Math.PI*2/sides;
    const ripple=.73+.28*grain(seed+i)+.13*Math.sin(theta*5+seed);
    return point(u+Math.cos(theta)*ru*ripple,v+Math.sin(theta)*rv*ripple,.008);
   });
   const clockwise=mark.face==='top'||mark.face==='left';
   for(let i=0;i<sides;i++){
    const a=ring[i],c=ring[(i+1)%sides];
    points.push(...center,...(clockwise?c:a),...(clockwise?a:c));
   }
  };
  const seed=mark.id*4.7;
  fan(0,0,mark.radius,mark.width,21,seed);
  if(mark.trail||mark.radius<.25)return;
  for(let i=0;i<4;i++){
   const angle=i*Math.PI/2+grain(seed+i)*1.2;
   const offset=1.02+grain(seed+i+4)*.26;
   const size=.07+grain(seed+i+8)*.1;
   fan(Math.cos(angle)*offset*mark.radius,Math.sin(angle)*offset*mark.width,size,size*.8,9,seed+i);
  }
 }

 update(arena:SquareCourse|undefined,material:(owner:number)=>T.Material){
  const last=arena?.splats.at(-1)?.id??-1,length=arena?.splats.length??0,view=arena?.view??-1;
  if(this.course!==arena||this.view!==view||this.last!==last||this.length!==length){
   for(const mesh of this.layers.values())mesh.geometry.dispose();
   this.layers.clear();
   this.group.clear();
   this.course=arena;this.view=view;this.last=last;this.length=length;
   const buffers=new Map<number,number[]>();
   if(arena)for(const mark of arena.splats){
    const positions=buffers.get(mark.owner)??[];
    this.stamp(positions,arena,mark);
    buffers.set(mark.owner,positions);
   }
   for(const [owner,positions] of buffers){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,material(owner));
    this.layers.set(owner,mesh);
    this.group.add(mesh);
   }
  }else for(const [owner,mesh] of this.layers)mesh.material=material(owner);
 }
}
