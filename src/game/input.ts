/** What the player is pressing, on whichever device they use. What the buttons do is in `controls.ts`. */
import * as T from 'three';
import {isSquidRolling,friendlyWallContact} from '../physics';
import {createTouchControls} from '../touch-controls';
import {TravelCamera} from '../travel-camera';
import {PadTracker,preferredGamepad,isSwitch2ProRaw,EMPTY_PAD,type PadInput} from '../gamepad';
import {JumpInput,MouseChord} from '../input';
import {keys,p,game} from './state';
import {canvas,bombPreview} from './stage';

/** Which way is forward when following the runner from behind. */
export const travelCamera=new TravelCamera();
/** The mouse, from -1 to 1 across the view. */
export const pointer=new T.Vector2(.65,0);
export const jumpInput=new JumpInput(),shiftJumpInput=new JumpInput(),bombInput=new JumpInput(),mouseChord=new MouseChord();
export const firing=()=>!bombInput.held
 &&(mouseChord.firing(performance.now())||pad.fire||(keys.has('Enter')||keys.has('NumpadEnter'))
 ||(inputMode==='touch'&&touchControls.fire));
export function clearInput(){
 travelCamera.clearReversal();
 touchControls.clear();
 bombInput.cancel();
 bombPreview.cancel();
 game.bombAimDirection=null;
 keys.clear();
 mouseChord.clear();
 jumpInput.cancel();
 shiftJumpInput.cancel();
 p.charge=0;
 p.downTime=0;
 p.downHeld=false;
 p.dropJumpHeld=false;
 p.rollInput.reverseTime=0;
 p.rollInput.wallJumpTime=0;
}
const padTracker=new PadTracker();
export let pad:PadInput={...EMPTY_PAD},inputMode:'keyboard'|'gamepad'|'touch'=matchMedia('(pointer: coarse)').matches?'touch':'keyboard',
 padConnected=false,padId='',padMapping='';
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
/** Whether this page should act on the controller at all. */
export const listening=()=>!document.hidden&&(document.hasFocus()||inputMode==='touch');
function leaveTouch(){
 if(inputMode!=='touch')return;
 touchControls.clear();jumpInput.cancel('touch');bombInput.cancel('touch');bombPreview.cancel();
}
export function useKeyboard(){leaveTouch();inputMode='keyboard';}
export function readPad(){
 let device:Gamepad|null=null;
 try{device=preferredGamepad(navigator.getGamepads?.()??[]);}catch{}
 const next=padTracker.update(device,performance.now());
 padConnected=next.connected;padId=device?.id||'';padMapping=isSwitch2ProRaw(device)?'standard':device?.mapping||'';
 if(next.changed&&!next.connected){
  bombInput.cancel('pad');
  if(!bombInput.held){bombPreview.cancel();game.bombAimDirection=null;}
  if(inputMode==='gamepad'){inputMode='keyboard';p.charge=0;jumpInput.cancel('pad');}
 }
 if(next.activity){
  leaveTouch();
  inputMode='gamepad';
 }
 pad=next;
 if(!listening()){pad={...EMPTY_PAD};clearInput();}
 return next;
}
window.addEventListener('keyup',e=>{
 if(e.code==='Space')jumpInput.set('space',false);
 if(e.code==='ShiftRight')shiftJumpInput.set('rightShift',false);
 if(e.code==='KeyR'||e.code==='Quote')bombInput.set(e.code,false);
 keys.delete(e.code);
});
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
canvas.addEventListener('mousedown',e=>{
 if((e as MouseEvent&{sourceCapabilities?:{firesTouchEvents:boolean}}).sourceCapabilities?.firesTouchEvents)return;
 if(e.button===0||e.button===2){e.preventDefault();mousePosition(e,true);if(game.active)mouseButtons(e);}
});
window.addEventListener('mouseup',e=>{if(game.active)mouseButtons(e);else mouseChord.clear();});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointercancel',()=>{mouseChord.clear();jumpInput.cancel('mouse');p.charge=0;});
