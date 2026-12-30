/** The runner's own turn in each step of the game: moving, inking walls, and what the ink underfoot does. */
import {healInFriendlyInk,damageInHostileInk} from '../enemy';
import {step,advanceWallCoat,isSquidRolling,CELL,hostileInkOwner,friendlyWallContact,type Input} from '../physics';
import {HOSTILE_INK,SALMON_INK,SALMON_INK_OWNER} from '../ink-palette';
import {keyboardMovement,type JumpInput} from '../input';
import {physicsConsole,toast} from './page';
import {keys,p,game} from './state';
import {damageVeil} from './stage';
import {room,courseProps,playDepth,protectedBySpawn} from './arena';
import {bs,updateContacts} from './contacts';
import {jumpInput,shiftJumpInput,inputMode,pressed,pad,touchControls,directionalInput,travelCamera} from './input';
import {overShoulder} from './camera';
import {burst} from './effects';

const surgeReadyCue=new Audio('/surge-ready.wav');
surgeReadyCue.preload='auto';
surgeReadyCue.volume=.55;

/** What the player asks of the runner. Aiming a bomb brings the squid out of the ink. */
function readMoves(bomb:ReturnType<JumpInput['consume']>):Input{
 const keyboard=keyboardMovement(keys);
 const jump=jumpInput.consume(),shift=shiftJumpInput.consume();
 const mobile=inputMode==='touch';
 const fluidHeld=pressed('ShiftLeft')||pad.fluid||(mobile&&touchControls.fluid&&!touchControls.fire);
 const wallControl=fluidHeld&&p.wall&&friendlyWallContact(p);
 const horizontal=keyboard.move||pad.move||(mobile?touchControls.move:0);
 const forward=Number(keyboard.up)-Number(keyboard.down)||pad.forward;
 const move=overShoulder()?travelCamera.movement(horizontal,wallControl?0:forward):horizontal;
 const climbUp=keyboard.up||pad.forward>=physicsConsole.settings.climbThreshold/100;
 return {move,climbUp,up:keyboard.up||pad.up,down:keyboard.down||pad.down||(mobile&&touchControls.down&&!!p.wall),
  offDepth:b=>room.offDepth(b,playDepth()),
  inStandingLane:b=>room.inStandingLane(b),
  hasLowCeiling:()=>room.hasLowCeiling(p),
  jumpCeilings:()=>room.jumpCeilings(),
  canGrip:(b,face,height)=>room.canGrip(b,face,p,height),
  canLand:b=>room.canLand(b,p),
  fluid:fluidHeld&&!bomb.jump&&!bomb.jumpReleased,...jump,jump:jump.jump||shift.jump,jumpPressed:jump.jumpPressed||shift.jumpPressed,
  surgeHeld:jump.jump,surgeReleased:jump.jumpReleased,
  projectedWall:p.wall&&room.isProjectedLedge(p.wall.b)?p.wall.b:undefined};
}
/** At the edge of the ink on a wall, swimming on up splashes a little more of it. */
function inkWallAhead(input:Input){
 if(input.down||!p.wall)return;
 const climbUp=p.wall.b.topOnly&&!physicsConsole.settings.strictTopOnlyClimb?input.up:input.climbUp;
 if(!climbUp)return;
 const wallNeighbors=room.surfaces.filter(s=>!s.ghost&&!s.glass).map(s=>s.block);
 const newWallInk=advanceWallCoat(p,wallNeighbors);
 if(newWallInk){
  if(p.coatWall){
   const at=Math.floor((p.y+.47-newWallInk.y)/CELL)*CELL+CELL/2;
   room.splat(newWallInk,p.coatWall.face,at,playDepth(),.24,.26,1,true);
  }
  burst(p.x,p.y+.32);
 }
}
/** Hostile ink hurts, friendly ink heals, and neither counts inside the spawn shield. */
function feelInk(dt:number){
 const shielded=protectedBySpawn();
 p.spawnInk=shielded;
 if(!shielded)game.leftSpawn=true;
 const hostileOwner=shielded?0:hostileInkOwner(p);
 const surfaceInk=hostileOwner===SALMON_INK_OWNER?SALMON_INK:HOSTILE_INK;
 const inkDamaged=!shielded&&damageInHostileInk(p,dt);
 if(hostileOwner&&p.health<100&&(inkDamaged||hostileOwner!==game.lastHostileOwner)){
  damageVeil.setPalette(surfaceInk);
  if(inkDamaged&&hostileOwner!==game.lastHostileOwner){
   damageVeil.hit(surfaceInk);
   burst(p.x,p.y+.1,false,surfaceInk);
  }
 }
 game.lastHostileOwner=hostileOwner;
 if(!hostileOwner)healInFriendlyInk(p,dt);
}
type Before={rolling:boolean;rollDirection:number|null;facing:number};
/** A roll or a turn on the ground points the aim ahead again. */
function aimAhead(before:Before){
 const rolling=isSquidRolling(p);
 if(!before.rolling&&rolling){
  game.centerAimDirection=p.rollDirection;game.waitForStickNeutral=directionalInput()?.aiming??false;
  if(p.rollDirection!==before.rollDirection){burst(p.x,p.y+.12);toast(p.surgeFlight>0?'SQUID SURGE!':'SQUID ROLL!');}
 }else if(before.rolling&&!rolling){
  game.centerAimDirection=game.pointerAiming&&!directionalInput()?null:p.facing;game.waitForStickNeutral=directionalInput()?.aiming??false;
 }else if(!rolling&&before.facing!==p.facing&&(!directionalInput()?.aiming)&&!(inputMode==='keyboard'&&game.pointerAiming)){
  // A turn restores the forward aim when the right stick is neutral.
  // An intentional right-stick deflection continues to control the weapon.
  game.centerAimDirection=p.facing;
  game.waitForStickNeutral=false;
 }
}
function handleDrop(input:Input){
 const down=pad.down||pressed('KeyS','ArrowDown');
 if(down&&!input.up&&p.ground&&input.jumpPressed){
  p.dropJumpHeld=true;
  room.tryDrop(p,input.fluid,courseProps.bodies(room.z));
 }
 if(p.dropJumpHeld){
  // Consume the bound jump through its release, including surge input.
  p.dropJumpHeld=input.jump;
  input.jump=input.jumpPressed=input.jumpReleased=input.surgeHeld=input.surgeReleased=false;
 }
}
export function moveRunner(dt:number,bomb:ReturnType<JumpInput['consume']>){
 const input=readMoves(bomb);
 handleDrop(input);
 if(input.fluid)p.emergeForeground=false;
 else if(p.swimHeld&&p.fluid&&!p.dropJumpHeld)p.emergeForeground=room.emergeDepth(p)!==undefined;
 p.swimHeld=input.fluid;
 room.syncInk();updateContacts();
 p.spawnInk=protectedBySpawn();
 const {x,charge}=p,hadSurgeArmor=p.surgeArmor>0;
 const before:Before={rolling:isSquidRolling(p),rollDirection:p.rollDirection,facing:p.facing};
 const wallContacts=room.wallSwimContacts(p,input,depth=>courseProps.bodies(depth),true);
 const contacts=wallContacts??(p.dropFrom?bs.filter(b=>b!==p.dropFrom):bs);
 const roofs=wallContacts?[]:room.landingRoofs(p,contacts);
 // The wall contacts supply the climb route. Keep validating projected
 // grips as the squid moves into or out of cover.
 const motion=wallContacts?{...input,canLand:undefined}:input;
 if(!wallContacts){
  motion.walkAround=(wall,fromX,height)=>room.walkAroundWall(p,wall,fromX,height,
   (entry,lane)=>courseProps.blocksSideStep(fromX,entry,p.y,height,room.z,lane));
 }
 step(p,motion,contacts,dt,physicsConsole.settings,roofs,wall=>!wallContacts&&room.passInFront(p,wall));
 room.followSupport(p);
 if(p.emergeForeground&&room.emergeDepth(p)===undefined)p.emergeForeground=false;
 room.syncInk();
 if(overShoulder())travelCamera.track(dt,input.move,(p.x-x)/dt,physicsConsole.settings.cameraFlipDelay);
 if(charge<1&&p.charge===1){
  surgeReadyCue.currentTime=0;
  void surgeReadyCue.play().catch(()=>{});
  game.surgeFlash=1;
 }
 inkWallAhead(input);
 feelInk(dt);
 aimAhead(before);
 if(!hadSurgeArmor&&p.surgeArmor>0){burst(p.x,p.y+.35);toast('SURGE ARMOR!');}
 if(input.jumpReleased&&charge>0&&p.vy>9){burst(p.x,p.y+.3);game.surgeFlash=1;toast('SQUID SURGE!');}
 return input;
}
