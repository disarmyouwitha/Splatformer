// Moving monsters around a room and setting how far they patrol, for the block editor.
import type {Course,EnemySpawn} from './maps.ts';
import {patrolLimits} from './maps.ts';
import {enemyDeck,patrolEndpoints} from './level-data.ts';
import {roomPlatform} from './room-shape.ts';
import {quarterTurn} from './quarter-turn.ts';

const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
const tidy=(n:number)=>Math.round(n*1000)/1000+0;
export const snapHalf=(n:number)=>Math.round(n*2)/2;
const canHold=(course:Course,index:number)=>!(index===0&&course.ghostFloor)&&course.platforms[index][4]!=='glass';

/** How deep in the room a monster stands. Without a depth of its own it takes the middle of its platform. */
export function monsterDepth(course:Course,enemy:EnemySpawn){
 return enemy.z??roomPlatform(course,Math.max(0,enemyDeck(course,enemy))).z;
}
/** Stand a monster on a platform. Its patrol comes along, shortened where the platform ends. */
export function standOn(course:Course,enemy:EnemySpawn,index:number,x:number,z:number):EnemySpawn{
 const deck=roomPlatform(course,index),[left,top,width]=course.platforms[index];
 const side=Math.min(.18,width/2),{z:_,...rest}=enemy;
 const next:EnemySpawn={...rest,x:tidy(clamp(x,left+side,left+width-side)),y:top};
 // Paths up to 6 m deep are walked down the middle. Only wider floors have lanes to choose from.
 const depth=course.blockSize===1?z:deck.depth<=6?deck.z:clamp(z,deck.z-deck.depth/2+1,deck.z+deck.depth/2-1);
 if(course.blockSize===1||depth!==deck.z||enemyDeck(course,next)!==index)next.z=tidy(depth);
 const limits=patrolLimits(enemy),room={left:next.x-left,right:left+width-next.x};
 if(limits.left>room.left||limits.right>room.right){
  delete next.range;
  next.patrol={left:tidy(Math.min(limits.left,room.left)),right:tidy(Math.min(limits.right,room.right))};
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
/** Both ends of a patrol, where the monster really turns round. */
export const patrolSpan=(course:Course,enemy:EnemySpawn,margin:number)=>patrolEndpoints({...course,enemies:[enemy]},0,margin);
/** Move one end of a patrol. It cannot cross the monster or leave the platform. */
export function setPatrolEnd(course:Course,enemy:EnemySpawn,side:'left'|'right',x:number,margin:number):EnemySpawn{
 const span=patrolSpan(course,enemy,margin),index=enemyDeck(course,enemy);
 if(index<0)return enemy;
 const [left,,width]=course.platforms[index];
 span[side]=side==='left'?clamp(x,Math.min(left+margin,enemy.x),enemy.x):clamp(x,enemy.x,Math.max(left+width-margin,enemy.x));
 const {range:_,...rest}=enemy;
 return {...rest,patrol:{left:tidy(enemy.x-span.left),right:tidy(span.right-enemy.x)}};
}
