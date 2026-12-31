/** What the player asks for in each step of the game. */
import {keyboardMovement} from '../input';
import {friendlyWallContact} from '../physics';
import type {Aiming} from '../sim/aim';
import {room} from '../sim/level';
import type {Watch} from '../sim/runner';
import {p,tuning} from '../sim/state';
import {simulate,STEP,waiting,type Controls} from '../sim/step';
import {overShoulder} from './camera';
import {debugging,hearSearch,recorder} from './depth-debug';
import {bombInput,directionalInput,firing,inputMode,jumpInput,keys,pad,pressed,shiftJumpInput,touchControls,travelCamera} from './input';

export const readAiming=():Aiming=>({stick:directionalInput(),firing:firing(),bombHeld:bombInput.held});
/** Aiming a bomb brings the squid out of the ink. */
function readControls():Controls{
 const bomb=bombInput.consume(),keyboard=keyboardMovement(keys);
 const jump=jumpInput.consume(),shift=shiftJumpInput.consume();
 const mobile=inputMode==='touch';
 const fluidHeld=pressed('ShiftLeft')||pad.fluid||(mobile&&touchControls.fluid&&!touchControls.fire);
 const wallControl=fluidHeld&&p.wall&&friendlyWallContact(p);
 const horizontal=keyboard.move||pad.move||(mobile?touchControls.move:0);
 const forward=Number(keyboard.up)-Number(keyboard.down)||pad.forward;
 const move=overShoulder()?travelCamera.movement(horizontal,wallControl?0:forward):horizontal;
 const climbUp=keyboard.up||pad.forward>=tuning.climbThreshold/100;
 return {...readAiming(),bombReleased:bomb.jumpReleased,
  moves:{move,climbUp,up:keyboard.up||pad.up,down:keyboard.down||pad.down||(mobile&&touchControls.down&&!!p.wall),
   drop:pad.down||pressed('KeyS','ArrowDown'),
   fluid:fluidHeld&&!bomb.jump&&!bomb.jumpReleased,...jump,jump:jump.jump||shift.jump,jumpPressed:jump.jumpPressed||shift.jumpPressed,
   surgeHeld:jump.jump,surgeReleased:jump.jumpReleased}};
}
const watch:Watch={before:moves=>recorder.before(room,p,moves),after:()=>recorder.after(room,p),explain:hearSearch};
/** What she does while play waits. Presses are kept for when it goes on. */
const still:Controls={stick:null,firing:false,bombHeld:false,bombReleased:false,
 moves:{move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false}};
/** One step of the game. */
export function play(){
 if(waiting()){simulate(still);return;}
 const {x}=p,controls=readControls();
 simulate(controls,debugging()?watch:undefined);
 if(overShoulder())travelCamera.track(STEP,controls.moves.move,(p.x-x)/STEP,tuning.cameraFlipDelay);
}
