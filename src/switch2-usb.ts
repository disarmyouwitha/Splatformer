// Switch 2 Pro USB command protocol:
// https://github.com/ndeadly/switch2_controller_research
// Initialization sequence adapted from kakignu/switch2pro-macos-sample (MIT).
// See licenses/switch2pro-macos-sample.txt.
export const SWITCH2_USB_FILTER={vendorId:0x057e,productId:0x2069};

type TransferStatus='ok'|'stall'|'babble';
export interface Switch2UsbDevice {
 vendorId:number;
 productId:number;
 opened:boolean;
 configuration:{configurationValue:number}|null;
 open():Promise<void>;
 close():Promise<void>;
 selectConfiguration(value:number):Promise<void>;
 claimInterface(interfaceNumber:number):Promise<void>;
 releaseInterface(interfaceNumber:number):Promise<void>;
 transferOut(endpointNumber:number,data:Uint8Array<ArrayBuffer>):Promise<{status:TransferStatus;bytesWritten:number}>;
 transferIn(endpointNumber:number,length:number):Promise<{status:TransferStatus;data?:DataView}>;
}
export interface Switch2Usb {
 getDevices():Promise<Switch2UsbDevice[]>;
 requestDevice(options:{filters:typeof SWITCH2_USB_FILTER[]}):Promise<Switch2UsbDevice>;
}

function command(cmd:number,sub:number,data:number[]=[]){
 return new Uint8Array([cmd,0x91,0,sub,0,data.length,0,0,...data]);
}
const commands=[
 command(0x07,0x01),
 command(0x0c,0x02,[0x27,0,0,0]),
 command(0x11,0x01),
 command(0x0a,0x08,[1,255,255,255,255,255,255,255,255,0x35,0,0x46,0,0,0,0,0,0,0,0]),
 command(0x0c,0x04,[0x27,0,0,0]),
 command(0x01,0x0c),
 command(0x01,0x01),
 command(0x03,0x0a,[0x09,0,0,0]),
 command(0x03,0x0d,[1,0,255,255,255,255,255,255]),
 command(0x09,0x07,[1,0,0,0,0,0,0,0])
];

async function withTimeout<T>(operation:Promise<T>,message:string):Promise<T>{
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  return await Promise.race([operation,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error(message)),1500);})]);
 }finally{clearTimeout(timer);}
}

/** Send commands only to the vendor interface, leaving HID input to macOS. */
export async function initialiseSwitch2Usb(device:Switch2UsbDevice){
 if(device.vendorId!==SWITCH2_USB_FILTER.vendorId
  ||device.productId!==SWITCH2_USB_FILTER.productId)throw new Error('Select a Switch 2 Pro Controller.');
 let claimed=false;
 try{
  await withTimeout(device.open(),'USB open timed out. Unplug and reconnect the controller.');
  if(!device.configuration)await withTimeout(device.selectConfiguration(1),'USB configuration timed out. Reconnect and retry.');
  await withTimeout(device.claimInterface(1),'USB interface busy. Quit other controller tools and reconnect.');
  claimed=true;
  for(const [index,packet] of commands.entries()){
   const sent=await withTimeout(device.transferOut(2,packet),'Controller did not accept the USB command.');
   if(sent.status!=='ok'||sent.bytesWritten!==packet.length)throw new Error('Controller rejected the USB command.');
   // The last LED command has no reply. Earlier commands acknowledge on bulk IN.
   if(index===commands.length-1)break;
   const reply=await withTimeout(device.transferIn(2,64),'Controller did not respond. Reconnect USB and try again.');
   if(reply.status!=='ok'||!reply.data||reply.data.byteLength<4||reply.data.getUint8(0)!==packet[0]
    ||reply.data.getUint8(3)!==packet[3])throw new Error('Unexpected controller response.');
  }
 }finally{
  if(claimed)await withTimeout(device.releaseInterface(1),'USB release timed out').catch(()=>{});
  if(device.opened)await withTimeout(device.close(),'USB close timed out').catch(()=>{});
 }
}
export async function connectSwitch2(usb:Switch2Usb){
 // A rejected permission lookup should still allow the browser's device chooser.
 const authorised=await withTimeout(usb.getDevices(),'USB device lookup timed out.').catch(()=>[]);
 const device=authorised.find(d=>d.vendorId===SWITCH2_USB_FILTER.vendorId&&d.productId===SWITCH2_USB_FILTER.productId)
  ??await usb.requestDevice({filters:[SWITCH2_USB_FILTER]});
 await initialiseSwitch2Usb(device);
}
