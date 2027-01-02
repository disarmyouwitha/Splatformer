/** What the keys and controller buttons do. */
import {el,physicsConsole,toast} from './page';
import {readPad,listening,useKeyboard,jumpInput,shiftJumpInput,bombInput} from './input';
import {connectingController} from './controller-setup';
import {characterReady,cycleRenderLook,cycleInkFinish} from './look';
import {cameraView,setCameraView,resize} from './camera';
import {turnView,resetView} from './turn';
import {toggle,nextCourse} from './session';
import {respawn} from '../sim/respawn';
import {keys} from './input';
import {p,game} from '../sim/state';
import {display} from './display';
import {copyReport,debugging} from './depth-debug';
import {depthNames} from '../physics-tuning';

export function pollController(){
 const next=readPad();
 if(next.activity&&!connectingController){display.controllerReadyUntil=0;el('pad-help').hidden=true;}
 if(!listening()||game.launch)return;
 if(next.pausePressed){toggle();return;}
 if(!characterReady)return;
 if(next.copyReportPressed)void copyReport();
 if(!game.active){if(next.jumpPressed){if(game.complete)nextCourse();else{game.active=true;el('overlay').hidden=true;}}return;}
 if(next.swapWeaponPressed)setCameraView(cameraView==='side'?'angle':'side');
 if(next.resetViewPressed)resetView();
 const leftTurn=next.cameraResetPressed;
 const rightTurn=next.faceRightPressed;
 if(leftTurn!==rightTurn)turnView(leftTurn?-1:1);
 if(next.cycleLookPressed)cycleRenderLook();
 if(next.cycleInkPressed)cycleInkFinish();
 if(next.connected)bombInput.set('pad',next.bomb);
 if(next.dpadLeftPressed)physicsConsole.setSwitch('depthDebug',!debugging());
 if(next.switchFezPressed){
  // Round the menu: FEZ, OURS, FINAL.
  const at=depthNames.findIndex(({value})=>value===physicsConsole.settings.fezDepth),next=depthNames[(at+1)%depthNames.length];
  physicsConsole.setDepth(next.value);toast('DEPTH: '+next.name);
 }
 if(next.connected)jumpInput.set('pad',next.jump);else if(next.changed)jumpInput.cancel('pad');
}
window.addEventListener('keydown',e=>{
 if(game.active&&!e.repeat&&(e.code==='KeyQ'||e.code==='KeyE')&&
    !(e.target instanceof HTMLElement&&e.target.closest('input,select,textarea,[contenteditable]'))){
  e.preventDefault();turnView(e.code==='KeyQ'?-1:1);
 }
 if(e.target instanceof HTMLElement&&e.target.closest('input,select,textarea,[contenteditable]')
  &&(e.code.startsWith('Arrow')||e.code==='KeyR'||e.code==='KeyB'||e.code==='Quote'))return;
 if((e.code==='Enter'||e.code==='NumpadEnter')&&e.target instanceof HTMLElement&&e.target.closest('button,input,select,textarea'))return;
 if(e.code==='KeyT'&&!e.repeat){physicsConsole.toggle();return;}
 if(e.code==='Escape'&&physicsConsole.isOpen()){physicsConsole.close();return;}
 if(e.target instanceof HTMLElement&&el('physics-console').contains(e.target)
  &&['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown'].includes(e.code))return;
 useKeyboard();
 if(['Space','Enter','NumpadEnter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
 if(e.code==='Escape'&&!e.repeat){toggle();return;}
 if(e.code==='KeyV'&&!e.repeat){cycleRenderLook();return;}
 if(e.code==='KeyC'&&!e.repeat){display.closeView=!display.closeView;resize();toast(display.closeView?'CLOSE CAMERA':'STANDARD CAMERA');return;}
 if(e.code==='KeyB'&&!e.repeat&&game.active&&!game.launch&&!p.dead){respawn();toast('CHECKPOINT RELOADED');return}
 if((e.code==='KeyR'||e.code==='Quote')&&game.active)bombInput.set(e.code,true);
 if(e.code==='Space'&&game.active)jumpInput.set('space',true);
 if(e.code==='ShiftRight'&&game.active)shiftJumpInput.set('rightShift',true);
 keys.add(e.code);
});
