/** The level as it stands: its room, props, pads and goals. `level.ts` builds it; everything else only reads it. */
import * as T from 'three';
import {exitOpen} from '../exit-rule';
import {type Room} from '../room';
import {type SpawnShield} from '../spawn-shield';
import {type Block} from '../physics';
import {type CourseProps} from '../course-props';
import {type CourseLaunchPad} from '../course-launch';
import {physicsConsole,toast} from './page';
import {p,game} from './state';
import {course} from './campaign';

export let room:Room;
export let courseProps:CourseProps;
export let launchPad:CourseLaunchPad|undefined,spawnPad:CourseLaunchPad|undefined;
export let spawnShield:SpawnShield;
export function setRoom(next:Room){room=next;}
export function setCourseProps(next:CourseProps){courseProps=next;}
export function setLaunchPad(next:CourseLaunchPad){launchPad=next;}
export function setSpawn(pad:CourseLaunchPad,shield:SpawnShield){spawnPad=pad;spawnShield=shield;}
export function clearPads(){
 launchPad?.dispose();launchPad=undefined;spawnPad?.dispose();spawnShield?.dispose();
}
export const roomBounds=new T.Box3(),roomCenter=new T.Vector3();
/** What each block is drawn with, so it can be tinted. */
export const blockPanels=new Map<Block,{materials:T.MeshBasicMaterial[];colors:T.Color[];slab:T.Mesh;edges:T.Group}>();

/** The lane the runner is in: how deep into the room, seen from this side. */
export const playDepth=()=>p.z;
export function protectedBySpawn(){return !p.dead&&(Math.abs(playDepth()-room.start.z)<1.25)&&spawnShield.contains(p.x,p.y+.55);}

export const goals=()=>room.puzzles;
export const exitGoal=()=>goals().at(-1)!;
export const goalDepth=(goal:{x:number;y:number;z?:number})=>goal.z??0;
export function goalInPlane(goal:{x:number;y:number;z?:number}){
 return !!p.ground&&room.goalOnSupport(p.ground,{...goal,z:goal.z??0},!!physicsConsole.settings.fezDepth);
}
export const bombObjectives=new Set<number>();
export const bombMarkers=new Map<number,{material:T.MeshBasicMaterial;ring:T.Mesh;locked:T.Sprite;unlocked:T.Sprite}>();
export function showBombSecured(index:number){
 const mark=bombMarkers.get(index);
 if(mark){mark.material.color.setHex(0x76f5d6);mark.locked.visible=false;mark.unlocked.visible=true;}
}
export function unlockBombMarker(index:number){
 if(bombObjectives.has(index))return;
 bombObjectives.add(index);
 showBombSecured(index);
 if(index===course().puzzles.length-1)toast('TARGET SECURED — REACH THE LAUNCH PAD');
 else if(index===game.checkpoint)toast('TARGET SECURED — REACH THE BEACON');
}
export function exitReady(){
 const guard=exitGoal()?.guard;
 return exitOpen(goals(),{checkpoint:game.checkpoint,gate:!course().gate?'none':courseProps.gateOpen?'open':'locked',
  guardHp:guard===undefined?undefined:game.enemies[guard]?.hp,targetHit:bombObjectives.has(course().puzzles.length-1)});
}
