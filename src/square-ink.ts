import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {inkCoating} from './ink-coating';
import {CELL,facePoint,type Face} from './physics';
import {quarterTurn, type SquareCourse,type SquareSplat} from './square-course';

const grain=(n:number)=>.5+.5*Math.sin(n*127.1+31.7);
const trim=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));

export class SquareInkRender{
 readonly group=new T.Group();
 private course:SquareCourse|undefined;
 private view=-1;
 private last=-1;
 private length=0;
 readonly rims=new T.Group();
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
  const nearest=edgeOn&&arena.visibleRim(b,screenX,screenY)!==undefined;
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

 private rebuildRims(arena:SquareCourse,material:(owner:number)=>T.Material){
  const batches=new Map<number,T.BufferGeometry[]>();
  const patchCells=new Map<number,Map<Face,number[]>>();
  for(const mark of arena.splats){
   if(mark.trail)continue;
   const delta=arena.view-mark.view;
   const horizontal=mark.face==='top'||mark.face==='bottom';
   if(!horizontal&&delta%2)continue;
   const p=quarterTurn(mark.x,mark.z,delta);
   const b=arena.surfaces[mark.platform].block;
   const flipped=!horizontal&&Math.abs(delta)===2;
   const face=flipped?(mark.face==='left'?'right':'left'):mark.face;
   let faces=patchCells.get(mark.platform);
   if(!faces){faces=new Map();patchCells.set(mark.platform,faces);}
   let cells=faces.get(face);
   if(!cells){cells=[];faces.set(face,cells);}
   const at=horizontal?p.x-b.x:mark.y-b.y;
   const radius=horizontal&&delta%2?mark.width:mark.radius;
   for(let k=Math.max(0,Math.floor((at-radius)/CELL));k<b.ink[face].length&&(k+.5)*CELL<=at+radius;k++){
    if((k+.5)*CELL>=at-radius)cells[k]=mark.owner;
   }
  }
  for(const [index,{block:b,glass,initial}] of arena.surfaces.entries()){
   if(glass)continue;
   for(const face of ['top','left','right'] as const){
    const size=face==='top'?b.w:b.h;
    const owners=initial[face].map((owner,k)=>{
     const at=Math.min(size-.001,(k+.5)*CELL);
     const {x,y,nx,ny}=facePoint(b,face,at);
     if(arena.visibleRim(b,x-nx*.035,y-ny*.035)===undefined)return 0;
     return patchCells.get(index)?.get(face)?.[k]??owner;
    });
    for(let i=0;i<owners.length;){
     const owner=owners[i];
     if(!owner){i++;continue;}
     let j=i+1;
     while(owners[j]===owner)j++;
     const start=i*CELL,length=Math.min(size,j*CELL)-start;
     const point=facePoint(b,face,start+length/2);
     const rim=arena.surfaces[index].z+arena.surfaces[index].depth/2;
     const coat=inkCoating(length,face,point.x,point.y,(face==='top'?b.x:b.y)+start,material(owner),false,.24);
     coat.position.z=rim-.062;
     coat.updateMatrix();
     coat.geometry.applyMatrix4(coat.matrix);
     const chunks=batches.get(owner)??[];
     chunks.push(coat.geometry);
     batches.set(owner,chunks);
     i=j;
    }
   }
  }
  for(const [owner,chunks] of batches){
   const geometry=mergeGeometries(chunks);
   for(const chunk of chunks)chunk.dispose();
   if(geometry){
    const mesh=new T.Mesh(geometry,material(owner));
    mesh.userData.owner=owner;
    this.rims.add(mesh);
   }
  }
 }

 update(arena:SquareCourse|undefined,material:(owner:number)=>T.Material){
  const last=arena?.splats.at(-1)?.id??-1,length=arena?.splats.length??0,view=arena?.view??-1;
  if(this.course!==arena||this.view!==view||this.last!==last||this.length!==length){
   for(const mesh of this.layers.values())mesh.geometry.dispose();
   this.layers.clear();
   this.group.clear();
   for(const child of this.rims.children)(child as T.Mesh).geometry.dispose();
   this.rims.clear();
   this.course=arena;this.view=view;this.last=last;this.length=length;
   if(arena)this.rebuildRims(arena,material);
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
  }else{
   for(const [owner,mesh] of this.layers)mesh.material=material(owner);
   for(const child of this.rims.children)(child as T.Mesh).material=material(child.userData.owner);
  }
 }
}
