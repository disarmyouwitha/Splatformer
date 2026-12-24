import {RifleCharge,RIFLE_RECOIL_SECONDS} from './ink-rifle';
import {avatar} from './actors';
import {EMPTY_PAD,PadTracker,padAimDirection,type PadInput} from './gamepad';
import {JumpInput,MouseChord,combatPose} from './input';
import {block,player,ROLL_DURATION,step} from './physics';

const floor=block(-20,-2,40,2);
floor.ink.top.fill(1);
const stage=[floor];
const jumpKeys=['Space','ShiftRight'];
const controls=new Set([...jumpKeys,'KeyA','KeyD','ArrowLeft','ArrowRight','ShiftLeft','Enter','NumpadEnter','KeyE']);

export class RenderLabPlay {
 private readonly keys=new Set<string>();
 private readonly jump=new JumpInput();
 private readonly mouse=new MouseChord();
 private readonly tracker=new PadTracker();
 private pad:PadInput=EMPTY_PAD;
 private p=player(0);
 private aim:[number,number]|null=null;
 private usePad=false;
 private bombHeld=false;
 private recoil=0;
 private readonly rifle=new RifleCharge();
 private rifleRecoil=0;
 private rollingOffset=0;
 active=false;

 constructor(canvas:HTMLCanvasElement,available:()=>boolean,onToggle:(active:boolean)=>void,swapWeapon:()=>void){
  this.toggle=(enabled)=>{
   this.active=enabled;
   this.p=player(0);this.p.ground=floor;
   this.rollingOffset=0;
   this.release();
   onToggle(enabled);
  };
  window.addEventListener('keydown',event=>{
   if(!available()||event.metaKey||event.ctrlKey||event.altKey)return;
   if(event.target!==canvas&&(event.target as HTMLElement|null)?.closest?.('input,select,button,a,textarea,[contenteditable]'))return;
   if(event.code==='Escape'&&this.active){this.toggle(false);return;}
   if(!controls.has(event.code))return;
   event.preventDefault();
   if(!this.active)this.toggle(true);
   this.usePad=false;
   this.keys.add(event.code);
   if(jumpKeys.includes(event.code))this.jump.set(event.code,true);
  });
  window.addEventListener('keyup',event=>{
   this.keys.delete(event.code);
   if(jumpKeys.includes(event.code))this.jump.set(event.code,false);
  });
  window.addEventListener('blur',()=>this.release());
  canvas.addEventListener('contextmenu',event=>{if(available())event.preventDefault();});
  canvas.addEventListener('pointerdown',event=>{
   if(event.pointerType!=='mouse'||!available()||!event.buttons)return;
   canvas.focus({preventScroll:true});
   if(!this.active)this.toggle(true);
   canvas.setPointerCapture(event.pointerId);
   this.point(event,canvas);
   this.mouseInput(event);
  });
  canvas.addEventListener('pointermove',event=>{
   if(this.active&&event.pointerType==='mouse')this.point(event,canvas);
  });
  window.addEventListener('pointerup',event=>{if(this.active&&event.pointerType==='mouse')this.mouseInput(event);});
  canvas.addEventListener('pointercancel',()=>this.release());
  this.poll=()=>{
   if(!available()||document.hidden||!document.hasFocus())return;
   let device:Gamepad|null=null;
   try{device=Array.from(navigator.getGamepads?.()??[]).find(pad=>pad?.connected)??null;}catch{}
   const next=this.tracker.update(device);
   if(next.activity){if(!this.active)this.toggle(true);this.usePad=true;}
   this.pad=next;
   if(device)this.jump.set('pad',next.jump);
   else if(next.changed){
    this.jump.cancel('pad');
    this.bombHeld=false;
   }
   if(this.active&&next.swapWeaponPressed){this.rifle.cancel();swapWeapon();}
  };
 }
 readonly toggle:(enabled:boolean)=>void;
 readonly poll:()=>void;

 private release(){
  this.rifle.cancel();this.rifleRecoil=0;
  this.keys.clear();this.jump.cancel();this.mouse.clear();this.pad=EMPTY_PAD;
  this.bombHeld=false;this.recoil=0;this.aim=null;this.usePad=false;
 }
 private point(event:PointerEvent,canvas:HTMLCanvasElement){
  const rect=canvas.getBoundingClientRect();
  const x=event.clientX-rect.left-rect.width/2;
  const y=rect.top+rect.height/2-event.clientY;
  if(Math.hypot(x,y)>8){this.aim=[x,y];this.usePad=false;}
 }
 private mouseInput(event:PointerEvent){
  this.mouse.update(event.buttons,performance.now());
  this.jump.set('mouse',this.mouse.jump);
 }

 animate(actor:ReturnType<typeof avatar>,dt:number,aimAngle:number,ink:number,usingRifle:boolean){
  const p=this.p;
  const left=this.keys.has('KeyA')||this.keys.has('ArrowLeft');
  const right=this.keys.has('KeyD')||this.keys.has('ArrowRight');
  const move=Number(right)-Number(left)||this.pad.move;
  const bombHeld=this.keys.has('KeyE')||this.pad.bomb;
  const bombThrown=!bombHeld&&this.bombHeld;
  this.bombHeld=bombHeld;
  const fireHeld=!bombHeld&&!bombThrown&&(this.mouse.firing(performance.now())||this.pad.fire||this.keys.has('Enter')||this.keys.has('NumpadEnter'));
  const fluid=!bombHeld&&!bombThrown&&(this.keys.has('ShiftLeft')||this.pad.fluid);
  const jumping=this.jump.consume();
  let remaining=dt;
  let first=true;
  let rollTravel=0;
  while(remaining>0){
   const delta=Math.min(remaining,1/120),x=p.x;
   step(p,{move,up:false,down:false,fluid,jump:jumping.jump,jumpPressed:first&&jumping.jumpPressed,jumpReleased:first&&jumping.jumpReleased},stage,delta);
   if(p.rollTime>0)rollTravel+=p.x-x;
   if(Math.abs(p.x)>16)p.x=0;
   first=false;
   remaining-=delta;
  }
  const released=this.rifle.update(dt,fireHeld,usingRifle&&!p.fluid&&!bombHeld&&!bombThrown);
  this.rifleRecoil=released!==null?RIFLE_RECOIL_SECONDS:Math.max(0,this.rifleRecoil-dt);
  const shooting=usingRifle?this.rifle.level>0||this.rifleRecoil>0:fireHeld;
  const [aimX,aimY]=this.usePad?padAimDirection(this.pad,p.facing):this.aim??[Math.cos(aimAngle)*p.facing,Math.sin(aimAngle)];
  const aimLength=Math.hypot(aimX,aimY)||1;
  const aiming=this.usePad?this.pad.aiming:this.aim!==null||aimAngle!==0;
  const facing=combatPose(p.facing,aimX/aimLength,aimY/aimLength,aiming||shooting||bombHeld).facing;
  this.recoil=shooting?(this.recoil+dt*11)%1:0;
  this.rollingOffset=p.rollTime>0
   ?Math.max(-.95,Math.min(.95,this.rollingOffset+rollTravel*.32))
   :this.rollingOffset*Math.exp(-dt*9);
  actor.group.position.set(this.rollingOffset,p.y*.65,0);
  actor.runner.visible=!p.fluid;
  actor.fluid.visible=p.fluid;
  actor.animate({dt,vx:p.vx,vy:p.vy,grounded:!!p.ground,facing,aimX:aimX/aimLength,aimY:aimY/aimLength,
   aiming,ink,charge:this.rifle.level,recoil:usingRifle?this.rifleRecoil/RIFLE_RECOIL_SECONDS:shooting?1-this.recoil:0,landingDistance:p.y,shooting,visible:!p.fluid,
   rollProgress:p.rollTime>0?1-p.rollTime/ROLL_DURATION:null,rollHeading:Math.atan2(p.vy,p.vx||p.facing),
   bombHeld,bombThrown});
  actor.fluid.scale.x=p.rollTime>0?1:p.facing;
 }
}
