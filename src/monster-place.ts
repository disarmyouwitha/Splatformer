// Moving monsters around a room and setting how far they patrol, for the block editor.
import type {Course,EnemySpawn,PatrolLimits} from './maps.ts';
import {patrolLimits,unsupporting} from './maps.ts';
import {enemyDeck,patrolEndpoints} from './level-data.ts';
import {roomPlatform} from './room-shape.ts';
import {quarterTurn} from './quarter-turn.ts';

const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
const tidy=(n:number)=>Math.round(n*1000)/1000+0;
export const snapHalf=(n:number)=>Math.round(n*2)/2;
const canHold=(course:Course,index:number)=>!(index===0&&course.ghostFloor)&&!unsupporting(course.platforms[index][4]);

/** How deep in the room a monster stands. Without a depth of its own it takes the middle of its platform. */
export function monsterDepth(course:Course,enemy:EnemySpawn){
 return enemy.z??roomPlatform(course,Math.max(0,enemyDeck(course,enemy))).z;
}
/** Stand a monster on a platform. Its patrol comes along, shortened where the platform ends. */
export function standOn(course:Course,enemy:EnemySpawn,index:number,x:number,z:number):EnemySpawn{
 const deck=roomPlatform(course,index),[left,top,width]=course.platforms[index];
 const side=Math.min(.18,width/2),{z:_,...rest}=enemy;
 const next:EnemySpawn={...rest,x:tidy(clamp(x,left+side,left+width-side)),y:top};
 next.z=tidy(clamp(z,deck.z-deck.depth/2,deck.z+deck.depth/2));
 const limits=patrolLimits(enemy),far=deck.z-deck.depth/2;
 const room={left:next.x-left,right:left+width-next.x,back:next.z-far,front:far+deck.depth-next.z};
 if((['left','right','back','front'] as const).some(side=>(limits[side]??0)>room[side])){
  delete next.range;
  next.patrol=patrolOf(limits,side=>Math.min(limits[side]??0,room[side]));
 }
 return next;
}
/** The platform nearest a point of a flat view, as the 2D editor picks it. Overlapping ones go by depth. */
export function platformInView(course:Course,u:number,y:number,view:number,near:number){
 let best=-1,least=Infinity;
 for(const index of course.platforms.keys()){
  if(!canHold(course,index))continue;
  const deck=roomPlatform(course,index),at=quarterTurn(deck.x,deck.z,view);
  const wide=view%2?deck.depth:deck.width,deep=view%2?deck.width:deck.depth;
  const away=Math.hypot(Math.max(0,Math.abs(u-at.x)-wide/2),y-course.platforms[index][1])+Math.max(0,Math.abs(near-at.z)-deep/2)*.001;
  if(away<least){least=away;best=index;}
 }
 return best;
}
export type PatrolSide='left'|'right'|'back'|'front';
/** A patrol as it is saved. Without a walk from back to front, it says nothing about one. */
function patrolOf(limits:PatrolLimits,size:(side:PatrolSide)=>number):PatrolLimits{
 const [left,right,back,front]=(['left','right','back','front'] as const).map(side=>tidy(size(side)));
 return {...limits,left,right,...(back||front||limits.back!==undefined?{back,front}:{})};
}
/** Both ends of a patrol, where the monster really turns round: across the first view, and from back to front. */
export function patrolSpan(course:Course,enemy:EnemySpawn,margin:number){
 const {left,right}=patrolEndpoints({...course,enemies:[enemy]},0,margin),z=monsterDepth(course,enemy);
 const {back=0,front=0}=patrolLimits(enemy),index=enemyDeck(course,enemy);
 if(index<0)return {left,right,back:z,front:z};
 const deck=roomPlatform(course,index),far=deck.z-deck.depth/2+margin,near=deck.z+deck.depth/2-margin;
 return {left,right,back:Math.min(z,Math.max(far,z-back)),front:Math.max(z,Math.min(near,z+front))};
}
/** Move one end of a patrol. It cannot cross the monster or leave the platform. `at` is across the room, or its depth. */
export function setPatrolEnd(course:Course,enemy:EnemySpawn,side:PatrolSide,at:number,margin:number):EnemySpawn{
 const span=patrolSpan(course,enemy,margin),index=enemyDeck(course,enemy);
 if(index<0)return enemy;
 const deck=roomPlatform(course,index),deep=side==='back'||side==='front',own=deep?monsterDepth(course,enemy):enemy.x;
 const middle=deep?deck.z:deck.x,half=(deep?deck.depth:deck.width)/2-margin;
 span[side]=side==='left'||side==='back'?clamp(at,Math.min(middle-half,own),own):clamp(at,own,Math.max(middle+half,own));
 const {range:_,...rest}=enemy,z=monsterDepth(course,enemy);
 const size={left:enemy.x-span.left,right:span.right-enemy.x,back:z-span.back,front:span.front-z};
 return {...rest,patrol:patrolOf(patrolLimits(enemy),s=>size[s])};
}
