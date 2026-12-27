import * as T from 'three';

export const diveDuration=.12;
export const emergeDuration=.18;
const {smoothstep,lerp}=T.MathUtils;

// Both meshes share the character's floor pivot. The hybrid's Curl target
// was baked from the supplied spine, arm and leg bones.
export class InklingTransform{
 readonly group=new T.Group();
 readonly parts:T.Mesh[]=[];
 private readonly dropShape=new T.SphereGeometry(1,8,6);
 private readonly dropInk=new T.MeshStandardMaterial({color:'#ff7224',roughness:.26});
 private readonly drops=Array.from({length:16},()=>new T.Mesh(this.dropShape,this.dropInk));
 get formVisible(){return this.blob.visible||this.hybrid.visible;}
 private readonly blob:T.Group;
 private readonly hybrid:T.Group;
 constructor(blob:T.Group,hybrid:T.Group){
  this.blob=blob;
  this.hybrid=hybrid;
  this.group.add(hybrid);
  this.group.add(blob);
  this.group.position.z=1.62;
  this.group.visible=false;
  this.group.traverse(part=>{
   if(!(part instanceof T.Mesh))return;
   this.parts.push(part);
   const material=part.material as T.MeshStandardMaterial;
   if(material.name==='Ink')material.color.set('#ff7224');
  });
  this.group.add(...this.drops);
 }
 setInk(color:string){this.dropInk.color.set(color);}
 show(progress:number,entering:boolean,facing:number,angle:number,scale:number,withBlob:boolean){
  const hybridEnd=withBlob?.42:.32;
  const blobEnd=withBlob?.72:hybridEnd;
  const hybridStart=withBlob?.19:0;
  const blob=withBlob&&(entering?progress>=hybridEnd:progress<hybridStart);
  const forming=progress<(entering?blobEnd:hybridEnd);
  this.group.visible=true;
  this.group.scale.set(facing*scale,scale,scale);
  this.blob.visible=forming&&blob;
  this.hybrid.visible=forming&&!blob;
  const splash=entering?progress:Math.max(0,(progress-hybridEnd)/(1-hybridEnd));
  for(const [i,drop] of this.drops.entries()){
   const side=i%2?1:-1;
   const strand=Math.floor(i/2);
   const t=T.MathUtils.clamp((splash-.035*(strand%3))/.93,0,1);
   const arc=Math.sin(t*Math.PI);
   const size=(.022+.009*(strand%4))*arc;
   const spread=.48+.09*((strand*3+i%2)%5);
   const lift=(entering?.24:.38)+.09*((strand*5+i%2)%6);
   const origin=entering?.38:.48+.12*(strand%5);
   drop.visible=size>.002;
   drop.position.set(side*(.16+spread*t),origin*(1-t)+lift*arc,.12+.06*(strand%4));
   drop.scale.set(size,size*(1.25+.28*(strand%3)),size);
   drop.rotation.z=-side*(.5+1.2*t);
  }
  if(blob){
   const lift=entering?1-smoothstep(progress,hybridEnd,blobEnd):smoothstep(progress,0,hybridStart);
   this.blob.rotation.y=angle;
   this.blob.position.y=lerp(.18,.37,lift);
   this.blob.scale.set(1.12-.18*lift,.5+.59*lift,1.65-.67*lift);
  }else{
   const curl=entering?smoothstep(progress,0,hybridEnd):1-smoothstep(progress,hybridStart,hybridEnd);
   this.hybrid.rotation.y=angle;
   this.hybrid.scale.set(1.16,1.12-.39*curl,1.16);
   this.hybrid.position.z=-.08*curl;
   for(const part of this.parts)if(part.morphTargetInfluences)part.morphTargetInfluences[0]=curl;
  }
 }
 dispose(){
  for(const part of this.parts)part.geometry.dispose();
  this.dropShape.dispose();
  this.dropInk.dispose();
  this.group.removeFromParent();
 }
}
