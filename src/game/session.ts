/** Starting, pausing, respawning and moving between levels. */
import {enemyAttention} from '../enemy';
import {player} from '../physics';
import {el,toast} from './page';
import {setPlayer,game} from './state';
import {course} from './campaign';
import {deathEffect,damageVeil} from './stage';
import {clearInput} from './input';
import {characterReady,startButton,loadCharacter} from './look';
import {clearProjectiles} from './weapons';
import {room,goals,goalDepth} from './arena';
import {rebuild,mapSelect} from './level';

export function respawn(atSpawner=false){
 game.launchCharge=0;
 const cp=atSpawner||game.checkpoint===0?room.start:goals()[game.checkpoint-1];
 game.viewTurn=0;room.moveTo(goalDepth(cp));rebuild(true);
 deathEffect.stop();
 setPlayer(player(cp.x,cp.y+.02));
 game.lastHostileOwner=0;
 game.leftSpawn=false;
 damageVeil.reset();
 game.centerAimDirection=null;
 game.waitForStickNeutral=false;
 game.pointerAiming=false;
 game.invuln=1.2;
 game.cooldown=0;
 game.muzzleFlash=0;
 for(const e of game.enemies){
  e.attention=enemyAttention();
  e.timer=.7;
  e.warning.visible=false;
  e.attackTime=0;
  e.rise=e.exposed=e.stun=e.shieldHits=0;
 }
 for(const d of game.drains)d.calm();game.turnedDrains=false;
 clearProjectiles();clearInput();game.cameraX=cp.x+6;game.cameraY=cp.y+3.5;
}
function reset(){
 if(!characterReady)return;
 game.launch=null;
 el('launch-veil').style.opacity='0';
 game.checkpoint=0;
 game.deaths=0;
 game.elapsed=0;
 game.complete=false;
 rebuild();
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
