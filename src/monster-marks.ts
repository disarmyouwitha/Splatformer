// The monsters as the block editor shows them: the game's own art, with bars and arrows for the patrols: one across the room, one from back to front.
import * as T from 'three';
import {isSalmon,enemyStats} from './enemy-stats';
import {createEnemyVisual} from './enemy-visual';
import {hasEnemyModel} from './enemy-model';
import {enemyMaterial} from './combat-art';
import type {EnemyKind,EnemySpawn} from './maps';
import type {PatrolSide} from './monster-place';

/** How far from a platform's end each kind turns round, as in the game. */
export const patrolMargin=(kind:EnemyKind)=>isSalmon(kind)?enemyStats[kind].width*.38:kind==='scrapper'?.82:kind==='maws'?.15:0;
export type MonsterHit={index:number;side?:PatrolSide;distance:number};
type Shown={enemy:EnemySpawn;held:boolean;z:number;span:Record<PatrolSide,number>;chosen:boolean};
type Mark={kind:EnemyKind;group:T.Group;visual:ReturnType<typeof createEnemyVisual>;body:T.Mesh;bar:T.Mesh;deep:T.Mesh;halo:T.Mesh;
 arrows:Record<PatrolSide,T.Group>;turns:boolean};

const plain=(color:string,
 opacity=1)=>new T.MeshBasicMaterial({color,transparent:true,opacity,depthTest:false,depthWrite:false,toneMapped:false});
const quiet=plain('#b26cff',.45),bright=plain('#ffd65c'),deeper=plain('#5ce6ff'),lost=plain('#ff5a4d',.8),hidden=new T.MeshBasicMaterial();
const cube=new T.BoxGeometry(1,1,1),cone=new T.ConeGeometry(.5,1,16),grip=new T.SphereGeometry(1.1,10,8),
 ring=new T.TorusGeometry(1,.07,8,32);

export class MonsterMarks{
 readonly group=new T.Group();
 private readonly marks:Mark[]=[];

 private make(kind:EnemyKind):Mark{
  const group=new T.Group(),stats=enemyStats[kind];
  const visual=createEnemyVisual(kind,isSalmon(kind)||hasEnemyModel(kind)?quiet:enemyMaterial(kind));
  visual.body.position.z=0;
  const body=new T.Mesh(cube,hidden);body.visible=false;
  body.scale.set(Math.max(1.5,stats.width),Math.max(1.4,stats.height),Math.max(1.5,stats.width*.8));body.position.y=body.scale.y/2;
  const bar=new T.Mesh(cube,quiet),deep=new T.Mesh(cube,quiet),halo=new T.Mesh(ring,bright);
  halo.rotation.x=Math.PI/2;halo.scale.setScalar(Math.max(.8,stats.width*.55));halo.position.y=.1;
  bar.renderOrder=deep.renderOrder=halo.renderOrder=6;
  const arrow=(way:-1|1,intoDepth=false)=>{
   const holder=new T.Group(),tip=new T.Mesh(cone,intoDepth?deeper:bright),zone=new T.Mesh(grip,hidden);
   tip.rotation.z=-way*Math.PI/2;tip.position.x=way*.5;tip.renderOrder=7;
   zone.visible=false;zone.position.x=way*.5;holder.add(tip,zone);
   // Right is towards the front.
   if(intoDepth)holder.rotation.y=-Math.PI/2;
   return holder;
  };
  const arrows={left:arrow(-1),right:arrow(1),back:arrow(-1,true),front:arrow(1,true)};
  group.add(visual.body,body,bar,deep,halo,...Object.values(arrows));
  this.group.add(group);
  return {kind,group,visual,body,bar,deep,halo,arrows,turns:!isSalmon(kind)&&!hasEnemyModel(kind)};
 }
 /** A flat view only shows the patrol that runs across it. */
 show(list:readonly Shown[],flatView?:number){
  const across=flatView===undefined||flatView%2===0,into=flatView===undefined||flatView%2===1;
  while(this.marks.length>list.length)this.marks.pop()!.group.removeFromParent();
  for(const [index,{enemy,held,z,span,chosen}] of list.entries()){
   if(this.marks[index]?.kind!==enemy.kind){this.marks[index]?.group.removeFromParent();this.marks[index]=this.make(enemy.kind);}
   const {group,bar,deep,halo,arrows}=this.marks[index],reach=enemyStats[enemy.kind].width*.5;
   group.position.set(enemy.x,enemy.y,z);
   const from=span.left-enemy.x,to=span.right-enemy.x,back=span.back-z,front=span.front-z;
   bar.visible=held?to-from>.05&&across:true;
   deep.visible=held&&front-back>.05&&into;
   deep.material=chosen?deeper:quiet;
   deep.position.set(0,.12,(back+front)/2);deep.scale.set(chosen?.5:.25,.12,front-back);
   bar.material=!held?lost:chosen?bright:quiet;
   if(held){bar.position.set((from+to)/2,.12,0);bar.scale.set(to-from,.12,chosen?.5:.25);}
   else{bar.position.set(0,1,0);bar.scale.set(1.6,.16,.16);}
   halo.visible=chosen;
   arrows.left.visible=arrows.right.visible=chosen&&held&&across;
   arrows.back.visible=arrows.front.visible=chosen&&held&&into;
   // A monster that stands still keeps its arrows clear of its body.
   arrows.left.position.set(Math.min(from,-reach),.35,0);arrows.right.position.set(Math.max(to,reach),.35,0);
   arrows.back.position.set(0,.35,Math.min(back,-reach));arrows.front.position.set(0,.35,Math.max(front,reach));
  }
  this.group.updateMatrixWorld(true);
 }
 pick(ray:T.Raycaster):MonsterHit|undefined{
  for(const [index,{arrows}] of this.marks.entries())for(const side of ['left','right','back','front'] as const){
   if(!arrows[side].visible)continue;
   const hit=ray.intersectObject(arrows[side].children[1])[0];
   if(hit)return {index,side,distance:hit.distance};
  }
  let best:MonsterHit|undefined;
  for(const [index,{body}] of this.marks.entries()){
   const hit=ray.intersectObject(body)[0];
   if(hit&&(!best||hit.distance<best.distance))best={index,distance:hit.distance};
  }
  return best;
 }
 animate(time:number,yaw:number,reach:number){
  for(const {visual,arrows,turns,kind} of this.marks){
   visual.update({time,cameraYaw:yaw,moving:false,aim:0,direction:-1,attackTime:0,attackSlot:0,hitTime:0,hp:enemyStats[kind].hp,deathTime:0,
    exposed:1,rise:1} as Parameters<typeof visual.update>[0]);
   // Flat sprites turn to the camera.
   if(turns)visual.body.rotation.y=yaw;
   for(const side of Object.values(arrows))side.scale.setScalar(T.MathUtils.clamp(reach,.7,2.2));
  }
 }
}
