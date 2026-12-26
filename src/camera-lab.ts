import {placeOrbitCamera} from './orbit-camera';
import {ShoulderCamera} from './shoulder-camera';
import {block,type Block} from './physics';
import * as T from 'three';
import type {avatar} from './actors';
import {keyboardMovement} from './input';
import {PadTracker,preferredGamepad} from './gamepad';
import {DEFAULT_PHYSICS,physicsSections} from './physics-tuning';
import {TravelCamera} from './travel-camera';
import {chamberPanel} from './chamber-art';

export class CameraLab{
 private readonly scene=new T.Scene();
 private readonly camera=new T.OrthographicCamera(-5,5,3,-3,.1,60);
 private motion=new TravelCamera();
 private readonly shoulder=new ShoulderCamera();
 private readonly slabs:Block[]=[];
 private readonly pad=new PadTracker();
 private readonly keys=new Set<string>();
 private readonly controls=document.getElementById('cameraSliders')!;
 private readonly readout=document.getElementById('cameraReadout')!;
 private readonly settings={...DEFAULT_PHYSICS,directionalCamera:1};
 private readonly sliders=new Map<string,HTMLInputElement>();
 private active=false;
 private x=0;
 private vx=0;
 private facing=1;
 private holdMove=0;
 private aim=0;
 private follow=0;

 constructor(private readonly actor:ReturnType<typeof avatar>,canvas:HTMLCanvasElement){
  this.scene.background=new T.Color('#263040');
  this.scene.add(new T.HemisphereLight(0xffffff,0xbec5ff,1.9));
  const key=new T.DirectionalLight(0xffefcb,2.2);
  key.position.set(2,5,4);this.scene.add(key);
  const slab=(x:number,y:number,w:number,h:number,paintable=true)=>{
   const top=chamberPanel(0,w,2.9,false,'spillway');
   const side=chamberPanel(1,2.9,h,!paintable,'spillway');
   const face=chamberPanel(0,w,h,!paintable,'spillway');
   const mesh=new T.Mesh(new T.BoxGeometry(w,h,2.9),[side,side,top,side,face,side]);
   mesh.position.set(x,y,0);this.scene.add(mesh);
   this.slabs.push(block(x-w/2,y-h/2,w,h));
  };
  slab(0,-.7,18,1.4);slab(-8.7,1.1,.6,2.2,false);slab(8.7,1.6,.6,3.2,false);
  slab(-4.8,2.9,3.2,.5);slab(4.8,3.7,4,.5);
  for(const control of physicsSections[0].controls){
   const row=document.createElement('label'),input=document.createElement('input'),output=document.createElement('output');
   row.textContent=control.label;
   input.id='cameraLab-'+control.key;
   input.type=control.toggle?'checkbox':'range';
   input.min=String(control.min);input.max=String(control.max);input.step=String(control.step);
   input.value=String(this.settings[control.key]);input.checked=!!this.settings[control.key];
   this.sliders.set(control.key,input);
   const update=()=>{
    this.settings[control.key]=control.toggle?Number(input.checked):input.valueAsNumber;
    output.value=control.toggle?'':input.value+(control.unit==='s'?' s':control.unit);
   };
   input.oninput=update;update();
   row.append(output,input);this.controls.append(row);
  }
  const movement=['KeyA','KeyD','KeyW','KeyS','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyQ','KeyE'];
  window.addEventListener('keydown',event=>{
   if(!this.active||!movement.includes(event.code))return;
   if(event.target instanceof HTMLInputElement&&event.code.startsWith('Arrow'))return;
   event.preventDefault();this.keys.add(event.code);
  });
  window.addEventListener('keyup',event=>this.keys.delete(event.code));
  window.addEventListener('blur',()=>{this.keys.clear();this.holdMove=this.aim=0;this.pad.clear();});
  const hold=(id:string,set:(value:number)=>void,value:number)=>{
   const button=document.getElementById(id)!;
   button.onpointerdown=event=>{button.setPointerCapture(event.pointerId);set(value);};
   button.onlostpointercapture=()=>set(0);
   button.onkeydown=event=>{if(event.code==='Space'||event.code==='Enter')set(value);};
   button.onkeyup=()=>set(0);
   button.onblur=()=>set(0);
  };
  hold('cameraMoveLeft',v=>this.holdMove=v,-1);hold('cameraMoveRight',v=>this.holdMove=v,1);
  hold('cameraAimLeft',v=>this.aim=v,-1);hold('cameraAimRight',v=>this.aim=v,1);
  document.getElementById('cameraReset')!.onclick=()=>{
   this.x=this.vx=this.follow=0;this.facing=1;this.motion=new TravelCamera();
   canvas.focus({preventScroll:true});
  };
 }

 enter(){
  this.active=true;this.scene.add(this.actor.group);
 }
 leave(scene:T.Scene){
  this.active=false;this.keys.clear();this.holdMove=this.aim=0;this.pad.clear();
  scene.add(this.actor.group);
  this.actor.group.position.set(0,0,0);
 }
 private disableShoulder(){
  const toggle=this.sliders.get('shoulderCamera')!;
  toggle.checked=false;toggle.dispatchEvent(new Event('input'));
 }
 private setSlider(key:'cameraOrbit'|'cameraTilt',value:number){
  const input=this.sliders.get(key)!;
  input.value=String(value);
  input.dispatchEvent(new Event('input'));
 }
 render(renderer:T.WebGLRenderer,dt:number,aspect:number){
  let connected:Gamepad|null=null;
  try{if(document.hasFocus())connected=preferredGamepad(navigator.getGamepads?.()??[]);}catch{}
  const pad=this.pad.update(connected);
  if(pad.directionalTogglePressed)this.sliders.get('directionalCamera')!.click();
  if(pad.cameraResetPressed){
   this.disableShoulder();
   this.setSlider('cameraOrbit',DEFAULT_PHYSICS.cameraOrbit);
   this.setSlider('cameraTilt',DEFAULT_PHYSICS.cameraTilt);
  }else if(pad.cameraTogglePressed){
   this.sliders.get('shoulderCamera')!.click();
  }else if(pad.cameraLeftPressed!==pad.cameraRightPressed){
   this.disableShoulder();
   this.setSlider('cameraOrbit',this.motion.stepOrbit(pad.cameraLeftPressed?-45:45,this.settings));
  }
  const keyboard=keyboardMovement(this.keys);
  const horizontal=keyboard.move||this.holdMove||pad.move;
  const forward=Number(keyboard.up)-Number(keyboard.down)||pad.forward;
  const {move,trackMove}=this.motion.movement(horizontal,forward,this.settings);
  const aim=(this.keys.has('KeyQ')?-1:this.keys.has('KeyE')?1:0)||this.aim||(pad.aiming?pad.aimX:0);
  this.vx=T.MathUtils.damp(this.vx,move*5,13,dt);
  const next=T.MathUtils.clamp(this.x+this.vx*dt,-7.6,7.6);
  const velocity=dt?(next-this.x)/dt:0;
  this.x=next;
  if(Math.abs(velocity)>.18)this.facing=Math.sign(velocity);
  this.motion.track(dt,trackMove,velocity,this.settings);
  const orbit=this.motion.update(dt,this.settings),tilt=T.MathUtils.degToRad(this.settings.cameraTilt);
  const facing=Math.abs(aim)>.12?Math.sign(aim):this.facing;
  this.actor.group.position.set(this.x,0,-1.62);
  this.actor.group.visible=this.actor.runner.visible=true;this.actor.fluid.visible=false;
  this.actor.setCharacterAngle(this.settings.shoulderCamera?90:DEFAULT_PHYSICS.characterAngle,DEFAULT_PHYSICS.squidTilt);
  this.actor.animate({dt,vx:velocity,vy:0,grounded:true,stride:Math.abs(velocity)>.28,facing,aimX:aim||facing,aimY:pad.aimY,
   aiming:Math.abs(aim)>.12,visible:true,shooting:false,rollProgress:null,rollHeading:0,bombHeld:false,bombThrown:false});
  if(this.settings.shoulderCamera){
   const camera=this.shoulder.place(dt,this.x,0,this.motion.direction,aspect,this.settings.cameraEaseTime,this.slabs);
   this.readout.textContent='Over-the-shoulder view';
   renderer.render(this.scene,camera);
   return;
  }
  this.shoulder.disable();
  this.follow=T.MathUtils.damp(this.follow,this.x+this.motion.direction*.7,4,dt);
  placeOrbitCamera(this.camera,this.follow,1.55,20,orbit,tilt);
  this.camera.left=-2.85*aspect;this.camera.right=2.85*aspect;
  this.camera.top=2.85;this.camera.bottom=-2.85;
  this.camera.updateProjectionMatrix();
  this.readout.textContent=Math.round(T.MathUtils.euclideanModulo(T.MathUtils.radToDeg(orbit)+180,360)-180)+'° orbit';
  renderer.render(this.scene,this.camera);
 }
}
