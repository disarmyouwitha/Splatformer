/** How monsters and their drains look. The rules in `src/sim` say where they are and what they do. */
import * as T from 'three';
import {mesh} from '../actors';
import {droneArt} from '../chamber-art';
import {enemyMaterial} from '../combat-art';
import {hasEnemyModel} from '../enemy-model';
import {enemyStats,isSalmon} from '../enemy-stats';
import {createEnemyVisual,leanOf} from '../enemy-visual';
import {HOSTILE_INK} from '../ink-palette';
import {DrainView} from '../sewer-drain';
import type {Drain} from '../sim/drain';
import {hover} from '../sim/enemies';
import {room} from '../sim/level';
import {game,type Enemy} from '../sim/state';
import {cameraOrbit,flatSide,turnAhead} from './camera';
import {covered,HiddenShape,markShown,monsterTint} from '../support-silhouette';
import {hostileInkMat,salmonInkMat} from './paint';
import {actors,modelLook,scene} from './stage';

/** `yaw` is how far its model is turned in `view`, and `swing` what is left of that from before the room turned. */
type Shown={root:T.Group;stand:T.Group;yaw:number;swing:number;view:number;visual:ReturnType<typeof createEnemyVisual>;bar:T.Mesh;warning:T.Line;hidden:HiddenShape};
const monsters=new Map<Enemy,Shown>(),drains=new Map<Drain,DrainView>();
const droneMat=droneArt();
function show({kind}:Enemy):Shown{
 const stats=enemyStats[kind],root=new T.Group(),stand=new T.Group();
 const visual=createEnemyVisual(kind,(isSalmon(kind)||hasEnemyModel(kind))?salmonInkMat:kind==='drone'?droneMat:enemyMaterial(kind),
  modelLook);
 visual.body.position.z=0;
 const bar=mesh(new T.PlaneGeometry(stats.width*.8,.09),isSalmon(kind)||kind==='maws'||kind==='scrapper'?salmonInkMat:hostileInkMat,0,
  stats.height+.14,0);
 const warning=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),
  new T.LineBasicMaterial({color:HOSTILE_INK.light,transparent:true,opacity:.75}));
 stand.add(visual.body);root.add(stand,bar,warning);scene.add(root);
 const hidden=new HiddenShape(monsterTint);scene.add(hidden.group);
 return {root,stand,visual,bar,warning,hidden,yaw:0,swing:0,view:-1};
}
export function clearMonsters(){
 for(const {root,hidden} of monsters.values()){root.removeFromParent();hidden.group.removeFromParent();}
 for(const view of drains.values())view.dispose();
 monsters.clear();drains.clear();
}
/** Turns the model to face the way the monster does. While the room turns, it keeps still in the room and eases into its pose. */
function face(e:Enemy,shown:Shown){
 const lean=leanOf(e.kind);
 if(!lean)return;
 const yaw=e.facing==='toward'?0:e.facing==='away'?Math.PI:e.direction*lean;
 if(shown.view!==room.view){
  const turned=shown.view<0?0:(room.view-shown.view+4)%4;
  const before=shown.yaw-(turned===3?-1:turned)*Math.PI/2-yaw;
  shown.swing=turned?Math.atan2(Math.sin(before),Math.cos(before)):0;
  shown.view=room.view;
 }
 shown.yaw=yaw+shown.swing*turnAhead;
 shown.stand.rotation.y=shown.yaw-e.direction*lean;
}
function draw(e:Enemy,shown:Shown){
 const {root,stand,visual,bar,warning}=shown;
 root.position.set(e.x,e.y+hover(e),e.z);
 const alive=e.hp>0;
 root.visible=alive||e.deathTime>0;
 bar.visible=alive&&(e.kind!=='maws'||e.exposed>0);
 bar.scale.x=e.hp/enemyStats[e.kind].hp;
 warning.visible=alive&&!!e.warning;
 if(e.warning){
  const {fromX,fromY,x,y}=e.warning,pos=warning.geometry.attributes.position;
  pos.setXYZ(0,fromX,fromY,0);
  pos.setXYZ(1,x,y,0);
  pos.needsUpdate=true;
  warning.geometry.computeBoundingSphere();
 }
 if(!root.visible){shown.hidden.group.clear();return;}
 face(e,shown);
 visual.update({speed:e.moving&&e.speed!==undefined?e.speed*e.direction:undefined,cameraYaw:cameraOrbit-stand.rotation.y,rise:e.rise,stunned:e.stun>0,
  time:game.elapsed+e.home.x*.13,moving:e.moving,aim:e.aimAngle,direction:e.direction,attackTime:e.attackTime,attackSlot:e.attackSlot,
  hitTime:e.hitTime,hp:e.hp,deathTime:e.deathTime});
 silhouette(e,shown);
}
/** In the side view, a monster behind something shows as a dark shape, as she does. */
function silhouette(e:Enemy,{root,stand,hidden}:Shown){
 const {width,height}=enemyStats[e.kind],behind=root.visible&&flatSide()&&covered(room,e.x,e.y,e.z,width/2,height);
 if(behind){markShown(actors.group);markShown(stand);}
 hidden.show(stand,behind,0);
}
export function drawMonsters(){
 for(const d of game.drains){
  let view=drains.get(d);
  if(!view){drains.set(d,view=new DrainView(d,modelLook));scene.add(view.group);}
  view.draw(game.elapsed,flatSide()?room.foregroundDepth-.1:d.z);
 }
 for(const e of game.enemies){
  let view=monsters.get(e);
  if(!view)monsters.set(e,view=show(e));
  draw(e,view);
 }
}
