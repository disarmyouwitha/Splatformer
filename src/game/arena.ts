/** What the level is drawn with, apart from its blocks and ink. `level.ts` builds it; everything else only reads it. */
import * as T from 'three';
import type {CourseLaunchPad} from '../course-launch';
import {PropsView} from '../course-props';
import type {Block} from '../physics';
import {props,shield} from '../sim/level';
import {ShieldView} from '../spawn-shield';
import {modelLook,scene} from './stage';

export let propsView:PropsView,shieldView:ShieldView;
/** Crates, the door and the shield keep their own place, so a turn leaves them alone. */
export function showProps(){
 propsView?.root.removeFromParent();shieldView?.dispose();
 propsView=new PropsView(props,modelLook);shieldView=new ShieldView(shield,modelLook);
 scene.add(propsView.root,shieldView.group);
}
export let launchPad:CourseLaunchPad|undefined,spawnPad:CourseLaunchPad|undefined;
export function setLaunchPad(next:CourseLaunchPad){launchPad=next;}
export function setSpawnPad(pad:CourseLaunchPad){spawnPad=pad;}
export function clearPads(){launchPad?.dispose();launchPad=undefined;spawnPad?.dispose();}
export const roomBounds=new T.Box3(),roomCenter=new T.Vector3();
/** What each block is drawn with, so it can be tinted. */
export const blockPanels=new Map<Block,{materials:T.MeshBasicMaterial[];colors:T.Color[];slab:T.Mesh;edges:T.Group}>();
export const bombMarkers=new Map<number,{material:T.MeshBasicMaterial;ring:T.Mesh;locked:T.Sprite;unlocked:T.Sprite}>();
export function showBombSecured(index:number){
 const mark=bombMarkers.get(index);
 if(mark){mark.material.color.setHex(0x76f5d6);mark.locked.visible=false;mark.unlocked.visible=true;}
}
