import * as T from 'three';
import {CUTTLE_INK} from './ink-palette.ts';

const sides=3;
const corners=Array.from({length:sides},(_,i)=>i*2*Math.PI/sides);
// Each height is relative to the center the bomb tumbles around.
const rings=[
 {y:-.215,radius:.265},
 {y:-.185,radius:.310},
 {y:-.115,radius:.296},
 {y:.152,radius:.105},
 {y:.199,radius:.069},
 {y:.226,radius:.038}
];
const footCenters=corners.map(angle=>new T.Vector3(Math.sin(angle)*.245,-.223,Math.cos(angle)*.245));
const shellMaterials=[
 new T.MeshBasicMaterial({color:CUTTLE_INK.dark,toneMapped:false}),
 new T.MeshBasicMaterial({color:CUTTLE_INK.top,toneMapped:false}),
 new T.MeshBasicMaterial({color:CUTTLE_INK.body,toneMapped:false}),
 new T.MeshBasicMaterial({color:new T.Color(CUTTLE_INK.top).lerp(new T.Color(CUTTLE_INK.light),.42),toneMapped:false}),
 new T.MeshBasicMaterial({color:'#503144',toneMapped:false})
];

function pyramidShell(){
 const geometry=new T.BufferGeometry();
 const vertices=rings.flatMap(({radius,y})=>corners.map(angle=>[Math.sin(angle)*radius,y,Math.cos(angle)*radius]).flat());
 const indices:number[]=[];
 for(let ring=0;ring<rings.length-1;ring++){
  for(let face=0;face<sides;face++){
   const a=ring*sides+face,b=ring*sides+(face+1)%sides;
   const material=ring<=1?0:ring===2?face+1:4;
   geometry.addGroup(indices.length,6,material);
   indices.push(a,b,b+sides,a,b+sides,a+sides);
  }
 }
 const last=(rings.length-1)*sides;
 geometry.addGroup(indices.length,6,4);
 indices.push(2,1,0,last,last+1,last+2);
 geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 geometry.setIndex(indices);
 geometry.computeVertexNormals();
 return geometry;
}
function shellStripes(){
 const stripe=new T.BufferGeometry();
 const vertices:number[]=[];
 for(let face=0;face<sides;face++){
  const first=corners[face],second=corners[(face+1)%sides];
  // A narrow angled highlight sits flush on each sloping face.
  for(const [along,up] of [[.20,.32],[.31,.34],[.60,.77],[.47,.72]]){
   const radius=T.MathUtils.lerp(rings[2].radius,rings[3].radius,up)+.002;
   const x=T.MathUtils.lerp(Math.sin(first),Math.sin(second),along)*radius;
   const z=T.MathUtils.lerp(Math.cos(first),Math.cos(second),along)*radius;
   const y=T.MathUtils.lerp(rings[2].y,rings[3].y,up);
   vertices.push(x,y,z);
  }
 }
 stripe.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 stripe.setIndex([0,1,2,0,2,3,4,5,6,4,6,7,8,9,10,8,10,11]);
 return stripe;
}
const stripes=shellStripes();
const stripeMaterial=new T.MeshBasicMaterial({color:CUTTLE_INK.light,toneMapped:false});
const shell=pyramidShell();
const foot=new T.CylinderGeometry(.049,.057,.048,6);
const bulb=new T.SphereGeometry(.040,10,6);
const chassis=new T.MeshBasicMaterial({color:'#35243b',toneMapped:false});
const bright=new T.Color(CUTTLE_INK.light),dim=new T.Color(CUTTLE_INK.body);
const floorContacts=[
 ...rings.flatMap(({radius,y})=>corners.map(angle=>new T.Vector3(Math.sin(angle)*radius,y,Math.cos(angle)*radius))),
 ...footCenters.flatMap(({x,z})=>Array.from({length:6},(_,i)=>{
  const angle=i*Math.PI/3;
  return new T.Vector3(x+Math.sin(angle)*.057,-.247,z+Math.cos(angle)*.057);
 }))
];

/** A three-sided ink canister with rubber feet and a visible fuse lamp. */
export class SplatBombModel{
 readonly group=new T.Group();
 private readonly lamp=new T.MeshBasicMaterial({color:bright,toneMapped:false});
 private readonly contact=new T.Vector3();
 constructor(){
  this.group.name='Pink splat bomb';
  const casing=new T.Mesh(shell,shellMaterials);
  casing.name='Triangular pyramid shell';
  const indicator=new T.Mesh(bulb,this.lamp);
  indicator.name='Fuse lamp';
  indicator.position.y=.232;
  this.group.add(casing,new T.Mesh(stripes,stripeMaterial),indicator);
  for(const center of footCenters){
   const pad=new T.Mesh(foot,chassis);
   pad.position.copy(center);
   this.group.add(pad);
  }
 }
 update(x:number,y:number,roll:number,age:number,landed:boolean,fuse:number,onSurface=landed){
  const yaw=landed?this.group.rotation.y:.32+age*3.1;
  this.group.rotation.set(landed?0:.22*Math.sin(age*8),yaw,roll);
  let height=.247;
  if(onSurface){
   let low=0;
   for(const contact of floorContacts)low=Math.min(low,this.contact.copy(contact).applyQuaternion(this.group.quaternion).y);
   height=-low;
  }
  this.group.position.set(x,y+height,2.3);
  const pulse=landed?.5+.5*Math.sin(Math.max(0,fuse)*(fuse<.35?50:21)):1;
  this.lamp.color.copy(dim).lerp(bright,pulse);
 }
 dispose(){
  this.group.removeFromParent();
  this.lamp.dispose();
 }
}
