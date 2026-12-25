import {SALMON_INK_OWNER} from './ink-palette.ts';
import {DEFAULT_PHYSICS,jumpVelocity,type PhysicsTuning} from './physics-tuning.ts';
export type Face='top'|'left'|'right'|'bottom';
export type Block={x:number,y:number,w:number,h:number,paintable:boolean,ink:Record<Face,number[]>};
export const CELL=.4, HALF=.39, HEIGHT=1.15, SWIM_HEIGHT=.62;
export const ROLL_MIN_SPEED=DEFAULT_PHYSICS.rollMinSpeed, ROLL_DURATION=.58, ROLL_ARMOR=.30, SURGE_ARMOR=1;
const WALL_DESCENT_SPEED=5.5, SURGE_CHARGE_MIN=.36;
const WALL_CONTACT_EPSILON=.015;
export const HOSTILE_SPEED_MULTIPLIER=.3;
const HOSTILE_JUMP_HEIGHT_MULTIPLIER=.7;
const ROLL_STICK=.35, ROLL_REVERSE_WINDOW=.24, ROLL_JUMP_WINDOW=.16;
type RollInput={reverseSpeed:number;reverseTime:number;wallJumpTime:number};
const rollInput=():RollInput=>({reverseSpeed:0,reverseTime:0,wallJumpTime:0});
export function block(x:number,y:number,w:number,h:number,paintable=true):Block{
 const side=(n:number)=>Array(Math.ceil(n/CELL)).fill(0) as number[];
 return {x,y,w,h,paintable,ink:{top:side(w),bottom:side(w),left:side(h),right:side(h)}};
}
export function faceCellCenter(b:Block,face:Face,index:number){
 const length=face==='top'||face==='bottom'?b.w:b.h;
 const start=index*CELL;
 return (start+Math.min(start+CELL,length))*.5;
}
export function facePoint(b:Block,face:Face,at:number){
 switch(face){
  case 'top':return {x:b.x+at,y:b.y+b.h,nx:0,ny:1};
  case 'bottom':return {x:b.x+at,y:b.y,nx:0,ny:-1};
  case 'left':return {x:b.x,y:b.y+at,nx:-1,ny:0};
  case 'right':return {x:b.x+b.w,y:b.y+at,nx:1,ny:0};
 }
}
/** Internal seams and faces buried in adjacent geometry cannot receive ink. */
export function faceExposed(b:Block,face:Face,at:number,blocks:readonly Block[]){
 const point=facePoint(b,face,at),x=point.x+point.nx*.001,y=point.y+point.ny*.001;
 return !blocks.some(other=>other!==b&&x>other.x&&x<other.x+other.w&&y>other.y&&y<other.y+other.h);
}
/** Intersect the segment with a slightly inset solid, so grazing a surface does not block splash. */
function crossesSolid(b:Block,x:number,y:number,nx:number,ny:number){
 const epsilon=.00001;
 let enter=0,exit=1;
 for(const [origin,delta,min,max] of [[x,nx-x,b.x+epsilon,b.x+b.w-epsilon],[y,ny-y,b.y+epsilon,b.y+b.h-epsilon]]){
  if(min>=max)return false;
  if(Math.abs(delta)<epsilon){if(origin<=min||origin>=max)return false;continue;}
  const a=(min-origin)/delta,c=(max-origin)/delta;
  enter=Math.max(enter,Math.min(a,c));exit=Math.min(exit,Math.max(a,c));
  if(enter>=exit)return false;
 }
 return enter<exit;
}
export function faceVisibleFrom(b:Block,face:Face,at:number,x:number,y:number,blocks:readonly Block[]){
 const p=facePoint(b,face,at);
 if((x-p.x)*p.nx+(y-p.y)*p.ny<-.00001||!faceExposed(b,face,at,blocks))return false;
 return !blocks.some(solid=>crossesSolid(solid,x,y,p.x,p.y));
}
export function paint(b:Block,face:Face,at:number,radius=1.15,owner=1,blocks:readonly Block[]=[]){
 if(!b.paintable)return;
 const a=b.ink[face];
 for(let i=0;i<a.length;i++){
  const center=faceCellCenter(b,face,i);
  if(Math.abs(center-at)<=radius&&faceExposed(b,face,center,blocks))a[i]=owner;
 }
}
export function sample(b:Block,face:Face,at:number){const a=b.ink[face];return a[Math.max(0,Math.min(a.length-1,Math.floor(at/CELL)))]||0;}
export function level(){const bs=[block(-4,-2,19,2),block(21,-2,10,2),block(30,-2,4,9),block(34,5,14,2),block(53,5,11,2),block(64,5,4,7),block(68,10,15,2),block(88,10,17,2),block(-6,-12,2,44)];
 for(let x=0;x<bs[0].w;x+=CELL)paint(bs[0],'top',x,.5);for(let x=0;x<bs[1].w;x+=CELL)paint(bs[1],'top',x,.5);
 for(let y=0;y<2.5;y+=CELL)paint(bs[2],'left',y,.5);for(let x=0;x<5;x+=CELL)paint(bs[3],'top',x,.5);for(let x=0;x<bs[4].w;x+=CELL)paint(bs[4],'top',x,.5);
 for(let y=0;y<2.5;y+=CELL)paint(bs[5],'left',y,.5);for(let x=0;x<bs[6].w;x+=CELL)paint(bs[6],'top',x,.5);for(let y=12;y<19;y+=CELL)paint(bs[8],'right',y,.7);return bs;}
export type State={x:number,y:number,vx:number,vy:number,fluid:boolean,ground:Block|null,wall:{b:Block,face:'left'|'right'}|null,rollWall:Block|null,charge:number,surgeFlight:number,surgeCrest:number|null,surgeArmor:number,rollTime:number,rollDuration:number,rollArmor:number,rollDirection:-1|1|null,rollExitFacing:boolean,stride:boolean,inkJump:boolean,rollInput:RollInput,facing:-1|1,ink:number,health:number,checkpoint:number,dead:boolean};
export type Input={move:number,up:boolean,down:boolean,fluid:boolean,jump:boolean,jumpPressed:boolean,jumpReleased:boolean,surgeHeld?:boolean,surgeReleased?:boolean};
export function player(x=1,y=0):State{return{x,y,vx:0,vy:0,fluid:false,ground:null,wall:null,rollWall:null,charge:0,surgeFlight:0,surgeCrest:null,surgeArmor:0,rollTime:0,rollDuration:ROLL_DURATION,rollArmor:0,rollDirection:null,rollExitFacing:false,stride:false,inkJump:false,rollInput:rollInput(),facing:1,ink:100,health:100,checkpoint:0,dead:false};}
/** Facing and neutral aim are locked while the squid is visibly rolling. */
export function isSquidRolling(p:State){return p.fluid&&p.rollTime>0;}
const approach=(v:number,t:number,d:number)=>v<t?Math.min(t,v+d):Math.max(t,v-d);
// A wall attachment has to be physically supported by the side of the block.
function touchesWall(p:State,height:number){
 const wall=p.wall;
 if(!wall)return false;
 const wallX=wall.face==='left'?wall.b.x-HALF:wall.b.x+wall.b.w+HALF;
 return Math.abs(p.x-wallX)<=WALL_CONTACT_EPSILON
  &&p.y<wall.b.y+wall.b.h&&p.y+height>wall.b.y;
}
function wallInkOwner(p:State,height:number){
 const wall=p.wall;
 if(!wall||!touchesWall(p,height))return 0;
 // Sample the midpoint of actual overlap to distinguish touching ink from
 // moving near the end of a painted wall.
 const bottom=Math.max(p.y,wall.b.y),top=Math.min(p.y+height,wall.b.y+wall.b.h);
 return sample(wall.b,wall.face,(bottom+top)*.5-wall.b.y);
}
export function friendlyWallContact(p:State,height=SWIM_HEIGHT){return wallInkOwner(p,height)===1;}
export const isHostileInk=(owner:number)=>owner===2||owner===SALMON_INK_OWNER;
export function hostileInkOwner(p:State){
 const floor=p.ground?sample(p.ground,'top',p.x-p.ground.x):0;
 if(isHostileInk(floor))return floor;
 const wall=wallInkOwner(p,p.fluid?SWIM_HEIGHT:HEIGHT);
 return isHostileInk(wall)?wall:0;
}
export function hostileInkContact(p:State){return hostileInkOwner(p)!==0;}
// Remember a recent reversal only while grounded on friendly ink. Once a
// normal jump or a fall leaves the surface, it cannot convert into a roll.
function rollMomentum(p:State,input:Input,swim:boolean,dt:number,minSpeed:number){
 const r=p.rollInput;
 r.reverseTime=Math.max(0,r.reverseTime-dt);
 if(!swim||p.rollDirection!==null){
  r.reverseTime=0;
  return 0;
 }
 const deliberate=Math.abs(input.move)>=ROLL_STICK;
 if(deliberate&&input.move*r.reverseSpeed>0)r.reverseTime=0;
 if(deliberate&&Math.abs(p.vx)>=minSpeed&&input.move*p.vx<0&&r.reverseTime===0){
  r.reverseSpeed=p.vx;
  r.reverseTime=ROLL_REVERSE_WINDOW;
 }
 if(deliberate&&r.reverseTime>0&&input.move*r.reverseSpeed<0&&input.jumpPressed){
  return Math.abs(r.reverseSpeed);
 }
 return 0;
}

// Jump-before-flick timing is allowed only while still physically attached to
// the painted wall. Dropping from it immediately clears the jump intent.
function wallRoll(p:State,input:Input,paintedWall:boolean,dt:number){
 const r=p.rollInput,wall=p.wall;
 r.wallJumpTime=Math.max(0,r.wallJumpTime-dt);
 if(!p.fluid||p.ground||!wall||!paintedWall||p.rollDirection!==null){
  r.wallJumpTime=0;
  return false;
 }
 if(input.jumpPressed)r.wallJumpTime=ROLL_JUMP_WINDOW;
 const away=wall.face==='left'?-1:1;
 return input.move*away>=ROLL_STICK&&r.wallJumpTime>0&&!input.jumpReleased;
}

export function step(p:State,input:Input,bs:Block[],dt:number,tuning:Readonly<PhysicsTuning>=DEFAULT_PHYSICS){
 const wasFluid=p.fluid;
 // Latch the stride through a reversal, even as horizontal speed crosses zero.
 p.stride=input.move!==0||(!p.ground&&p.stride);
 const moveFacing=input.move===0?null:input.move>0?1:-1;
 p.surgeFlight=Math.max(0,p.surgeFlight-dt);
 p.rollTime=Math.max(0,p.rollTime-dt);
 p.rollArmor=Math.max(0,p.rollArmor-dt);
 p.surgeArmor=Math.max(0,p.surgeArmor-dt);
 let height=input.fluid?SWIM_HEIGHT:HEIGHT;
 if(!input.fluid&&p.fluid&&bs.some(b=>p.x+HALF>b.x&&p.x-HALF<b.x+b.w&&p.y+HEIGHT>b.y&&p.y<b.y+b.h))height=SWIM_HEIGHT;
 p.fluid=height===SWIM_HEIGHT;
 if(moveFacing!==null&&!isSquidRolling(p)){
  p.facing=moveFacing;
  if(p.rollDirection!==null)p.rollExitFacing=true;
 }
 if(!p.fluid){
  p.rollArmor=0;
  p.rollInput=rollInput();
 }
 const groundInk=p.ground?sample(p.ground,'top',p.x-p.ground.x):0;
 const coated=groundInk===1;
 if(p.wall&&!touchesWall(p,height))p.wall=null;
 const wall=p.wall;
 const wallInk=friendlyWallContact(p,height);
 const awayFromWall=!!wall&&input.move*(wall.face==='left'?-1:1)>.08;
 if(!p.fluid||!wallInk||wall?.b!==p.rollWall||awayFromWall)p.rollWall=null;
 const swim=p.fluid&&coated;
 const rollSpeed=rollMomentum(p,input,swim,dt,tuning.rollMinSpeed);
 const surgeHeld=input.surgeHeld??input.jump,surgeReleased=input.surgeReleased??input.jumpReleased;
 const reverseSurge=p.fluid&&wallInk&&!!wall&&p.charge>=SURGE_CHARGE_MIN
  &&surgeReleased&&input.move*(wall.face==='left'?-1:1)>=ROLL_STICK;
 const rollOffWall=wallRoll(p,input,wallInk,dt);
 // Horizontal input into the wall means continue along its painted surface.
 const towardWall=!!wall&&(wall.face==='left'?input.move>.08:input.move<-.08);
 const climbing=p.fluid&&p.rollTime<=0&&wallInk&&p.surgeFlight<=0&&(p.rollWall||towardWall||input.up||input.down||p.charge>0||surgeHeld);
 p.ink=Math.min(100,p.ink+dt*(swim||climbing?29:1.8));
 if(rollSpeed>0||rollOffWall||reverseSurge){
  p.rollWall=null;
  p.facing=input.move>0?1:-1;
  // Ground rolls retain their momentum scaling relative to full swim speed.
  const groundRollVelocity=tuning.rollVelocity*Math.max(8.5/DEFAULT_PHYSICS.rollVelocity,rollSpeed/tuning.swimSpeed);
  p.vx=p.facing*(reverseSurge||rollOffWall?tuning.wallRollVelocity:groundRollVelocity);
  p.vy=jumpVelocity(rollOffWall?tuning.wallRollJumpHeight:tuning.rollJumpHeight,tuning.gravity);
  p.ground=null;
  p.charge=0;
  // A charged reversal takes the full ground-roll arc, independent of the lip.
  p.rollDuration=reverseSurge?Math.max(ROLL_DURATION,2*p.vy/tuning.gravity):ROLL_DURATION;
  p.rollTime=p.rollDuration;
  p.rollArmor=ROLL_ARMOR;
  p.rollDirection=p.facing;
  p.rollExitFacing=false;
  p.surgeCrest=null;
  if(reverseSurge)p.surgeFlight=p.rollTime;
  p.rollInput=rollInput();
  p.vy-=tuning.gravity*dt;
 }else if(p.rollTime>0){
  p.charge=0;
  if(p.surgeFlight>0&&p.vy>0&&p.vy<=tuning.gravity*dt)p.surgeArmor=SURGE_ARMOR;
  p.vy-=tuning.gravity*dt;
 }else if(climbing&&wall){
  const away=wall.face==='left'?-1:1;
  if(surgeReleased&&p.charge>=SURGE_CHARGE_MIN){
   const strength=p.charge;
   p.vy=10+(tuning.surgeSpeed-10)*strength;
   p.vx=-away*2.4;
   p.surgeCrest=wall.b.y+wall.b.h;
   p.rollInput.wallJumpTime=0;
   p.surgeFlight=0;
   p.charge=0;
  }else{
   if(surgeHeld){
    p.charge=Math.min(1,p.charge+dt*1.5);
    // Charging slips gently downward; explicit vertical input allows creeping.
    p.vy=input.down?-1:input.up?.55:p.rollWall?0:-.45;
   }else{
    if(input.jumpReleased)p.rollInput.wallJumpTime=0;
    if(p.vy>9)p.vy-=9*dt;
    else p.vy=input.down?-WALL_DESCENT_SPEED:tuning.wallSwimSpeed;
    p.charge=0;
   }
   p.vx=-away*2;
  }
 }else{
  p.charge=0;
  const target=input.move*(swim?tuning.swimSpeed:p.fluid&&p.ground?2.2:tuning.runSpeed)*(isHostileInk(groundInk)||p.inkJump?HOSTILE_SPEED_MULTIPLIER:1);
  const accel=isHostileInk(groundInk)?Math.max(tuning.runAcceleration,tuning.swimAcceleration*2):swim?tuning.swimAcceleration:p.ground?tuning.runAcceleration:tuning.airAcceleration;
  // A reversed surge is ballistic during its initial launch, not snapped back to the wall.
  if(p.surgeFlight<=0&&(p.ground||!p.fluid||input.move===0||Math.sign(p.vx)!==Math.sign(input.move)||Math.abs(p.vx)<Math.abs(target)))p.vx=approach(p.vx,target,(input.move||p.ground?accel:2)*dt);
  if(input.jumpPressed&&p.ground){
   // Shed excess momentum at takeoff and keep the ink speed cap in the air.
   p.inkJump=isHostileInk(groundInk);
   if(p.inkJump){
    const limit=tuning.runSpeed*HOSTILE_SPEED_MULTIPLIER;
    p.vx=Math.max(-limit,Math.min(limit,p.vx));
   }
   const height=tuning.jumpHeight*(p.inkJump?HOSTILE_JUMP_HEIGHT_MULTIPLIER:1);
   p.vy=swim?jumpVelocity(tuning.swimJumpHeight,tuning.gravity)+Math.abs(p.vx)*tuning.swimMomentumLift:jumpVelocity(height,tuning.gravity);
   p.ground=null;
  }
  p.vy-=tuning.gravity*dt;
 }
 // Coasting out of ink with a neutral stick keeps the direction of travel,
 // even if a brief reversal changed the facing before momentum reversed.
 if((wasFluid||p.fluid)&&p.rollDirection===null&&!p.rollExitFacing&&moveFacing===null&&Math.abs(p.vx)>.08)p.facing=p.vx>0?1:-1;
 const oldX=p.x,oldY=p.y;
 p.x+=p.vx*dt;p.wall=null;
 for(const b of bs){
  if(p.y+height<=b.y+.015||p.y>=b.y+b.h-.015)continue;
  if(oldX+HALF<=b.x+.02&&p.x+HALF>=b.x){p.x=b.x-HALF;p.vx=0;p.wall={b,face:'left'};}
  if(oldX-HALF>=b.x+b.w-.02&&p.x-HALF<=b.x+b.w){p.x=b.x+b.w+HALF;p.vx=0;p.wall={b,face:'right'};}
  if(Math.abs(p.x+HALF-b.x)<=WALL_CONTACT_EPSILON)p.wall={b,face:'left'};
  if(Math.abs(p.x-HALF-(b.x+b.w))<=WALL_CONTACT_EPSILON)p.wall={b,face:'right'};
 }
 p.y+=p.vy*dt;p.ground=null;
 for(const b of bs){
  if(p.x+HALF<=b.x+.015||p.x-HALF>=b.x+b.w-.015)continue;
  if(p.vy<=0&&oldY>=b.y+b.h-.025&&p.y<=b.y+b.h){p.y=b.y+b.h;p.vy=0;p.ground=b;p.surgeFlight=0;p.rollTime=0;p.rollArmor=0;
   if(p.rollDirection!==null){
    if(moveFacing!==null){
     p.facing=moveFacing;
     p.rollExitFacing=true;
    }else if(!p.rollExitFacing){
     p.facing=Math.abs(p.vx)>.05?(p.vx>0?1:-1):p.rollDirection;
    }
    p.rollDirection=null;
   }}
  if(p.vy>0&&oldY+height<=b.y+.025&&p.y+height>=b.y){p.y=b.y-height;p.vy=0;}
 }
 if(p.ground){
  p.inkJump=false;
  p.stride=input.move!==0;
 }
 // Releasing the stick after an exit turn keeps that facing until the
 // residual momentum has stopped or caught up with the new direction.
 if(p.rollExitFacing&&p.vx*p.facing>=-.08)p.rollExitFacing=false;
 // Wall contact can change during the vertical integration.
 if(p.wall&&!touchesWall(p,height))p.wall=null;
 // A roll colliding with painted wall can transfer directly into a climb.
 if(p.fluid&&p.rollTime>0&&p.wall&&friendlyWallContact(p,height)){
  p.rollWall=p.wall.b;
  p.surgeFlight=0;
  p.rollTime=0;
  p.rollDirection=null;
  p.rollExitFacing=false;
  p.vy=Math.max(0,p.vy);
 }
 // Keep the charged climb speed. At the ledge, reduce the remaining upward
 // kinetic energy by half, yielding roughly half the extra ballistic height.
 // A surge that cannot reach the lip still grants armor at its natural apex.
 if(p.surgeCrest!==null&&(p.y>=p.surgeCrest||p.vy<=0)){
  if(p.y>=p.surgeCrest&&p.vy>0)p.vy*=Math.SQRT1_2;
  p.surgeArmor=SURGE_ARMOR;
  p.surgeCrest=null;
 }
 // At the lip of a wall, retaining inward input carries the swimmer over.
 if(p.y < -10)p.dead=true;
}
export function hitBlock(bs:Block[],x:number,y:number,nx:number,ny:number){
 let best:{b:Block,face:Face,t:number,at:number,x:number,y:number}|null=null;
 const dx=nx-x,dy=ny-y;
 function tryFace(b:Block,face:Face,t:number,at:number,len:number){
  if(t<0||t>1||at<0||at>len||best&&best.t<=t)return;
  best={b,face,t,at,x:x+dx*t,y:y+dy*t};
 }
 for(const b of bs){
 if(dx>0){const t=(b.x-x)/dx;tryFace(b,'left',t,y+dy*t-b.y,b.h);}
 if(dx<0){const t=(b.x+b.w-x)/dx;tryFace(b,'right',t,y+dy*t-b.y,b.h);}
 if(dy<0){const t=(b.y+b.h-y)/dy;tryFace(b,'top',t,x+dx*t-b.x,b.w);}
 if(dy>0){const t=(b.y-y)/dy;tryFace(b,'bottom',t,x+dx*t-b.x,b.w);}
 }return best as {b:Block,face:Face,t:number,at:number,x:number,y:number}|null;
}
