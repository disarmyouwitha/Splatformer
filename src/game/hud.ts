/** The meters, the controls chart and the help text. */
import {createControlsHud} from '../controls-hud';
import {enemyStats} from '../enemy-stats';
import {submerged} from '../enemy';
import {hostileInkContact} from '../physics';
import {FRIENDLY_INK,HOSTILE_INK} from '../ink-palette';
import {BOMB_COST} from '../bomb';
import {el,physicsConsole} from './page';
import {padConnected,inputMode,padMapping,padId,pad,pressed,mouseChord,firing,bombInput,touchControls} from './input';
import {controllerHelp,setupButton,connectingController,connectButton} from './controller-setup';
import {friendAlias} from './look';
import {jumpPadControl} from './launch';
import {toggle} from './session';
import {p,game} from '../sim/state';
import {gatesOf} from '../maps';
import {roomLocked} from '../sim/turn';
import {course,goals,exitGoal,exitReady,protectedBySpawn,props} from '../sim/level';
import {display} from './display';

el('ink').style.backgroundColor=FRIENDLY_INK.top;
el('bosshealth').style.backgroundColor=HOSTILE_INK.top;
const bombNotch=el('bomb-ink-notch');
bombNotch.style.left=BOMB_COST+'%';
bombNotch.setAttribute('aria-label','Bomb requires '+BOMB_COST+'% ink');
const instructions=Array.from(el('overlay').querySelectorAll('.instructions span'));
const touchInstructions=[
 'Drag the left thumb to move. Tilt down to swim through your ink.',
 'Tap the right thumb to jump. Hold and drag to aim and shoot.',
 'Hold the right thumb still on an inked wall, then release to surge. Hold the bomb button to aim.'
];
const keyboardInstructions=[
 'Move with WASD or the arrow keys. Aim with the mouse. Hold Enter or left-click to fire.',
 'Jump with Space or right Shift. Hold Down and jump to drop. Reverse direction + jump at swim speed to squid roll.',
 'Swim up painted walls. Hold and release Space to surge. Hold R or ’ to aim a bomb, release to throw.'
];
const gamepadInstructions=[
 'Hold ZL and accelerate through your ink.',
 'Jump with B. Hold Down and press B to drop. Reverse direction + B at swim speed to squid roll.',
 'Hold and release B on painted walls to surge. Hold R to aim a bomb, release to throw.'
];
let lastHelpMode='';
const controls=createControlsHud(el('controls-dock'),el('controls-chart'),()=>{if(game.active)toggle();});
function controlsHud(){
 const ready=performance.now()<display.controllerReadyUntil;
 if(display.controllerReadyUntil&&!ready){
  display.controllerReadyUntil=0;
  if(!padConnected&&!el('pad-help').hidden)controllerHelp('USB initialized, but no gamepad input arrived. Press B with the game focused, or reconnect directly using a USB data cable.');
 }
 setupButton.hidden=padConnected||inputMode==='touch';
 setupButton.textContent=connectingController?'INITIALIZING USB…':ready?'USB READY · PRESS B':'CONNECT SWITCH 2 PRO · USB';
 connectButton.textContent=connectingController?'INITIALIZING USB…'
  :padConnected?(padMapping==='standard'?'CONTROLLER CONNECTED':'CONTROLLER • CHECK MAPPING'):ready?'USB READY • PRESS B'
  :'CONNECT CONTROLLER';
 connectButton.dataset.connected=String(padConnected);
 connectButton.title=(padConnected?padId+' · ':'')+'Click to initialize or reconnect a Switch 2 Pro Controller via USB.';
 const gp=inputMode==='gamepad',mobile=inputMode==='touch';
 controls.update({mode:inputMode,renderLooks:!friendAlias,turnLocked:roomLocked(),bombReady:p.ink>=BOMB_COST,
  active:{move:gp?pad.move!==0||pad.up||pad.down:pressed('KeyA','KeyD','KeyW','KeyS','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'),
   swim:p.fluid,jump:gp?pad.jump:pressed('Space','ShiftRight')||mouseChord.jump,fire:game.active&&firing(),bomb:bombInput.held,
    turn:game.viewTurn>0},
  pad:{ZL:pad.fluid,ZR:pad.fire,R:pad.bomb,B:pad.jump,X:pad.swapWeapon,Y:pad.cameraReset,A:pad.faceRight,'+':pad.pause,'−':pad.switchFez,'●':pad.copyReport,
   LS:pad.move!==0||pad.up||pad.down,RS:pad.aiming,L3:pad.cycleLook,R3:pad.cycleInk,D:pad.zoomIn||pad.zoomOut||pad.resetView||pad.dpadLeft}});
 el('game').dataset.input=inputMode;touchControls.setVisible(game.active&&mobile);
 if(lastHelpMode!==inputMode){
  const help=mobile?touchInstructions:gp?gamepadInstructions:keyboardInstructions;
  instructions.forEach((item,i)=>item.textContent=help[i]);
  lastHelpMode=inputMode;
 }
 const subtitle=el('controls-note');
 subtitle.textContent=mobile?'Left thumb moves / down swims · Right tap jumps, hold fires'
  :padConnected?'Controller connected • Press + or B to begin':'Keyboard + mouse or gamepad • Click Connect Controller for Switch 2 USB';
}
export function hud(){
 controlsHud();
 const stage=goals()[Math.min(game.checkpoint,goals().length-1)]??{name:"Free play",tip:"Paint and explore the room."};
 el('stage').textContent=[course().name,stage.name].filter(Boolean).join(' · ');
 const exit=exitGoal();
 el('tip').textContent=game.launch?'Squid jump in progress'
  :exit&&exitReady()&&(stage===exit||exit.guard!==undefined||exit.ink!==undefined||gatesOf(course()).length)
  ?`Exit unlocked · Stand on the glowing jump pad and hold ${jumpPadControl()} to launch.`:stage.tip;
 el('keys').hidden=!props.held;el('key-count').textContent=`× ${props.held}`;
 el('ink').style.width=p.ink+'%';
 el('inknum').textContent=Math.round(p.ink)+'%';
 el('hp').style.width=p.health+'%';
 el('hpnum').textContent=Math.round(p.health)+'%';
 el('speed').textContent=Math.hypot(p.vx,p.vy).toFixed(1)+' m/s';
 el('speedbar').style.width=Math.min(100,Math.abs(p.vx)*100/physicsConsole.settings.swimSpeed)+'%';
 el('progress').querySelector('i')!.style.width=(game.checkpoint/Math.max(1,goals().length)*100)+'%';
 const shielded=protectedBySpawn();
 el('state').dataset.hostile=String(!shielded&&hostileInkContact(p));
 el('state').textContent=shielded?'SPAWN SHIELD'
  :p.surgeArmor>0?'SURGE ARMOR':p.rollArmor>0?'ROLL ARMOR':p.rollTime>0?'SQUID ROLL':hostileInkContact(p)?'ENEMY INK':p.charge>0?'CHARGING'
  :p.fluid&&p.wall?'WALL SWIM':p.fluid?(submerged(p)?'SUBMERGED':'FLUID FORM'):'RUNNER';
 const boss=game.enemies.find(e=>e.kind==='boss'&&e.hp>0&&Math.hypot(e.x-p.x,e.y-p.y)<12);
 el('bossbox').hidden=!boss;
 if(boss)el('bosshealth').style.width=(boss.hp/enemyStats.boss.hp*100)+'%';
 el('chargebox').hidden=p.charge<=0;
 el('charge').style.width=p.charge*100+'%';
}
