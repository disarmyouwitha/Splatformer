import {SALMON_INK_OWNER} from './ink-palette.ts';
import {DEFAULT_PHYSICS,jumpVelocity,type PhysicsTuning} from './physics-tuning.ts';
export type Face='top'|'left'|'right'|'bottom';
export type Block={x:number,y:number,w:number,h:number,paintable:boolean,ink:Record<Face,number[]>;
 sealed?:Face[];topOnly?:true;
 trail?:Partial<Record<Face,Set<number>>>};
export const CELL=.4, HALF=.39, HEIGHT=1.15, SWIM_HEIGHT=.62;
// A squid can flatten into a half-height ledge opening. Ink resolution is unrelated.
export const MIN_SWIM_CLEARANCE=.4;
export const ROLL_DURATION=.58, ROLL_ARMOR=.30, SURGE_ARMOR=1;
const WALL_DESCENT_SPEED=5.5, SURGE_CHARGE_MIN=.36;
const WALL_CONTACT_EPSILON=.015;
const LEDGE_JUMP_GRACE=.12, WALL_LIP_GRACE=.15;
export const HOSTILE_SPEED_MULTIPLIER=.3;
const UPRIGHT_JUMP_HEIGHT=1.63;
const HOSTILE_JUMP_HEIGHT_MULTIPLIER=.7;
const ROLL_STICK=.35, ROLL_REVERSE_WINDOW=.24, ROLL_JUMP_WINDOW=.16;
type WallContact={b:Block;face:'left'|'right'};
type RollInput={reverseSpeed:number;reverseTime:number;wallJumpTime:number;ledgeTime:number;ledgeInk:number;lipTime:number;
 lip:WallContact|null};
const rollInput=():RollInput=>({reverseSpeed:0,reverseTime:0,wallJumpTime:0,ledgeTime:0,ledgeInk:0,lipTime:0,lip:null});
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
export const takesInk=(b:Block,face:Face)=>b.paintable&&!b.sealed?.includes(face);
export function paint(b:Block,face:Face,at:number,radius=1.15,owner=1,blocks:readonly Block[]=[]){
 if(!takesInk(b,face))return false;
 let changed=false;
 const a=b.ink[face];
 for(let i=0;i<a.length;i++){
  const center=faceCellCenter(b,face,i);
  if(Math.abs(center-at)>radius||!faceExposed(b,face,center,blocks))continue;
  const widened=b.trail?.[face]?.delete(i);
  changed=changed||a[i]!==owner||!!widened;
  a[i]=owner;
 }
 return changed;
}
export function sample(b:Block,face:Face,at:number){const a=b.ink[face];return a[Math.max(0,Math.min(a.length-1,Math.floor(at/CELL)))]||0;}
export type State={/** A turn may have left her behind something, and she has not shown since. */turned?:boolean;
 dropFrom?:Block;frontDrop?:boolean;dropJumpHeld?:boolean;spawnInk?:boolean;swimHeld?:boolean;emergeForeground?:boolean;swimHeight?:number;
 /** How deep in the room she is, as this view shows it, and the height of the ground she was last on. */
 z:number;supportTop?:number;
 x:number,y:number,vx:number,vy:number,fluid:boolean,ground:Block|null,wall:WallContact|null,
 wallCoatDelay:number;coatWall?:WallContact;ledgeHang:Block|null,rollWall:Block|null,charge:number,surgeFlight:number,
 surgeCrest:number|null,surgeArmor:number,rollTime:number,rollDuration:number,rollArmor:number,rollDirection:-1|1|null,
 rollExitFacing:boolean,stride:boolean,inkJump:boolean,rollInput:RollInput,facing:-1|1,ink:number,health:number,checkpoint:number,
 dead:boolean};
export type Input={move:number,up:boolean,down:boolean,fluid:boolean,jump:boolean,jumpPressed:boolean,jumpReleased:boolean,
 /** Whether a block stops her at its side. Without an answer, a full one does and a top-only one does not. */
 stopsAtSide?:(block:Block,height:number,fromX:number)=>boolean;
 /** Whether a block over her stops her going up, with her feet at `y`. Without an answer, any full one does. */
 stopsHead?:(block:Block,y:number,height:number)=>boolean;
 /** Whether steering from one place to another is stopped because it would hide her. In the air it mostly is not. */
 hidesMove?:(fromX:number,toX:number,height:number)=>boolean;
 /** How far she gets along the ground before a monster stops her. A jump or a roll gets past. */
 monsterAhead?:(fromX:number,toX:number,height:number)=>number;
 /** Whether she shows now, but catching an edge would put her at `x`, where she is hidden. In the air as well. */
 hidesGrab?:(x:number,height:number)=>boolean;
 jumpCeilings?:()=>Block[];climbUp?:boolean;/** How far to the side a ceiling pushes her when she stands up, if one is over her. */ceilingPush?:()=>number|undefined;canGrip?:(block:Block,face:'left'|'right',height:number)=>boolean;canLand?:(block:Block)=>boolean;offDepth?:(block:Block)=>boolean;surgeHeld?:boolean,surgeReleased?:boolean;projectedWall?:Block;walkAround?:(fromX:number,toX:number,height:number)=>boolean};
export function player(x=1,y=0,z=0):State{
 return{x,y,z,vx:0,vy:0,fluid:false,ground:null,wall:null,wallCoatDelay:0,ledgeHang:null,rollWall:null,charge:0,surgeFlight:0,surgeCrest:null,
  surgeArmor:0,rollTime:0,rollDuration:ROLL_DURATION,rollArmor:0,rollDirection:null,rollExitFacing:false,stride:false,inkJump:false,
  rollInput:rollInput(),facing:1,ink:100,health:100,checkpoint:0,dead:false};
}
/** Which way she is about to fall off, or 0. Three lines go down from her: one from each side and one from the middle. With no floor
    under two of them, she is off balance. */
export function offBalance(p:State,blocks:readonly Block[]):-1|0|1{
 if(!p.ground||p.fluid)return 0;
 const floors=[p.ground,...blocks].filter(b=>Math.abs(b.y+b.h-p.y)<.03);
 const held=(x:number)=>floors.some(b=>x>=b.x-.001&&x<=b.x+b.w+.001);
 const left=held(p.x-HALF),right=held(p.x+HALF);
 if(Number(left)+Number(held(p.x))+Number(right)>1)return 0;
 return left===right?p.facing:left?1:-1;
}
/** Facing and neutral aim are locked while the squid is visibly rolling. */
export function isSquidRolling(p:State){return p.fluid&&p.rollTime>0;}
const approach=(v:number,t:number,d:number)=>v<t?Math.min(t,v+d):Math.max(t,v-d);
// A wall attachment has to be physically supported by the side of the block.
function touchesWall(p:State,height:number){
 const wall=p.wall;
 if(!wall)return false;
 const wallX=wall.face==='left'?wall.b.x-HALF:wall.b.x+wall.b.w+HALF;
 return Math.abs(p.x-wallX)<=WALL_CONTACT_EPSILON
  &&p.y<wall.b.y+wall.b.h&&p.y+height>wall.b.y+.001;
}
function contactInk(p:State,height:number,wall:WallContact){
 // Sample the midpoint of actual overlap to distinguish touching ink from
 // moving near the end of a painted wall.
 const bottom=Math.max(p.y,wall.b.y),top=Math.min(p.y+height,wall.b.y+wall.b.h);
 return sample(wall.b,wall.face,(bottom+top)*.5-wall.b.y);
}
function wallInkOwner(p:State,height:number){
 return p.wall&&touchesWall(p,height)?contactInk(p,height,p.wall):0;
}
export function friendlyWallContact(p:State,height=p.swimHeight??SWIM_HEIGHT){return wallInkOwner(p,height)===1;}
export const isHostileInk=(owner:number)=>owner===2||owner===SALMON_INK_OWNER;
export function groundInkOwner(p:State){
 if(!p.ground)return 0;
 return p.spawnInk?1:sample(p.ground,'top',p.x-p.ground.x);
}
export function hostileInkOwner(p:State){
 const floor=groundInkOwner(p);
 if(isHostileInk(floor))return floor;
 const wall=wallInkOwner(p,p.fluid?p.swimHeight??SWIM_HEIGHT:HEIGHT);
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

// Retain a brief roll window at a painted lip, including the first step onto it.
function wallRoll(p:State,input:Input,paintedWall:boolean,dt:number){
 const r=p.rollInput;
 r.wallJumpTime=Math.max(0,r.wallJumpTime-dt);
 r.lipTime=Math.max(0,r.lipTime-dt);
 if(paintedWall&&p.wall&&!p.ground&&p.wall.b.y+p.wall.b.h-p.y<1){
  r.lip=p.wall;
  r.lipTime=WALL_LIP_GRACE;
 }
 const lip=r.lip;
 const lipX=lip&&(lip.face==='left'?lip.b.x-HALF:lip.b.x+lip.b.w+HALF);
 const nearLip=lip&&lipX!==null&&r.lipTime>0&&(!p.ground||p.ground===lip.b)
  &&Math.abs(p.x-lipX)<.68&&Math.abs(p.y-lip.b.y-lip.b.h)<1;
 const wall=paintedWall&&!p.ground?p.wall:nearLip?lip:null;
 if(!p.fluid||!wall||p.rollDirection!==null){
  r.wallJumpTime=0;
  return false;
 }
 if(input.jumpPressed)r.wallJumpTime=ROLL_JUMP_WINDOW;
 const away=wall.face==='left'?-1:1;
 return input.move*away>=ROLL_STICK&&r.wallJumpTime>0&&!input.jumpReleased;
}

function catchPaintedWall(p:State,input:Input,blocks:Block[]){
 if(p.dropFrom||!p.fluid||p.ground||p.wall||p.rollTime>0||p.surgeFlight>0
  ||p.vy>0||p.vy< -2.9||Math.abs(p.vx)>2.65||p.wallCoatDelay>.12)return;
 let best:{b:Block;face:'left'|'right';x:number;gap:number}|undefined;
 for(const b of blocks){
  if(b.topOnly||p.rollDirection!==null&&!(input.climbUp??input.up)&&input.offDepth?.(b))continue;
  const top=b.y+b.h;
  if(p.y>=top-.015||p.y+(p.swimHeight??SWIM_HEIGHT)<=b.y+.015)continue;
  if(top-p.y>1.22&&p.wallCoatDelay<=0)continue;
  const face=p.x<b.x?'left':p.x>b.x+b.w?'right':null;
  if(!face||input.canGrip?.(b,face,p.swimHeight??SWIM_HEIGHT)===false)continue;
  const outside=face==='left'?-1:1;
  const x=face==='left'?b.x-HALF:b.x+b.w+HALF;
  const gap=(p.x-x)*outside;
  if(gap<-.001||gap>.24||input.move*outside>.10||best&&gap>=best.gap)continue;
  const contact=(Math.max(p.y,b.y)+Math.min(p.y+(p.swimHeight??SWIM_HEIGHT),top))*.5-b.y;
  if(sample(b,face,contact)!==1)continue;
  if(blocks.some(other=>!other.topOnly&&other!==b&&x+HALF>other.x+.015&&x-HALF<other.x+other.w-.015
   &&p.y+(p.swimHeight??SWIM_HEIGHT)>other.y+.015&&p.y<other.y+other.h-.015))continue;
  best={b,face,x,gap};
 }
 if(!best)return;
 p.x=best.x;p.vx=0;p.vy=Math.max(p.vy,-.52);
 p.wall={b:best.b,face:best.face};
 p.ledgeHang=best.b;
}

// At the edge of friendly ink, an upward squid can splash one exposed dry cell.
// Recoil separates the squid briefly so the player has to catch the wall again.
// `paint` puts the ink on the wall. If the wall refuses it, she spends nothing and keeps her grip.
export function advanceWallCoat(p:State,blocks:Block[],paint:(b:Block,face:'left'|'right',at:number)=>boolean){
 if(!p.fluid||p.ground||!p.wall||p.rollTime>0||p.charge>0||p.surgeFlight>0||p.surgeCrest!==null
  ||p.wallCoatDelay>.12||p.ink<4||p.vy<=0||!friendlyWallContact(p))return null;
 const {b,face}=p.wall;
 const contact=p.y+SWIM_HEIGHT*.5-b.y;
 const index=Math.floor((contact+.16)/CELL);
 if(!takesInk(b,face)||index<1||b.ink[face][index]!==0||b.ink[face][index-1]!==1
  ||!faceExposed(b,face,faceCellCenter(b,face,index),blocks)||!paint(b,face,index*CELL+CELL/2))return null;
 const away=face==='left'?-1:1;
 p.coatWall=p.wall;
 p.ink-=4;
 p.wallCoatDelay=.24;
 p.wall=null;p.rollWall=null;p.ledgeHang=null;
 // Keep the existing collision checks responsible for the displacement.
 p.vx=away*1.25;p.vy=.43;
 return b;
}

type Tuning=Readonly<PhysicsTuning>;
type Heading=-1|1|null;
/** The wall being touched, and whether its ink holds the runner. `away` is while the stick points off it. */
type Grip={wall:WallContact|null;painted:boolean;away:boolean};

function runTimers(p:State,dt:number){
 p.surgeFlight=Math.max(0,p.surgeFlight-dt);
 p.wallCoatDelay=Math.max(0,p.wallCoatDelay-dt);
 p.rollTime=Math.max(0,p.rollTime-dt);
 p.rollArmor=Math.max(0,p.rollArmor-dt);
 p.surgeArmor=Math.max(0,p.surgeArmor-dt);
}
/** How fast a ceiling pushes her out, in meters per second. It slows down at the end. */
const CEILING_PUSH=5;
/** Squid or Inkling, and which way she faces. She stands up as soon as she lets go, or once a ceiling has `pushed` her out
    from under it. Returns her height. */
function takeForm(p:State,input:Input,bs:Block[],moveFacing:Heading,pushed:boolean){
 let height=input.fluid||pushed||p.dropFrom&&p.fluid?SWIM_HEIGHT:HEIGHT;
 p.fluid=height===SWIM_HEIGHT;
 if(moveFacing!==null&&!isSquidRolling(p)){
  p.facing=moveFacing;
  if(p.rollDirection!==null)p.rollExitFacing=true;
 }
 if(!p.fluid){
  p.rollArmor=0;
  p.rollInput=rollInput();
 }
 // Test the approaching corner against the actual underside. A step can
 // end exactly at the next ledge, leaving a clear route down to the floor.
 if(p.fluid){
  for(const b of bs){
   if(b.topOnly)continue;
   const gap=b.y-p.y;
   // A painted step can meet a low ceiling exactly at its lip. Make room
   // for the crest before the next vertical step would hit that ceiling.
   if(p.wall&&p.wall.b!==b&&p.y+MIN_SWIM_CLEARANCE>p.wall.b.y+.015&&friendlyWallContact(p)&&!input.down&&
    (input.up||input.move*(p.wall.face==='left'?1:-1)>.08)&&
    p.x+HALF>b.x+.015&&p.x-HALF<b.x+b.w-.015){
    const clearance=b.y-p.wall.b.y-p.wall.b.h;
    if(clearance>=MIN_SWIM_CLEARANCE&&clearance<SWIM_HEIGHT)height=MIN_SWIM_CLEARANCE;
   }
   if(input.up&&p.ground&&!p.wall&&gap>0&&gap<SWIM_HEIGHT){
    if(Math.abs(p.x+HALF-b.x)<=WALL_CONTACT_EPSILON&&input.canGrip?.(b,'left',height)!==false)p.wall={b,face:'left'};
    if(Math.abs(p.x-HALF-b.x-b.w)<=WALL_CONTACT_EPSILON&&input.canGrip?.(b,'right',height)!==false)p.wall={b,face:'right'};
   }
   if(gap<MIN_SWIM_CLEARANCE-.001||gap>=height)continue;
   const inside=p.x+HALF>b.x+.001&&p.x-HALF<b.x+b.w-.001;
   const entering=!input.up&&!input.jump&&!input.jumpPressed&&!input.surgeHeld&&
    (input.move>0&&p.x+HALF<=b.x+.001&&p.x+HALF>=b.x-.24||
     input.move<0&&p.x-HALF>=b.x+b.w-.001&&p.x-HALF<=b.x+b.w+.24);
   if(inside||entering)height=gap;
  }
 }
 p.swimHeight=p.fluid?height:undefined;
 return height;
}
function gripWall(p:State,input:Input,height:number,bs:Block[]):Grip{
 if(p.wall&&(!bs.includes(p.wall.b)||!touchesWall(p,height)))p.wall=null;
 const {wall}=p,painted=friendlyWallContact(p,height);
 const away=!!wall&&input.move*(wall.face==='left'?-1:1)>.08;
 if(!p.fluid||!painted||wall?.b!==p.rollWall||away)p.rollWall=null;
 if(!p.fluid||!painted||wall?.b!==p.ledgeHang||away||p.ground)p.ledgeHang=null;
 return {wall,painted,away};
}
type RollStart={speed:number;offWall:boolean;reverseSurge:boolean};
function startRoll(p:State,input:Input,{speed,offWall,reverseSurge}:RollStart,dt:number,tuning:Tuning){
 p.rollWall=null;
 p.facing=input.move>0?1:-1;
 // Ground rolls retain their momentum scaling relative to full swim speed.
 const groundRollVelocity=tuning.rollVelocity*Math.max(8.5/DEFAULT_PHYSICS.rollVelocity,speed/tuning.swimSpeed);
 p.vx=p.facing*(reverseSurge||offWall?tuning.wallRollVelocity:groundRollVelocity);
 p.vy=jumpVelocity(offWall?tuning.wallRollJumpHeight:tuning.rollJumpHeight,tuning.gravity);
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
}
/** Swimming on a painted wall: up, down, charging a surge or letting it go. */
function climbWall(p:State,input:Input,wall:WallContact,height:number,surge:{held:boolean;released:boolean},dt:number,tuning:Tuning){
 const away=wall.face==='left'?-1:1;
 if(surge.released&&p.charge>=SURGE_CHARGE_MIN){
  const strength=p.charge;
  p.vy=10+(tuning.surgeSpeed-10)*strength;
  p.vx=-away*2.4;
  p.surgeCrest=wall.b.y+wall.b.h;
  p.rollInput.wallJumpTime=0;
  p.surgeFlight=0;
  p.charge=0;
 }else{
  if(surge.held){
   p.charge=Math.min(1,p.charge+dt*1.5);
   // Charging slips gently downward; explicit vertical input allows creeping.
   p.vy=input.down?-1:input.up?.55:p.rollWall?0:-.45;
   // A short projected wall can hold the charge at its lower edge.
   if(input.projectedWall===wall.b&&!input.down&&!input.up&&p.vy<0)
    p.vy=Math.max(p.vy,Math.min(0,(wall.b.y-height+.05-p.y)/dt));
  }else{
   if(input.jumpReleased)p.rollInput.wallJumpTime=0;
   if(p.vy>9)p.vy-=9*dt;
   else{
    const at=Math.floor((p.y+height*.5-wall.b.y)/CELL);
    const trail=wall.b.trail?.[wall.face]?.has(at);
    p.vy=input.down?-WALL_DESCENT_SPEED:tuning.wallSwimSpeed*(trail ? .44 : 1);
   }
   p.charge=0;
  }
  p.vx=-away*2;
 }
}
function jumpOff(p:State,groundInk:number,tuning:Tuning,up:boolean){
 const r=p.rollInput;
 // Shed excess momentum at takeoff and keep the ink speed cap in the air.
 const takeoffInk=p.ground?groundInk:r.ledgeInk;
 p.inkJump=isHostileInk(takeoffInk);
 if(p.inkJump){
  const limit=tuning.runSpeed*HOSTILE_SPEED_MULTIPLIER;
  p.vx=Math.max(-limit,Math.min(limit,p.vx));
 }
 const assist=up&&tuning.upJumpAssist ? .2 : 0;
 const height=(tuning.jumpHeight+assist)*(p.inkJump?HOSTILE_JUMP_HEIGHT_MULTIPLIER:1);
 r.ledgeTime=0;
 p.vy=p.fluid&&takeoffInk===1?jumpVelocity(tuning.swimJumpHeight+assist,tuning.gravity)+Math.abs(p.vx)*tuning.swimMomentumLift
  :jumpVelocity(height,tuning.gravity);
 p.ground=null;
}
/** Running, swimming along a floor, and moving through the air. */
function moveFreely(p:State,input:Input,bs:Block[],groundInk:number,grip:Grip,dt:number,tuning:Tuning){
 const swim=p.fluid&&groundInk===1;
 const target=input.move*(swim?tuning.swimSpeed
  :p.fluid&&p.ground?2.2:tuning.runSpeed)*(isHostileInk(groundInk)||p.inkJump?HOSTILE_SPEED_MULTIPLIER:1);
 const accel=isHostileInk(groundInk)?Math.max(tuning.runAcceleration,tuning.swimAcceleration*2)
  :swim?tuning.swimAcceleration:p.ground?tuning.runAcceleration:tuning.airAcceleration;
 // A reversed surge is ballistic during its initial launch, not snapped back to the wall.
 if(p.surgeFlight<=0&&(p.ground||!p.fluid||input.move===0||Math.sign(p.vx)!==Math.sign(input.move)
  ||Math.abs(p.vx)<Math.abs(target)))p.vx=approach(p.vx,target,(input.move||p.ground?accel:2)*dt);
 // Let a dry squid tip over once most of its body hangs past the lip.
 if(p.fluid&&p.ground&&groundInk===0&&!input.move&&!input.jumpPressed){
  const deck=p.ground;
  const overhang=p.x<deck.x?p.x-deck.x:p.x>deck.x+deck.w?p.x-deck.x-deck.w:0;
  if(Math.abs(overhang)>.24&&faceExposed(deck,overhang<0?'left':'right',deck.h-.03,bs)){
   p.vx+=Math.sign(overhang)*tuning.gravity*.38*dt;
  }
 }
 if(input.jumpPressed&&(p.ground||(p.fluid&&p.rollInput.ledgeTime>0&&!grip.away)))jumpOff(p,groundInk,tuning,input.up);
 p.vy-=tuning.gravity*dt;
}
// Up can catch a face already crossing the squid's body, from either direction.
function grabTopOnly(p:State,bs:Block[],height:number,input:Input){
 let nearest=HALF+WALL_CONTACT_EPSILON;
 let target:WallContact|undefined;
 for(const b of bs){
  if(!b.topOnly||p.y+height<=b.y+.015||p.y>=b.y+b.h-.015)continue;
  const face=p.x<b.x+b.w/2?'left':'right';
  if(input.canGrip?.(b,face,height)===false)continue;
  const distance=Math.abs(p.x-(face==='left'?b.x:b.x+b.w));
  if(distance>nearest||contactInk(p,height,{b,face})!==1)continue;
  const x=face==='left'?b.x-HALF:b.x+b.w+HALF;
  if(bs.some(other=>!other.topOnly&&x+HALF>other.x+.015&&x-HALF<other.x+other.w-.015
   &&p.y+height>other.y+.015&&p.y<other.y+other.h-.015))continue;
  if(input.hidesGrab?.(x,height))continue;
  nearest=distance;
  target={b,face};
 }
 if(!target)return;
 p.x=target.face==='left'?target.b.x-HALF:target.b.x+target.b.w+HALF;
 p.wall=target;
 p.vx=0;
}
function moveSideways(p:State,bs:Block[],height:number,dt:number,climbTopOnly:boolean,input:Input,canPass:boolean){
 const oldX=p.x;
 const chargingWall=p.charge>0?p.wall:null;
 p.x+=p.vx*dt;p.wall=null;
 if(p.ground&&input.move*p.vx>0&&p.rollTime<=0&&!(p.fluid&&(input.climbUp??input.up)))
  input.walkAround?.(oldX,p.x,height);
 for(const b of bs){
  if(p.y+height<=b.y+.015||p.y>=b.y+b.h-.015)continue;
  const offDepth=p.rollDirection!==null&&input.offDepth?.(b);
  const climbUp=input.climbUp??input.up;
  // A roll can start with the leading edge already overlapping a projected wall.
  const reach=offDepth&&climbUp&&p.rollTime>0?HALF:.02;
  const face=oldX+HALF<=b.x+reach?'left':oldX-HALF>=b.x+b.w-reach?'right':undefined;
  const toward=face==='left'?1:-1;
  const grip=face&&input.canGrip?.(b,face,height)!==false;
  const grabbing=!!(b.topOnly&&climbTopOnly&&face&&grip&&(!offDepth||climbUp)&&
   contactInk(p,height,{b,face})===1);
  if(b.topOnly&&!grabbing){
   if(face&&(p.x-oldX)*toward>0&&(face==='left'?p.x+HALF>=b.x:p.x-HALF<=b.x+b.w)&&input.stopsAtSide?.(b,height,oldX)){
    p.x=face==='left'?b.x-HALF:b.x+b.w+HALF;
    p.vx=0;
   }
   continue;
  }
  const skip=!grip||offDepth&&!climbUp;
  const crossing=face==='left'?p.x+HALF>=b.x:face==='right'&&p.x-HALF<=b.x+b.w;
  if(crossing&&face){
   const rollCatch=grip&&offDepth&&climbUp&&p.rollTime>0&&p.vx*toward>0&&contactInk(p,height,{b,face})===1;
   const wantsClimb=!b.topOnly&&p.fluid&&!skip&&climbUp&&contactInk(p,height,{b,face})===1;
   if(canPass&&!grabbing&&!rollCatch&&!wantsClimb&&input.stopsAtSide?.(b,height,oldX)===false)continue;
   p.x=face==='left'?b.x-HALF:b.x+b.w+HALF;
   p.vx=0;
   if(!skip&&(!b.topOnly||grabbing))p.wall={b,face};
  }
  if(skip)continue;
  if(Math.abs(p.x+HALF-b.x)<=WALL_CONTACT_EPSILON)p.wall={b,face:'left'};
  if(Math.abs(p.x-HALF-(b.x+b.w))<=WALL_CONTACT_EPSILON&&input.canGrip?.(b,'right',height)!==false)p.wall={b,face:'right'};
 }
 // She may overlap an edge already, after a landing. She still does not walk in behind it.
 if(p.x!==oldX&&input.hidesMove?.(oldX,p.x,height)){p.x=oldX;p.vx=0;}
 if(p.ground&&p.x!==oldX&&p.rollTime<=0&&p.surgeFlight<=0){
  const x=input.monsterAhead?.(oldX,p.x,height)??p.x;
  if(x!==p.x){p.x=x;p.vx=0;}
 }
 // Several walls can share a projected edge. Keep the original grip until
 // the squid leaves its painted face, regardless of contact iteration order.
 if(chargingWall){
  p.wall=chargingWall;
  if(!friendlyWallContact(p,height)){p.wall=null;p.charge=0;}
 }
}
function land(p:State,b:Block,moveFacing:Heading){
 p.dropFrom=undefined;
 p.y=b.y+b.h;p.vy=0;p.ground=b;
 p.surgeFlight=0;p.rollTime=0;p.rollArmor=0;
 if(p.rollDirection!==null){
  if(moveFacing!==null){
   p.facing=moveFacing;
   p.rollExitFacing=true;
  }else if(!p.rollExitFacing){
   p.facing=Math.abs(p.vx)>.05?(p.vx>0?1:-1):p.rollDirection;
  }
  p.rollDirection=null;
 }
}
export function overlapsCeiling(x:number,top:number,b:Block){
 return !b.topOnly&&top<=b.y+.025&&x+HALF>b.x+.015&&x-HALF<b.x+b.w-.015;
}
function moveVertically(p:State,bs:Block[],height:number,moveFacing:Heading,dt:number,roofs:Block[],input:Input){
 const oldY=p.y;
 p.y+=p.vy*dt;p.ground=null;
 // The upright jump pose extends above the compact movement collider.
 const headroom=p.fluid?height:UPRIGHT_JUMP_HEIGHT;
 const ceilings=p.vy>0&&input.jumpCeilings?[...bs,...input.jumpCeilings()]:bs;
 for(const b of ceilings){
  if(p.vy>0&&p.y+headroom>=b.y&&(input.stopsHead?.(b,oldY,height)??overlapsCeiling(p.x,oldY+height,b))){
   p.y=Math.max(oldY,b.y-headroom);
   p.vy=0;
  }
 }
 if(p.vy>0)return;
 let support:Block|undefined;
 for(const b of roofs.length?roofs.concat(bs):bs){
  if(p.x+HALF<=b.x+.015||p.x-HALF>=b.x+b.w-.015)continue;
  const top=b.y+b.h;
  if(oldY>=top-.025&&p.y<=top&&(!support||top>=support.y+support.h)&&input.canLand?.(b)!==false)support=b;
 }
 if(support)land(p,support,moveFacing);
}

/** What follows from where the runner ended up: landing, catching a wall, and the end of a roll or a surge. */
function settle(p:State,input:Input,bs:Block[],height:number){
 if(p.ground){
  p.inkJump=false;
  p.stride=input.move!==0;
 }
 // Releasing the stick after an exit turn keeps that facing until the
 // residual momentum has stopped or caught up with the new direction.
 if(p.rollExitFacing&&p.vx*p.facing>=-.08)p.rollExitFacing=false;
 // Wall contact can change during the vertical integration.
 if(p.wall&&!touchesWall(p,height)){
  // Keep moving onto the step when the stick points straight up.
  if(p.fluid&&input.up&&!input.move&&p.y>=p.wall.b.y+p.wall.b.h&&sample(p.wall.b,p.wall.face,p.wall.b.h)===1)
   p.vx=p.wall.face==='left'?2:-2;
  p.wall=null;
 }
 catchPaintedWall(p,input,bs);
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
}

/** Moves the runner on by one step of the clock. */
export function step(p:State,input:Input,bs:Block[],dt:number,tuning:Tuning=DEFAULT_PHYSICS,roofs:Block[]=[]){
 const wasFluid=p.fluid;
 // Latch the stride through a reversal, even as horizontal speed crosses zero.
 p.stride=input.move!==0||(!p.ground&&p.stride);
 const moveFacing:Heading=input.move===0?null:input.move>0?1:-1;
 runTimers(p,dt);
 const push=!input.fluid&&p.fluid&&!p.dropFrom?input.ceilingPush?.():undefined;
 const height=takeForm(p,input,bs,moveFacing,push!==undefined);
 const groundInk=groundInkOwner(p),swim=p.fluid&&groundInk===1,r=p.rollInput;
 if(p.fluid&&p.ground){r.ledgeTime=LEDGE_JUMP_GRACE;r.ledgeInk=groundInk;}
 else r.ledgeTime=Math.max(0,r.ledgeTime-dt);
 const surge={held:input.surgeHeld??input.jump,released:input.surgeReleased??input.jumpReleased};
 // An existing grip stays through the charge and launch even with a neutral stick.
 const charging=!!p.wall?.b.topOnly&&(surge.held||surge.released||p.surgeCrest!==null);
 // Resolve the reversal before a nearby top-only face can zero the swim speed.
 const rollSpeed=rollMomentum(p,input,swim,dt,tuning.rollMinSpeed);
 const climbTopOnly=p.fluid&&!p.dropFrom&&(input.up||charging);
 if(p.wall?.b.topOnly&&!climbTopOnly)p.wall=null;
 if(!rollSpeed&&climbTopOnly&&!p.wall&&p.rollTime<=0&&p.surgeFlight<=0&&p.wallCoatDelay<=.12)
  grabTopOnly(p,bs,height,input);
 if(p.wall&&input.canGrip?.(p.wall.b,p.wall.face,height)===false)p.wall=null;
 const grip=gripWall(p,input,height,bs),{wall,painted}=grip;
 const roll:RollStart={
  speed:rollSpeed,
  reverseSurge:p.fluid&&painted&&!!wall&&p.charge>=SURGE_CHARGE_MIN
   &&surge.released&&input.move*(wall.face==='left'?-1:1)>=ROLL_STICK,
  offWall:wallRoll(p,input,painted,dt)
 };
 // Horizontal input into the wall means continue along its painted surface.
 const towardWall=!!wall&&(wall.face==='left'?input.move>.08:input.move<-.08);
 const climbing=!p.dropFrom&&p.fluid&&p.wallCoatDelay<=.12&&p.rollTime<=0&&painted&&p.surgeFlight<=0
  &&(p.rollWall||towardWall&&!input.stopsAtSide||(wall?.b.topOnly?input.up:input.climbUp??input.up)||input.down||p.charge>0||surge.held);
 p.ink=Math.min(100,p.ink+dt*(swim||climbing?29:1.8));
 if(roll.speed>0||roll.offWall||roll.reverseSurge)startRoll(p,input,roll,dt,tuning);
 else if(p.rollTime>0){
  p.charge=0;
  if(p.surgeFlight>0&&p.vy>0&&p.vy<=tuning.gravity*dt)p.surgeArmor=SURGE_ARMOR;
  p.vy-=tuning.gravity*dt;
 }else if(climbing&&wall)climbWall(p,input,wall,height,surge,dt,tuning);
 else if(p.wallCoatDelay>.12&&input.up&&!input.move)p.vy-=tuning.gravity*dt;
 else if(p.ledgeHang&&!input.move){p.vx=0;p.vy=-.52;}
 else{p.charge=0;moveFreely(p,input,bs,groundInk,grip,dt,tuning);}
 if(push&&p.ground)p.vx=Math.sign(push)*Math.min(CEILING_PUSH,Math.abs(push)*10+.3);
 // Coasting out of ink with a neutral stick keeps the direction of travel,
 // even if a brief reversal changed the facing before momentum reversed.
 if((wasFluid||p.fluid)&&p.rollDirection===null&&!p.rollExitFacing&&moveFacing===null&&Math.abs(p.vx)>.08)p.facing=p.vx>0?1:-1;
 // A roll can hit a projected solid without latching onto its ink. Keep
 // the restriction through the falling part of the roll until landing.
 moveSideways(p,bs,height,dt,climbTopOnly,input,!p.charge);
 moveVertically(p,bs,height,moveFacing,dt,roofs,input);
 settle(p,input,bs,height);
 if(p.y < -10)p.dead=true;
}
export function hitBlock(bs:Block[],x:number,y:number,nx:number,ny:number,skipFace?:(block:Block,face:Face,at:number)=>boolean){
 let best:{b:Block,face:Face,t:number,at:number,x:number,y:number}|null=null;
 const dx=nx-x,dy=ny-y;
 function tryFace(b:Block,face:Face,t:number,at:number,len:number){
  if(t<0||t>1||at<0||at>len||best&&best.t<=t||skipFace?.(b,face,at))return;
  best={b,face,t,at,x:x+dx*t,y:y+dy*t};
 }
 for(const b of bs){
 if(dx>0){const t=(b.x-x)/dx;tryFace(b,'left',t,y+dy*t-b.y,b.h);}
 if(dx<0){const t=(b.x+b.w-x)/dx;tryFace(b,'right',t,y+dy*t-b.y,b.h);}
 if(dy<0){const t=(b.y+b.h-y)/dy;tryFace(b,'top',t,x+dx*t-b.x,b.w);}
 if(dy>0){const t=(b.y-y)/dy;tryFace(b,'bottom',t,x+dx*t-b.x,b.w);}
 }return best as {b:Block,face:Face,t:number,at:number,x:number,y:number}|null;
}
