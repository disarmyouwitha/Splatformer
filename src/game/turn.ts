/** Turning the view: what the player sees and hears of it. */
import {room} from '../sim/level';
import {game,p} from '../sim/state';
import {findTurnLock,stepTurnLock,turnRoom} from '../sim/turn';
import {propsView} from './arena';
import {refuseTurn,resetCamera,startTurn} from './camera';
import {display} from './display';
import {clearEffects,drawLevel} from './level';
import {el,toast} from './page';

/** The lock is only mentioned once the player tries to turn. */
let lockNotice=0,triedTurn=false;
/** One step of the game, whether or not the room is turning. */
export function stepTurns(dt:number){
 turnHome();
 display.refusedTurn=Math.max(0,display.refusedTurn-dt);
 const was=game.viewLock;
 stepTurnLock(dt);
 if(game.viewLock)display.unlockedFor=0;
 else if(was&&triedTurn)display.unlockedFor=1.3;
 else display.unlockedFor=Math.max(0,display.unlockedFor-dt);
 lockNotice=Math.max(0,lockNotice-dt);
 if(!game.viewLock){lockNotice=0;triedTurn=false;}
}
/** The badge that says monsters hold the view. */
export function showTurnLock(){
 const badge=el('turn-lock');
 badge.hidden=!game.active||!!game.launch||!(game.viewLock?lockNotice:display.unlockedFor);
 badge.dataset.state=game.viewLock??'open';
 badge.dataset.refused=String(display.refusedTurn>0);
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
 const before={x:p.x,z:p.z};
 const centered=turnRoom(dir);
 startTurn(before,dir,centered);
 clearEffects();propsView.sweep();drawLevel();
 display.cameraX=p.x;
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
