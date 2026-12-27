/** Keyboard, mouse, touch and controller input. */
import {isSquidRolling,friendlyWallContact} from '../physics';
import {createTouchControls} from '../touch-controls';
import {PadTracker,preferredGamepad,isSwitch2ProRaw,EMPTY_PAD,type PadInput} from '../gamepad';
import {JumpInput,MouseChord} from '../input';
import {el,physicsConsole,toast} from './page';
import {keys,p,game} from './state';
import {canvas} from './stage';
import {connectingController} from './controller-setup';
import {characterReady,cycleRenderLook,cycleInkFinish,toggleFriendAlias} from './look';
import {pointer} from './aim';
import {bombPreview} from './weapons';
import {toggle,nextCourse,respawn} from './session';
import {travelCamera,setShoulderView,squareView,setSquareView,rotateSquare,resize} from '../main';

export const jumpInput=new JumpInput(),shiftJumpInput=new JumpInput(),bombInput=new JumpInput(),mouseChord=new MouseChord();
export const firing=()=>!bombInput.held&&(mouseChord.firing(performance.now())||pad.fire||(keys.has('Enter')||keys.has('NumpadEnter'))||(inputMode==='touch'&&touchControls.fire));
export function clearInput(){travelCamera.clearReversal();touchControls.clear();bombInput.cancel();bombPreview.cancel();game.bombAimDirection=null;keys.clear();mouseChord.clear();jumpInput.cancel();shiftJumpInput.cancel();p.charge=0;p.rollInput.reverseTime=0;p.rollInput.wallJumpTime=0;}
const padTracker=new PadTracker();
export let pad:PadInput={...EMPTY_PAD},inputMode:'keyboard'|'gamepad'|'touch'=matchMedia('(pointer: coarse)').matches?'touch':'keyboard',padConnected=false,padId='',padMapping='';
export const touchControls=createTouchControls({
 activate:()=>{inputMode='touch';if(!isSquidRolling(p))game.centerAimDirection=null;},
 canAct:()=>game.active,
 onWall:()=>p.fluid&&!p.ground&&friendlyWallContact(p),
 jump:held=>jumpInput.set('touch',held),
 cancelJump:()=>{jumpInput.cancel('touch');p.charge=0;},
 bomb:held=>bombInput.set('touch',held),
 cancelBomb:()=>{bombInput.cancel('touch');bombPreview.cancel();game.bombAimDirection=null;}
});
document.getElementById('game')!.addEventListener('pointerdown',e=>{
 if(e.pointerType==='touch'){inputMode='touch';touchControls.setVisible(game.active);}
});
export function directionalInput(){return inputMode==='gamepad'?pad:inputMode==='touch'?touchControls:null;}
export const pressed=(...names:string[])=>names.some(n=>keys.has(n));
export function pollController(){
 let device:Gamepad|null=null;
 try{device=preferredGamepad(navigator.getGamepads?.()??[]);}catch{}
 const next=padTracker.update(device,performance.now());
 padConnected=next.connected;padId=device?.id||'';padMapping=isSwitch2ProRaw(device)?'standard':device?.mapping||'';
 if(next.changed&&!next.connected){bombInput.cancel('pad');if(!bombInput.held){bombPreview.cancel();game.bombAimDirection=null;}if(inputMode==='gamepad'){inputMode='keyboard';p.charge=0;jumpInput.cancel('pad');}}
 if(next.activity){if(!connectingController){game.controllerReadyUntil=0;el('pad-help').hidden=true;}if(inputMode==='touch'){touchControls.clear();jumpInput.cancel('touch');bombInput.cancel('touch');bombPreview.cancel();}inputMode='gamepad';}
 pad=next;
 if(document.hidden||(!document.hasFocus()&&inputMode!=='touch')){pad={...EMPTY_PAD};clearInput();return;}
 if(game.launch)return;
 if(next.pausePressed){toggle();return;}
 if(!characterReady)return;
 if(!game.active){if(next.jumpPressed){if(game.complete)nextCourse();else{game.active=true;el('overlay').hidden=true;}}return;}
 if(next.cameraTogglePressed)setShoulderView(!physicsConsole.settings.shoulderCamera||squareView!=='side');
 if(next.swapWeaponPressed)setSquareView(squareView==='side'?'top':squareView==='top'?'angle':'side');
 const leftTurn=next.cameraResetPressed;
 const rightTurn=next.faceRightPressed;
 if(leftTurn!==rightTurn)rotateSquare(leftTurn?-1:1);
 if(next.cycleLookPressed)cycleRenderLook();
 if(next.cycleInkPressed)cycleInkFinish();
 if(next.connected)bombInput.set('pad',next.bomb);
 if(next.checkpointPressed&&!p.dead){respawn();toast('CHECKPOINT RELOADED');}
 if(next.connected)jumpInput.set('pad',next.jump);else if(next.changed)jumpInput.cancel('pad');
}
window.addEventListener('keydown',e=>{
 if(game.active&&!e.repeat&&(e.code==='KeyQ'||e.code==='KeyF')&&
    !(e.target instanceof HTMLElement&&e.target.closest('input,select,textarea,[contenteditable]'))){
  e.preventDefault();rotateSquare(e.code==='KeyQ'?-1:1);
 }
 if(e.target instanceof HTMLElement&&e.target.closest('input,select,textarea,[contenteditable]')&&(e.code.startsWith('Arrow')||e.code==='KeyE'||e.code==='Quote'))return;if((e.code==='Enter'||e.code==='NumpadEnter')&&e.target instanceof HTMLElement&&e.target.closest('button,input,select,textarea'))return;if(e.code==='KeyT'&&!e.repeat){physicsConsole.toggle();return;}if(e.code==='Escape'&&physicsConsole.isOpen()){physicsConsole.close();return;}if(e.target instanceof HTMLElement&&el('physics-console').contains(e.target)&&['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown'].includes(e.code))return;if(inputMode==='touch'){touchControls.clear();jumpInput.cancel('touch');bombInput.cancel('touch');bombPreview.cancel();}inputMode='keyboard';if(['Space','Enter','NumpadEnter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.code==='Escape'&&!e.repeat){toggle();return;}if(e.code==='KeyF'&&e.shiftKey&&!e.repeat&&!e.metaKey&&!e.ctrlKey&&!e.altKey){toggleFriendAlias();return;}if(e.code==='KeyV'&&!e.repeat){cycleRenderLook();return;}if(e.code==='KeyC'&&!e.repeat){game.closeView=!game.closeView;resize();toast(game.closeView?'CLOSE CAMERA':'STANDARD CAMERA');return;}if(e.code==='KeyR'&&!e.repeat&&game.active&&!game.launch&&!p.dead){respawn();toast('CHECKPOINT RELOADED');return}if((e.code==='KeyE'||e.code==='Quote')&&game.active)bombInput.set(e.code,true);if(e.code==='Space'&&game.active)jumpInput.set('space',true);if(e.code==='ShiftRight'&&game.active)shiftJumpInput.set('rightShift',true);keys.add(e.code);});
window.addEventListener('keyup',e=>{if(e.code==='Space')jumpInput.set('space',false);if(e.code==='ShiftRight')shiftJumpInput.set('rightShift',false);if(e.code==='KeyE'||e.code==='Quote')bombInput.set(e.code,false);keys.delete(e.code);});
window.addEventListener('blur',()=>{clearInput();});
function mousePosition(e:MouseEvent,deliberate=false){
 if(inputMode!=='keyboard'&&!deliberate)return;
 const switching=inputMode==='gamepad';
 inputMode='keyboard';
 const r=canvas.getBoundingClientRect();
 const x=(e.clientX-r.left)/r.width*2-1,y=-(e.clientY-r.top)/r.height*2+1;
 if(!isSquidRolling(p)&&(deliberate||switching||Math.abs(x-pointer.x)>.0001||Math.abs(y-pointer.y)>.0001)){
  game.centerAimDirection=null;
  game.pointerAiming=true;
 }
 pointer.set(x,y);
}
function mouseButtons(e:MouseEvent){mouseChord.update(e.buttons,performance.now());jumpInput.set('mouse',mouseChord.jump);}
canvas.addEventListener('mousemove',e=>{mousePosition(e);});
canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')e.preventDefault();});
canvas.addEventListener('mousedown',e=>{if((e as MouseEvent&{sourceCapabilities?:{firesTouchEvents:boolean}}).sourceCapabilities?.firesTouchEvents)return;if(e.button===0||e.button===2){e.preventDefault();mousePosition(e,true);if(game.active)mouseButtons(e);}});
window.addEventListener('mouseup',e=>{if(game.active)mouseButtons(e);else mouseChord.clear();});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointercancel',()=>{mouseChord.clear();jumpInput.cancel('mouse');p.charge=0;});
