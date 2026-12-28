import * as T from 'three';
import {BLAST_RADIUS,BOMB_PREVIEW_MAX_POINTS,traceBomb,type Bomb} from './bomb.ts';
import type {Block} from './physics.ts';
import {FRIENDLY_INK,type InkPalette} from './ink-palette.ts';

export class BombPreview {
 readonly group=new T.Group();
 private displayedLaunch:Bomb|null=null;
 private pathGeometry=new T.BufferGeometry();
 private positions=new T.BufferAttribute(new Float32Array(BOMB_PREVIEW_MAX_POINTS*3),3);
 private distances=new T.BufferAttribute(new Float32Array(BOMB_PREVIEW_MAX_POINTS),1);
 private pathMaterial=new T.LineDashedMaterial({color:FRIENDLY_INK.light,dashSize:.18,gapSize:.13,transparent:true,opacity:.96,
  depthTest:false,depthWrite:false,toneMapped:false});
 private endMaterial=new T.MeshBasicMaterial({color:FRIENDLY_INK.light,transparent:true,opacity:.87,depthTest:false,depthWrite:false,
  toneMapped:false,side:T.DoubleSide});
 private blastMaterial=new T.MeshBasicMaterial({color:FRIENDLY_INK.top,transparent:true,opacity:.28,depthTest:false,depthWrite:false,
  toneMapped:false,side:T.DoubleSide});
 private endRing=new T.Mesh(new T.RingGeometry(.27,.33,32),this.endMaterial);
 private blastRing=new T.Mesh(new T.RingGeometry(BLAST_RADIUS-.045,BLAST_RADIUS,80),this.blastMaterial);
 constructor(){
  this.pathGeometry.setAttribute('position',this.positions);
  this.pathGeometry.setAttribute('lineDistance',this.distances);
  const line=new T.Line(this.pathGeometry,this.pathMaterial);line.frustumCulled=false;
  this.group.add(line,this.endRing,this.blastRing);
  this.group.visible=false;
 }
 hide(){this.group.visible=false;}
 cancel(){this.displayedLaunch=null;this.hide();}
 /** Commit the last trajectory that was actually displayed, even if aim changes on release. */
 takeLaunch(){
  const launch=this.displayedLaunch;
  this.cancel();
  return launch?{...launch}:null;
 }
 show(initial:Bomb,blocks:Block[],canThrow:boolean,directHit:(bomb:Bomb)=>boolean,palette:InkPalette=FRIENDLY_INK){
  this.displayedLaunch={...initial};
  const {points,end}=traceBomb(this.displayedLaunch,blocks,directHit);
  let distance=0;
  points.forEach((point,i)=>{
   if(i)distance+=Math.hypot(point.x-points[i-1].x,point.y-points[i-1].y);
   this.positions.setXYZ(i,point.x,point.y+.23,3.3);this.distances.setX(i,distance);
  });
  this.positions.needsUpdate=true;this.distances.needsUpdate=true;
  this.pathGeometry.setDrawRange(0,points.length);
  this.endRing.position.set(end.x,end.y+.23,3.35);
  this.blastRing.position.set(end.x,end.y,3.28);
  const color=canThrow?palette.light:'#ff7287';
  this.pathMaterial.color.set(color);this.endMaterial.color.set(color);this.blastMaterial.color.set(canThrow?palette.top:color);
  this.group.visible=true;
 }
}
