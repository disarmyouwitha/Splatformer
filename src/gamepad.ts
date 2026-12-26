/** Standard Gamepad API layout indexes are positional, not printed labels.
 *     Bottom face button = B on a Nintendo Pro controller (index 0).
 * Chrome/Edge/Safari expose the standard mapping when supported by the OS.
 */
export type PadLike = {index:number;id:string;mapping:string;connected:boolean;axes:readonly number[];buttons:readonly {pressed:boolean;value:number}[]};
export type PadInput={move:number;forward:number;up:boolean;down:boolean;fluid:boolean;fire:boolean;bomb:boolean;jump:boolean;pause:boolean;checkpoint:boolean;swapWeapon:boolean;directionalToggle:boolean;cameraToggle:boolean;cameraReset:boolean;faceRight:boolean;cameraLeft:boolean;cameraRight:boolean;cycleLook:boolean;cycleInk:boolean;aimX:number;aimY:number;aiming:boolean;activity:boolean};
export const EMPTY_PAD:PadInput={move:0,forward:0,up:false,down:false,fluid:false,fire:false,bomb:false,jump:false,pause:false,checkpoint:false,swapWeapon:false,directionalToggle:false,cameraToggle:false,cameraReset:false,faceRight:false,cameraLeft:false,cameraRight:false,cycleLook:false,cycleInk:false,aimX:0,aimY:0,aiming:false,activity:false};
const axis=(n:number|undefined)=>Number.isFinite(n)?Math.max(-1,Math.min(1,n!)):0;
export function stick(x:number,y:number,deadzone=.18):[number,number]{
 x=axis(x);y=axis(y);const length=Math.hypot(x,y);if(length<=deadzone)return [0,0];
 const mag=Math.min(1,(length-deadzone)/(1-deadzone));return [x/length*mag,y/length*mag];
}
// Chrome on macOS exposes the Switch 2 Pro Controller's USB HID usages directly.
export function isSwitch2ProRaw(pad:PadLike|null|undefined):boolean{
 return !!pad&&pad.mapping===''&&/Vendor: 057e Product: 2069/i.test(pad.id)&&pad.axes.length>=6;
}
/** macOS can list a virtual gamepad ahead of the controller that just paired. */
export function preferredGamepad<T extends PadLike>(devices:readonly (T|null)[]):T|null{
 const available=devices.filter((d):d is T=>!!d?.connected);
 return available.find(d=>isSwitch2ProRaw(d)||/Nintendo|Pro Controller|057e.*20(?:69|09)/i.test(d.id))??available[0]??null;
}
export function decodePad(pad:PadLike|null|undefined,allowDpad=true):PadInput{
 if(!pad?.connected)return {...EMPTY_PAD};
 const b=(i:number)=>!!pad.buttons[i]&&(pad.buttons[i].pressed||pad.buttons[i].value>.5);
 const raw=isSwitch2ProRaw(pad);
 const [x,y]=stick(axis(pad.axes[0]),axis(pad.axes[1])*(raw?-1:1));
 const [ax,ay]=stick(axis(pad.axes[raw?3:2]),axis(pad.axes[raw?5:3])*(raw?1:-1),.20);
 const move=Math.abs(x)>.06?x:0;
 const up=y<-.25,down=y>.25,fluid=b(raw?13:6),fire=b(raw?5:7),bomb=b(raw?4:5),jump=b(0),pause=b(raw?6:9),checkpoint=b(raw?14:8),swapWeapon=b(3),cameraReset=b(2),faceRight=b(1),cameraToggle=allowDpad&&b(raw?11:12),directionalToggle=allowDpad&&b(raw?8:13),cameraLeft=allowDpad&&b(raw?10:14),cameraRight=allowDpad&&b(raw?9:15),cycleLook=b(raw?15:10),cycleInk=b(raw?7:11);
 const aiming=Math.hypot(ax,ay)>.03;
 return {move,forward:up||down?-y:0,up,down,fluid,fire,bomb,jump,pause,checkpoint,swapWeapon,directionalToggle,cameraToggle,cameraReset,faceRight,cameraLeft,cameraRight,cycleLook,cycleInk,aimX:ax,aimY:ay,aiming,activity:!!move||up||down||fluid||fire||bomb||jump||pause||checkpoint||swapWeapon||directionalToggle||cameraToggle||cameraReset||faceRight||cameraLeft||cameraRight||cycleLook||cycleInk||aiming};
}
/** A released aim stick points straight along the character's facing direction. */
export function padAimDirection(pad:Pick<PadInput,'aimX'|'aimY'|'aiming'>,facing:-1|1):[number,number]{
 return pad.aiming?[pad.aimX,pad.aimY]:[facing,0];
}
/** Suppress a short, opposite-direction spring rebound after releasing a deflected stick. */
export class StickReboundFilter{
 private direction=0;
 private lastStrongAt=-Infinity;
 private pendingSince:number|null=null;
 update(move:number,now:number,jumpPressed=false){
  const direction=Math.sign(move),strength=Math.abs(move);
  if(!direction){this.pendingSince=null;return 0;}
  if(direction!==this.direction&&now-this.lastStrongAt<110&&strength<.62){
   this.pendingSince??=now;
   if(!(jumpPressed&&strength>=.35)&&now-this.pendingSince<24)return 0;
   // A sustained partial reversal or a deliberate reverse jump is intentional.
   this.direction=direction;
   this.lastStrongAt=-Infinity;
  }
  this.pendingSince=null;
  if(strength>=.62){
   this.direction=direction;
   this.lastStrongAt=now;
  }
  return move;
 }
 clear(){this.direction=0;this.lastStrongAt=-Infinity;this.pendingSince=null;}
}
export class PadTracker{
 private readonly allowDpad:boolean;
 constructor(allowDpad=true){this.allowDpad=allowDpad;}
 private previous={...EMPTY_PAD};private index:number|null=null;private rebound=new StickReboundFilter();
 update(pad:PadLike|null,now=performance.now(),allowDpad=this.allowDpad){
  const current=decodePad(pad,allowDpad);const changed=this.index!==(pad?.index??null);
  const was=changed?EMPTY_PAD:this.previous;
  // Disconnects must never act like the player intentionally released a charged surge.
  const edges={bombPressed:current.bomb&&!was.bomb,jumpPressed:current.jump&&!was.jump,jumpReleased:!!pad&&!changed&&!current.jump&&was.jump,pausePressed:current.pause&&!was.pause,checkpointPressed:current.checkpoint&&!was.checkpoint,cameraTogglePressed:!changed&&current.cameraToggle&&!was.cameraToggle,swapWeaponPressed:!changed&&current.swapWeapon&&!was.swapWeapon,directionalTogglePressed:!changed&&current.directionalToggle&&!was.directionalToggle,cameraResetPressed:!changed&&current.cameraReset&&!was.cameraReset,faceRightPressed:!changed&&current.faceRight&&!was.faceRight,cycleLookPressed:!changed&&current.cycleLook&&!was.cycleLook,cycleInkPressed:!changed&&current.cycleInk&&!was.cycleInk,cameraLeftPressed:!changed&&current.cameraLeft&&!was.cameraLeft,cameraRightPressed:!changed&&current.cameraRight&&!was.cameraRight};
  if(changed)this.rebound.clear();
  const move=this.rebound.update(current.move,now,edges.jumpPressed);
  this.previous=current;this.index=pad?.index??null;
  return {...current,move,...edges,connected:!!pad,changed};
 }
 clear(){this.previous={...EMPTY_PAD};this.index=null;this.rebound.clear();}
}
