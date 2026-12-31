/** Starting, pausing, respawning and moving between levels. */
import {el,toast} from './page';
import {deathEffect,damageVeil} from './stage';
import {clearInput} from './input';
import {characterReady,startButton,loadCharacter} from './look';
import {clearEffects,mapSelect,openLevel} from './level';
import {respawn as putBack} from '../sim/respawn';
import {viewH} from './camera';
import {game,p} from '../sim/state';
import {course} from '../sim/level';
import {display} from './display';

/** Back at the last checkpoint, or at the start of the level. */
export function respawn(atStart=false){
 putBack(atStart);
 deathEffect.stop();
 damageVeil.reset();
 clearEffects();clearInput();
 display.cameraX=p.x+6;display.cameraY=p.y+3.48;
}
export function showDeath(){
 // Keep the burst visible even when the player falls below the arena.
 deathEffect.play(p.x,Math.max(p.y,display.cameraY-viewH/2+.25));
}
function reset(){
 if(!characterReady)return;
 game.launch=null;
 el('turf-result').hidden=true;
 el('launch-veil').style.opacity='0';
 game.checkpoint=0;
 game.deaths=0;
 game.elapsed=0;
 game.complete=false;
 openLevel();
 respawn();
 game.active=true;
 el('overlay').hidden=true;
 toast(course().name);
}
export function nextCourse(){
 // The last level leads back to the first.
 game.courseIndex=0;
 reset();
}
mapSelect.addEventListener('change',()=>{game.courseIndex=Number(mapSelect.value);reset();mapSelect.blur();});
export function toggle(){
 if(game.launch||!characterReady)return;
 if(game.complete){nextCourse();return}
 game.active=!game.active;
 el('overlay').hidden=game.active;
 if(!game.active){
  el('overlay').dataset.paused='true';
  el('overlay').querySelector('h1')!.innerHTML='LAB <span>PAUSED</span>';
  el('overlay').querySelector('p')!.textContent='Take a breath. Your progress is preserved.';
  el('start').textContent='RESUME LAB';
 }
 clearInput();
}
startButton.addEventListener('click',()=>{
 if(!characterReady){
  startButton.disabled=true;
  startButton.textContent='Loading Inkling Girl…';
  loadCharacter();
  return;
 }
 if(game.complete){nextCourse();return}game.active=true;el('overlay').hidden=true;});
el('pause').onclick=toggle;
el('reset').onclick=reset;
