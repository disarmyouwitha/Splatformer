/** The page around the game: finding elements, short messages and the Tune console. */
import {createPhysicsConsole} from '../physics-console';
import {tuning} from '../sim/state';

export const el=(id:string)=>document.getElementById(id)!;
export function toast(s:string){
 el('toast').textContent=s;
 el('toast').style.opacity='1';
 clearTimeout(toastTimer);
 toastTimer=window.setTimeout(()=>el('toast').style.opacity='0',1900);
}
let toastTimer=0;
export const physicsConsole=createPhysicsConsole(toast,tuning);
