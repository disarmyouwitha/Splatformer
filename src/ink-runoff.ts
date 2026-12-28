import * as T from 'three';
import {inkUniforms} from './ink-finish';
import {activeInkMaterial,inkCoatMaterials,tintInkCoat} from './ink-coating';
import {FRIENDLY_INK,HOSTILE_INK,SALMON_INK} from './ink-palette';
import {sample,type Block,type Face} from './physics';

// The moving beads are cosmetic. Only the normal impact paints collision cells.
export class InkRunoff{
 private readonly group=new T.Group();
 private readonly materials=[FRIENDLY_INK,HOSTILE_INK,SALMON_INK].map((ink,i)=>inkCoatMaterials(ink.top,i===0));
 private readonly bead=new T.SphereGeometry(1,12,8);
 private readonly drops:{mesh:T.Mesh;block:Block;face:Face;at:number;age:number;length:number;speed:number;targetX:number;
  owner:number}[]=[];
 constructor(scene:T.Scene){scene.add(this.group);}
 tint(color:string){tintInkCoat(this.materials[0],color);}
 clear(){
  this.group.clear();
  this.drops.length=0;
 }
 splash(block:Block,face:Face,at:number,owner=1,surfaceZ=1.69){
  if(inkUniforms.inkFinish.value<0||!block.paintable||face==='bottom')return;
  const top=face==='top';
  const end=top?block.w:block.h;
  for(let i=0;i<3;i++){
   const offset=T.MathUtils.clamp(at+(i-1)*.22,.06,end-.06);
   if(sample(block,face,offset)!==owner)continue;
   if(this.drops.length>=72)this.group.remove(this.drops.shift()!.mesh);
   const mesh=new T.Mesh(this.bead,activeInkMaterial(this.materials[owner-1]));
   const x=top?block.x+offset:face==='left'?block.x-.045:block.x+block.w+.045;
   const y=block.y+(top?block.h:offset);
   const corner=top&&Math.min(offset,end-offset)<.45;
   const targetX=corner?(offset<end/2?block.x-.055:block.x+block.w+.055):x;
   mesh.position.set(x,y,surfaceZ);
   this.group.add(mesh);
   const length=Math.min(top ? .65 : offset,.38+Math.random()*.74);
   this.drops.push({mesh,block,face,at:offset,age:0,length,targetX,owner,speed:.7+Math.random()*.75});
  }
 }
 update(dt:number){
  for(let i=this.drops.length-1;i>=0;i--){
   const drop=this.drops[i];
   const {mesh,block,face,at,length,speed,targetX,owner}=drop;
   drop.age+=dt;
   if(drop.age>1.9||inkUniforms.inkFinish.value<0||sample(block,face,at)!==owner){
    this.group.remove(mesh);this.drops.splice(i,1);continue;
   }
   mesh.material=activeInkMaterial(this.materials[owner-1]);
   const t=Math.min(1,drop.age*speed);
   const along=face==='top'?block.x+at:targetX;
   const turnsCorner=along!==targetX;
   const slide=turnsCorner?T.MathUtils.smoothstep(t,0,.4):1;
   const fall=turnsCorner?Math.max(0,(t-.23)/.77):t;
   const run=length*fall*fall;
   mesh.position.x=T.MathUtils.lerp(along,targetX,slide);
   const fade=1-T.MathUtils.smoothstep(drop.age,1.35,1.9);
   const stretch=Math.min(run,.22)*Math.sin(t*Math.PI);
   mesh.position.y=block.y+(face==='top'?block.h:at)-run;
   mesh.scale.set(.054*fade,(.075+stretch)*fade,.035);
  }
 }
}
