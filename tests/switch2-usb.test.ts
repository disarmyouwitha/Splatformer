import test from 'node:test';
import assert from 'node:assert/strict';
import {connectSwitch2,initialiseSwitch2Usb,SWITCH2_USB_FILTER,type Switch2UsbDevice} from '../src/switch2-usb.ts';

function fakeDevice(){
 const writes:Uint8Array[]=[];
 const calls:string[]=[];
 const device:Switch2UsbDevice={
  ...SWITCH2_USB_FILTER,opened:false,configuration:null,
  async open(){calls.push('open');this.opened=true;},
  async close(){calls.push('close');this.opened=false;},
  async selectConfiguration(value){calls.push('config '+value);this.configuration={configurationValue:value};},
  async claimInterface(n){calls.push('claim '+n);},
  async releaseInterface(n){calls.push('release '+n);},
  async transferOut(endpoint,data){assert.equal(endpoint,2);writes.push(data);return {status:'ok',bytesWritten:data.length};},
  async transferIn(endpoint,length){assert.equal(endpoint,2);assert.equal(length,64);const packet=writes.at(-1)!;return {status:'ok',data:new DataView(new Uint8Array([packet[0],1,0,packet[3]]).buffer)};}
 };
 return {device,writes,calls};
}

test('USB initialisation claims only vendor interface and releases it after selecting HID mode',async()=>{
 const {device,writes,calls}=fakeDevice();
 await initialiseSwitch2Usb(device);
 assert.deepEqual(calls,['open','config 1','claim 1','release 1','close']);
 assert.equal(writes.length,10);
 assert.deepEqual([...writes[7]],[3,0x91,0,0x0a,0,4,0,0,9,0,0,0]);
 assert.deepEqual([...writes[8]].slice(0,8),[3,0x91,0,0x0d,0,8,0,0]);
});

test('an unexpected acknowledgement releases the device for a retry',async()=>{
 const {device,calls}=fakeDevice();
 device.transferIn=async()=>({status:'stall'});
 await assert.rejects(initialiseSwitch2Usb(device),/Unexpected controller response/);
 assert.deepEqual(calls.slice(-2),['release 1','close']);
});

test('a known controller reconnects without a chooser, a new one uses the exact USB filter',async()=>{
 const {device}=fakeDevice();
 let chooserCount=0;
 const usb={getDevices:async()=>[device],requestDevice:async({filters}:{filters:typeof SWITCH2_USB_FILTER[]})=>{chooserCount++;assert.deepEqual(filters,[SWITCH2_USB_FILTER]);return device;}};
 await connectSwitch2(usb);
 assert.equal(chooserCount,0);
 usb.getDevices=async()=>[];
 await connectSwitch2(usb);
 assert.equal(chooserCount,1);
});

test('USB setup can still open the chooser when the Mac permission list is unavailable',async()=>{
 const {device,writes}=fakeDevice();
 await connectSwitch2({getDevices:async()=>{throw new Error('Unavailable');},requestDevice:async()=>device});
 assert.equal(writes.length,10);
});
