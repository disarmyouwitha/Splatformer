import {TouchAction,touchMovement,type TouchMovement} from './touch-input';
type Callbacks={
 activate:()=>void;
 canAct:()=>boolean;
 onWall:()=>boolean;
 jump:(held:boolean)=>void;
 cancelJump:()=>void;
 bomb:(held:boolean)=>void;
 cancelBomb:()=>void;
};
type Pointer={id:number;x:number;y:number;target:HTMLElement};
const idleMove=()=>touchMovement(0,0);
export function createTouchControls(callbacks:Callbacks){
 const left=document.getElementById('touch-move')!;
 const right=document.getElementById('touch-action')!;
 const bombButton=document.getElementById('touch-bomb')!;
 const panel=document.getElementById('touch-controls')!;
 const stick=document.getElementById('touch-stick')!;
 const thumb=document.getElementById('touch-thumb')!;
 const actionLabel=document.getElementById('touch-action-label')!;
 const action=new TouchAction();
 let movement:TouchMovement=idleMove(),leftPointer:Pointer|null=null,rightPointer:Pointer|null=null;

 const capture=(e:PointerEvent,target:HTMLElement):Pointer=>{
  e.preventDefault();target.setPointerCapture(e.pointerId);callbacks.activate();
  return {id:e.pointerId,x:e.clientX,y:e.clientY,target};
 };
 function updateStick(){
  thumb.style.transform='translate('+movement.x+'px,'+movement.y+'px)';
  left.dataset.fluid=String(movement.fluid);
 }
 function finishLeft(){
  if(leftPointer?.target.hasPointerCapture(leftPointer.id))leftPointer.target.releasePointerCapture(leftPointer.id);
  leftPointer=null;movement=idleMove();
  stick.style.removeProperty('left');stick.style.removeProperty('top');updateStick();
 }
 function clearRight(){
  if(rightPointer?.target.hasPointerCapture(rightPointer.id))rightPointer.target.releasePointerCapture(rightPointer.id);
  rightPointer=null;
  action.cancel();
  right.dataset.mode='idle';
  bombButton.dataset.held='false';
  actionLabel.textContent='TAP JUMP / HOLD FIRE';
 }
 function setActionMode(previous:typeof action.mode){
  if(previous==='surge'&&action.mode!=='surge')callbacks.cancelJump();
  if(previous!=='surge'&&action.mode==='surge')callbacks.jump(true);
  right.dataset.mode=action.mode;
  bombButton.dataset.held=String(action.mode==='bomb');
  actionLabel.textContent=action.mode==='surge'?'HOLD · RELEASE TO SURGE'
   :action.mode==='shoot'?'DRAG TO AIM':action.mode==='bomb'?'RELEASE TO THROW':'TAP JUMP / HOLD FIRE';
 }
 left.addEventListener('pointerdown',e=>{
  if(leftPointer||!callbacks.canAct()||e.pointerType!=='touch')return;
  leftPointer=capture(e,left);
  const rect=left.getBoundingClientRect();
  stick.style.left=(e.clientX-rect.left)+'px';stick.style.top=(e.clientY-rect.top)+'px';
 });
 left.addEventListener('pointermove',e=>{
  if(e.pointerId!==leftPointer?.id)return;
  e.preventDefault();movement=touchMovement(e.clientX-leftPointer.x,e.clientY-leftPointer.y,movement.fluid);updateStick();
 });
 left.addEventListener('pointerup',e=>{if(e.pointerId===leftPointer?.id)finishLeft();});
 left.addEventListener('pointercancel',e=>{if(e.pointerId===leftPointer?.id)finishLeft();});
 left.addEventListener('lostpointercapture',e=>{if(e.pointerId===leftPointer?.id)finishLeft();});
 function startRight(e:PointerEvent,kind:'action'|'bomb',target:HTMLElement){
  if(rightPointer||!callbacks.canAct()||e.pointerType!=='touch')return;
  rightPointer=capture(e,target);
  action.begin(kind,performance.now(),callbacks.onWall());
  if(kind==='bomb')callbacks.bomb(true);
  setActionMode('idle');
 }
 right.addEventListener('pointerdown',e=>startRight(e,'action',right));
 bombButton.addEventListener('pointerdown',e=>startRight(e,'bomb',bombButton));
 for(const target of [right,bombButton]){
  target.addEventListener('pointermove',e=>{
   if(e.pointerId!==rightPointer?.id)return;
   e.preventDefault();const previous=action.mode;
   action.move(e.clientX-rightPointer.x,e.clientY-rightPointer.y);setActionMode(previous);
  });
  target.addEventListener('pointerup',e=>{
   if(e.pointerId!==rightPointer?.id)return;
   e.preventDefault();
   const result=action.end(performance.now());
   if(result.mode==='bomb')callbacks.bomb(false);
   else if(result.mode==='surge')callbacks.jump(false);
   else if(result.tap){callbacks.jump(true);callbacks.jump(false);}
   clearRight();
  });
  const cancel=(e:PointerEvent)=>{
   if(e.pointerId!==rightPointer?.id)return;
   if(action.mode==='bomb')callbacks.cancelBomb();
   if(action.mode==='surge')callbacks.cancelJump();
   clearRight();
  };
  target.addEventListener('pointercancel',cancel);target.addEventListener('lostpointercapture',cancel);
 }
 return {
  get move(){return movement.move;},
  get fluid(){return movement.fluid;},
  get down(){return movement.down&&action.mode!=='surge';},
  get fire(){return action.mode==='shoot';},
  get aimX(){return action.aimX;},
  get aimY(){return action.aimY;},
  get aiming(){return action.aiming;},
  update(now:number){const previous=action.mode;action.update(now,callbacks.onWall());if(action.mode!==previous)setActionMode(previous);},
  setVisible(visible:boolean){panel.hidden=!visible;},
  clear(){finishLeft();clearRight();}
 };
}
