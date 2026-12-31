/** How monsters and their drains look. The rules in `src/sim` say where they are and what they do. */
import * as T from 'three';
import {mesh} from '../actors';
import {droneArt} from '../chamber-art';
import {enemyMaterial} from '../combat-art';
import {hasEnemyModel} from '../enemy-model';
import {enemyStats,isSalmon} from '../enemy-stats';
import {createEnemyVisual} from '../enemy-visual';
import {HOSTILE_INK} from '../ink-palette';
import {DrainView} from '../sewer-drain';
import type {Drain} from '../sim/drain';
import {hover} from '../sim/enemies';
import {course,room} from '../sim/level';
import {game,tuning,type Enemy} from '../sim/state';
import {cameraOrbit,flatSide} from './camera';
import {hostileInkMat,salmonInkMat} from './paint';
import {modelLook,scene} from './stage';

type Shown={root:T.Group;visual:ReturnType<typeof createEnemyVisual>;bar:T.Mesh;warning:T.Line};
const monsters=new Map<Enemy,Shown>(),drains=new Map<Drain,DrainView>();
const droneMat=droneArt();
function show({kind}:Enemy):Shown{
 const stats=enemyStats[kind],root=new T.Group();
 const visual=createEnemyVisual(kind,(isSalmon(kind)||hasEnemyModel(kind))?salmonInkMat:kind==='drone'?droneMat:enemyMaterial(kind),
  modelLook);
 visual.body.position.z=0;
 const bar=mesh(new T.PlaneGeometry(stats.width*.8,.09),isSalmon(kind)||kind==='maws'||kind==='scrapper'?salmonInkMat:hostileInkMat,0,
  stats.height+.14,0);
 const warning=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),
  new T.LineBasicMaterial({color:HOSTILE_INK.light,transparent:true,opacity:.75}));
 root.add(visual.body,bar,warning);scene.add(root);
 return {root,visual,bar,warning};
}
export function clearMonsters(){
 for(const {root} of monsters.values())root.removeFromParent();
 for(const view of drains.values())view.dispose();
 monsters.clear();drains.clear();
}
function draw(e:Enemy,{root,visual,bar,warning}:Shown){
 // While monsters hold the view, they draw in front of the scenery so none is missed. Once turning is free, walls hide them.
 root.position.set(e.x,e.y+hover(e),flatSide()&&!tuning.turnFreely?room.foregroundDepth:e.z);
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
 if(!root.visible)return;
 visual.update({speed:e.moving&&e.speed!==undefined?e.speed*e.direction:undefined,cameraYaw:cameraOrbit,rise:e.rise,stunned:e.stun>0,
  time:game.elapsed+e.home.x*.13,moving:e.moving,aim:e.aimAngle,direction:e.direction,attackTime:e.attackTime,attackSlot:e.attackSlot,
  hitTime:e.hitTime,hp:e.hp,deathTime:e.deathTime});
}
export function drawMonsters(){
 for(const d of game.drains){
  let view=drains.get(d);
  if(!view){drains.set(d,view=new DrainView(d,course().blockSize===1,modelLook));scene.add(view.group);}
  view.draw(game.elapsed,flatSide()?room.foregroundDepth-.1:d.z);
 }
 for(const e of game.enemies){
  let view=monsters.get(e);
  if(!view)monsters.set(e,view=show(e));
  draw(e,view);
 }
}
