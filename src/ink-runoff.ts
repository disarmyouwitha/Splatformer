import * as T from 'three';
import {inkUniforms,styleInk} from './ink-finish';
import {FRIENDLY_INK} from './ink-palette';
import {sample,type Block,type Face} from './physics';

// The moving beads are cosmetic. Only the normal impact paints collision cells.
export class InkRunoff{
 private readonly group=new T.Group();
 private readonly material=styleInk(new T.MeshBasicMaterial({color:FRIENDLY_INK.top,toneMapped:false}));
 private readonly bead=new T.SphereGeometry(1,12,8);
 private readonly drops:{mesh:T.Mesh;block:Block;face:Face;at:number;age:number;length:number;speed:number}[]=[];
 constructor(scene:T.Scene){scene.add(this.group);}
 clear(){
  this.group.clear();
  this.drops.length=0;
 }
 splash(block:Block,face:Face,at:number){
  if(inkUniforms.inkFinish.value!==4||!block.paintable||face==='bottom')return;
  const top=face==='top';
  const end=top?block.w:block.h;
  for(let i=0;i<3;i++){
   const offset=T.MathUtils.clamp(at+(i-1)*.22,.06,end-.06);
   if(sample(block,face,offset)!==1)continue;
   if(this.drops.length>=72)this.group.remove(this.drops.shift()!.mesh);
   const mesh=new T.Mesh(this.bead,this.material);
   const x=top?block.x+offset:face==='left'?block.x-.045:block.x+block.w+.045;
   const y=block.y+(top?block.h:offset);
   mesh.position.set(x,y,1.69);
   this.group.add(mesh);
   const length=Math.min(top ? .65 : offset,.38+Math.random()*.74);
   this.drops.push({mesh,block,face,at:offset,age:0,length,speed:.7+Math.random()*.75});
  }
 }
 update(dt:number){
  for(let i=this.drops.length-1;i>=0;i--){
   const drop=this.drops[i];
   const {mesh,block,face,at,length,speed}=drop;
   drop.age+=dt;
   if(drop.age>1.9||inkUniforms.inkFinish.value!==4||sample(block,face,at)!==1){
    this.group.remove(mesh);this.drops.splice(i,1);continue;
   }
   const t=Math.min(1,drop.age*speed);
   const run=length*t*t;
   const fade=1-T.MathUtils.smoothstep(drop.age,1.35,1.9);
   const stretch=Math.min(run,.22)*Math.sin(t*Math.PI);
   mesh.position.y=block.y+(face==='top'?block.h:at)-run;
   mesh.scale.set(.054*fade,(.075+stretch)*fade,.035);
  }
 }
}
