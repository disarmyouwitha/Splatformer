// Crates, eggs, locked doors and bomb targets as the block editor shows them.
import * as T from 'three';
import {crateSize,gateSize} from './maps';
import type {Kept} from './corner-blocks';
import type {ObjectKind,Placed} from './placed-objects';
import {woodenCrate} from './wooden-crate';

const cube=new T.BoxGeometry(1,1,1),edges=new T.EdgesGeometry(cube),shell=new T.SphereGeometry(.5,20,14);
const plain=(color:string)=>new T.MeshBasicMaterial({color});
const gold=plain('#ffc12e'),wood=plain('#d98c45'),metal=plain('#463b57'),target=plain('#ffc957'),/** As on a top-only block. */open=plain('#fbe28d'),hidden=new T.MeshBasicMaterial();
const bright=new T.LineBasicMaterial({color:'#ffd65c',depthTest:false}),lost=new T.LineBasicMaterial({color:'#ff5a4d',depthTest:false});
type Shown=Placed&{x:number;y:number;z:number;held:boolean;chosen:boolean};

export class ObjectMarks{
 readonly group=new T.Group();
 private bodies:{placed:Placed;body:T.Mesh}[]=[];
 // A crate is many planks, so each is built once and moved.
 private readonly crates:T.Group[]=[];

 show(list:readonly Shown[],keep:Kept|undefined){
  this.group.clear();this.bodies=[];
  let crates=0;
  for(const {kind,index,x,y,z,held,chosen} of list){
   const mark=new T.Group();mark.position.set(x,y,z);
   const gate=kind==='gate'?keep!.gates![index]:undefined;
   const height=gate?gate.height:kind==='target'?.15:kind==='egg'?.72:crateSize;
   const door=gate?gateSize(gate):{width:1,depth:1};
   const size:Record<ObjectKind,[number,number,number]>={crate:[crateSize,height,crateSize],egg:[.55,height,.55],
    gate:[door.width,height,door.depth],target:[2,height,2.4]};
   const box=(material:T.Material,[w,h,d]:[number,number,number],up=h/2)=>{
    const mesh=new T.Mesh(cube,material);
    mesh.scale.set(w,h,d);
    mesh.position.y=up;
    mark.add(mesh);
    return mesh;
   };
   if(kind==='crate'){
    const crate=this.crates[crates]??=woodenCrate().group;crates++;
    mark.add(crate);
    const {key,topOnly}=keep!.crates![index];
    if(topOnly)box(open,[crateSize*1.02,.035,crateSize*1.02],crateSize);
    if(key)box(gold,[.5,.12,.5],crateSize+.08);
   }else if(kind==='egg'){
    const egg=new T.Mesh(shell,gold);egg.scale.set(.55,.72,.55);egg.position.y=.36;mark.add(egg);
   }else if(kind==='gate'){
    box(metal,size.gate);
    for(let up=.35;up<height;up+=.54){box(wood,[door.width*.8,.15,door.depth+.1],up);box(wood,[door.width+.1,.15,door.depth*.8],up);}
   }else box(target,size.target);
   const grab=box(hidden,size[kind].map(n=>Math.max(n,.9)) as [number,number,number]);grab.visible=false;
   if(chosen||!held){
    const frame=new T.LineSegments(edges,held?bright:lost);
    frame.scale.set(...size[kind]).multiplyScalar(1.12);frame.position.y=height/2;frame.renderOrder=7;mark.add(frame);
   }
   this.bodies.push({placed:{kind,index},body:grab});this.group.add(mark);
  }
  this.group.updateMatrixWorld(true);
 }
 pick(ray:T.Raycaster):{placed:Placed;distance:number}|undefined{
  let best:{placed:Placed;distance:number}|undefined;
  for(const {placed,body} of this.bodies){
   const hit=ray.intersectObject(body)[0];
   if(hit&&(!best||hit.distance<best.distance))best={placed,distance:hit.distance};
  }
  return best;
 }
}
