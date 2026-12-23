/** Standard Gamepad API layout indexes are positional, not printed labels.
 *     Bottom face button = B on a Nintendo Pro controller (index 0).
 * Chrome/Edge/Safari expose the standard mapping when supported by the OS.
 */
export type PadLike = {index:number;id:string;mapping:string;connected:boolean;axes:readonly number[];buttons:readonly {pressed:boolean;value:number}[]};
export type PadInput={move:number;up:boolean;down:boolean;fluid:boolean;fire:boolean;jump:boolean;pause:boolean;checkpoint:boolean;aimX:number;aimY:number;aiming:boolean;activity:boolean};
export const EMPTY_PAD:PadInput={move:0,up:false,down:false,fluid:false,fire:false,jump:false,pause:false,checkpoint:false,aimX:0,aimY:0,aiming:false,activity:false};
const axis=(n:number|undefined)=>Number.isFinite(n)?Math.max(-1,Math.min(1,n!)):0;
export function stick(x:number,y:number,deadzone=.18):[number,number]{
 x=axis(x);y=axis(y);const length=Math.hypot(x,y);if(length<=deadzone)return [0,0];
 const mag=Math.min(1,(length-deadzone)/(1-deadzone));return [x/length*mag,y/length*mag];
}
export function decodePad(pad:PadLike|null|undefined):PadInput{
 if(!pad?.connected)return {...EMPTY_PAD};
 const b=(i:number)=>!!pad.buttons[i]&&(pad.buttons[i].pressed||pad.buttons[i].value>.5);
 const [x,y]=stick(axis(pad.axes[0]),axis(pad.axes[1]));
 const [ax,ay]=stick(axis(pad.axes[2]),-axis(pad.axes[3]),.20);
 const move=b(14)?-1:b(15)?1:Math.abs(x)>.06?x:0;
 const up=y<-.25||b(12),down=y>.25||b(13),fluid=b(6),fire=b(7),jump=b(0),pause=b(9),checkpoint=b(8);
 const aiming=Math.hypot(ax,ay)>.03;
 return {move,up,down,fluid,fire,jump,pause,checkpoint,aimX:ax,aimY:ay,aiming,activity:!!move||up||down||fluid||fire||jump||pause||checkpoint||aiming};
}
export class PadTracker{
 private previous={...EMPTY_PAD};private index:number|null=null;
 update(pad:PadLike|null){
  const current=decodePad(pad);const changed=this.index!==(pad?.index??null);
  const was=changed?EMPTY_PAD:this.previous;
  // Disconnects must never act like the player intentionally released a charged surge.
  const edges={jumpPressed:current.jump&&!was.jump,jumpReleased:!!pad&&!changed&&!current.jump&&was.jump,pausePressed:current.pause&&!was.pause,checkpointPressed:current.checkpoint&&!was.checkpoint};
  this.previous=current;this.index=pad?.index??null;
  return {...current,...edges,connected:!!pad,changed};
 }
 clear(){this.previous={...EMPTY_PAD};this.index=null;}
}
