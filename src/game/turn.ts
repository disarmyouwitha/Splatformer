/** Turning the room a quarter, and the monsters that hold the view. */
import {turnLock,type TurnLock} from '../room-spots';
import {enemyStats} from '../combat-art';
import {el,physicsConsole,toast} from './page';
import {p,game} from './state';
import {room} from './arena';
import {sideSight,startTurn,refuseTurn,resetCamera} from './camera';
import {turnEnemy} from './enemies';
import {rebuild} from './level';

const lockToggle=el('view-turn-lock') as HTMLInputElement;
const lockKey='splatformer.four-corners.turn-lock';
try{lockToggle.checked=localStorage.getItem(lockKey)!=='0';}catch{}
lockToggle.onchange=()=>{
 try{localStorage.setItem(lockKey,lockToggle.checked?'1':'0');}catch{}
 lockToggle.blur();
};
/** The lock is only mentioned once the player tries to turn. */
let lockNotice=0,triedTurn=false;
/** Whether monsters are holding this view, judged by what the side view shows. */
function findTurnLock():TurnLock{
 if(!lockToggle.checked||game.launch)return undefined;
 const living=game.enemies.filter(e=>e.hp>0).map(e=>({x:e.x,y:e.y,z:e.z,...enemyStats[e.kind]}));
 // A drain that is opening counts as the monsters it is about to drop.
 for(const d of game.drains)if(d.opening)living.push({x:d.x,y:d.spawn.y,z:d.z,...enemyStats[d.spawn.kind]});
 const {here,width,height}=sideSight();
 return turnLock(living,here,{x:room.z,y:p.y+2.25,width,height});
}
export function updateTurnLock(dt:number){
 turnHome();
 game.refusedTurn=Math.max(0,game.refusedTurn-dt);
 // Hold on briefly, so a monster pacing at the edge does not flicker the lock.
 const found=findTurnLock(),was=game.viewLock;
 if(found){game.viewLock=found;game.lockLinger=.35;}
 // Falling away from monsters does not count as beating them.
 else if(!lockToggle.checked||((p.ground||p.wall)&&!p.dead&&(game.lockLinger-=dt)<=0))game.viewLock=undefined;
 if(game.viewLock||!lockToggle.checked)game.unlockedFor=0;
 else if(was&&triedTurn)game.unlockedFor=1.3;
 else game.unlockedFor=Math.max(0,game.unlockedFor-dt);
 lockNotice=Math.max(0,lockNotice-dt);
 if(!game.viewLock){lockNotice=0;triedTurn=false;}
 const badge=el('turn-lock');
 badge.hidden=!game.active||!!game.launch||!(game.viewLock?lockNotice:game.unlockedFor);
 badge.dataset.state=game.viewLock??'open';
 badge.dataset.refused=String(game.refusedTurn>0);
 const title=game.viewLock?'VIEW LOCKED':'VIEW UNLOCKED';
 if(el('turn-lock-title').textContent!==title)el('turn-lock-title').textContent=title;
 const reason=game.viewLock?'Monsters are waiting around the corner':'Free to turn';
 if(el('turn-lock-reason').textContent!==reason)el('turn-lock-reason').textContent=reason;
 for(const id of ['view-left','view-right'])el(id).setAttribute('aria-disabled',String(!!game.viewLock));
}
export function turnView(dir:-1|1){
 if(!game.active||game.launch||p.dead||game.viewTurn>0)return;
 if(game.viewLock||findTurnLock()){
  lockNotice=2;triedTurn=true;
  refuseTurn(dir);
  return;
 }
 const before={x:p.x,z:room.z};
 const centered=room.rotate(p,dir,!!physicsConsole.settings.centerOnTurn);
 for(const e of game.enemies)turnEnemy(e,dir);
 game.turnedDrains=true;
 startTurn(before,dir,centered);
 rebuild(true);
 game.cameraX=p.x;
 game.centerAimDirection=p.facing;
 const side=['South','East','North','West'][room.view];
 el('view-heading').textContent=side+' view';
}
/** Back to the side view from the South at its normal zoom. Monsters that lock the view keep the room where it is. */
export function resetView(){
 resetCamera();
 toast('CAMERA RESET');
 turningHome=true;turnHome();
}
let turningHome=false;
/** One quarter at a time, the short way round. */
function turnHome(){
 if(!turningHome||game.viewTurn>0)return;
 const from=room.view;
 if(from)turnView(from===1?-1:1);
 turningHome=room.view!==from;
}
el('view-left').onclick=()=>turnView(-1);
el('view-right').onclick=()=>turnView(1);
