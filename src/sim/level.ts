/** The level being played: its room, crates, goals and spawn. */
import {exitOpen} from '../exit-rule.ts';
import type {Course} from '../maps.ts';
import {player} from '../physics.ts';
import {placed} from '../placed.ts';
import {Room} from '../room.ts';
import {Drain} from './drain.ts';
import {Props} from './props.ts';
import {Shield} from './shield.ts';
import {announce,game,p,setPlayer,toast,tuning} from './state.ts';

let current:Course;
export const course=()=>current;
export let room:Room;
export let props:Props;
export let shield:Shield;
/** Sets up a level from its file, seen from the first view. The runner and the monsters come after. */
export function setLevel(next:Course){
 current=next;
 room=new Room(next);
 props=new Props(next,room);
 const {x,y,z}=room.start;
 shield=new Shield(room,x,y,z);
 game.drains=(next.drains??[]).map(spawn=>new Drain(next,spawn,room));
 game.turnedDrains=false;game.viewTurn=0;
 bombObjectives.clear();
}
/** Puts a new runner in the room, at a place in the view being shown. */
export function placePlayer(x:number,y:number,z:number){setPlayer(placed(room,player(x,y,z)));}

export function protectedBySpawn(){return !p.dead&&(Math.abs(p.z-room.start.z)<1.25)&&shield.contains(p.x,p.y+.55);}

export const goals=()=>room.puzzles;
/** The way out is the last checkpoint. A level without checkpoints has none, and is free play. */
export const exitGoal=():ReturnType<typeof goals>[number]|undefined=>goals().at(-1);
export const goalDepth=(goal:{x:number;y:number;z?:number})=>goal.z??0;
export function goalInPlane(goal:{x:number;y:number;z?:number}){
 return !!p.ground&&room.goalOnSupport(p.ground,{...goal,z:goalDepth(goal)},!!tuning.fezDepth);
}
export function onLaunchPad(goal=exitGoal()){
 return !!goal&&!!p.ground&&goalInPlane(goal)&&Math.abs(p.x-goal.x)<.86&&Math.abs(p.y-goal.y)<.15;
}
export const bombObjectives=new Set<number>();
export function unlockBombMarker(index:number){
 if(bombObjectives.has(index))return;
 bombObjectives.add(index);
 announce({type:'secured',index});
 if(index===course().puzzles.length-1)toast('TARGET SECURED — REACH THE LAUNCH PAD');
 else if(index===game.checkpoint)toast('TARGET SECURED — REACH THE BEACON');
}
export function exitReady(){
 const guard=exitGoal()?.guard;
 return exitOpen(goals(),{checkpoint:game.checkpoint,gate:!course().gate?'none':props.gateOpen?'open':'locked',
  guardHp:guard===undefined?undefined:game.enemies[guard]?.hp,targetHit:bombObjectives.has(course().puzzles.length-1)});
}
