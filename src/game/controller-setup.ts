/** Connecting a Switch 2 Pro Controller over USB. */
import {connectSwitch2,type Switch2Usb} from '../switch2-usb';
import {el} from './page';
import {clearInput} from './input';
import {display} from './display';

export const connectButton=el('padstatus') as HTMLButtonElement;
export let connectingController=false;
export const setupButton=el('usb-start') as HTMLButtonElement;
export function controllerHelp(text:string){
 el('pad-info').textContent=text;
 el('pad-help').hidden=false;
}
el('pad-dismiss').onclick=()=>{el('pad-help').hidden=true;};
async function setupController(){
 if(connectingController)return;
 const usb=(navigator as Navigator&{usb?:Switch2Usb}).usb;
 if(!usb){
  controllerHelp('Switch 2 USB setup needs Chrome or Edge on HTTPS. For Bluetooth or an original Switch Pro, pair in macOS and press a button.');
  return;
 }
 connectingController=true;
 connectButton.disabled=setupButton.disabled=true;
 clearInput();
 display.controllerReadyUntil=0;
 controllerHelp('Choose the Switch 2 Pro Controller in the USB prompt, then click Connect.');
 try{
  await connectSwitch2(usb);
  display.controllerReadyUntil=performance.now()+15000;
  controllerHelp('USB setup complete. Press B with this tab focused so the browser can detect input.');
 }catch(error){
  const name=error instanceof Error?error.name:'';
  if(name==='NotFoundError')controllerHelp('No Switch 2 Pro selected. Use a USB data cable directly to the Mac, approve the accessory if prompted, then try again.');
  else if(name==='SecurityError'
   ||name==='NotAllowedError')controllerHelp('Chrome blocked USB access. Allow USB devices in this site’s permissions and try again.');
  else if(name==='NetworkError'
   ||name==='InvalidStateError')controllerHelp('Could not open the controller. Close other tabs or apps using it, unplug the USB cable, then reconnect and retry.');
  else controllerHelp('USB setup failed. '+(error instanceof Error?error.message:'Reconnect and try again.'));
 }finally{
  connectingController=false;
  connectButton.disabled=setupButton.disabled=false;
  connectButton.blur();setupButton.blur();
 }
}
connectButton.onclick=setupButton.onclick=setupController;
connectButton.disabled=setupButton.disabled=false;
connectButton.textContent='CONNECT CONTROLLER';
setupButton.textContent='CONNECT SWITCH 2 PRO · USB';
