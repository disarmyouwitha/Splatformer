/** Where she aims, and how she holds her weapon to do it. */
import {combatPose} from '../input.ts';
import {motionFrame} from '../inkling-motion.ts';
import {isSquidRolling} from '../physics.ts';
import {padAimDirection} from '../gamepad.ts';
import {spriteMuzzle} from '../sprite-frames.ts';
import {stepWeapon,weaponMuzzle} from '../weapon-pose.ts';
import {game,p,tuning} from './state.ts';

/** How she is asked to aim. `stick` is a controller or thumb, and the mouse is used without one. */
export type Aiming={stick:{aiming:boolean;aimX:number;aimY:number}|null;firing:boolean;bombHeld:boolean};
export const aim={x:1,y:0};
/** The point she aims at. */
export const target={x:0,y:0};
const point=(x:number,y:number)=>{const share=1/(Math.sqrt(x*x+y*y)||1);aim.x=x*share;aim.y=y*share;};
export function updateAim({stick,bombHeld}:Aiming){
 const rollAim=isSquidRolling(p)?p.rollDirection:null;
 if(rollAim===null&&stick){
  if(!stick.aiming){game.waitForStickNeutral=false;game.centerAimDirection=null;}
  else if(!game.waitForStickNeutral)game.centerAimDirection=null;
 }
 if(rollAim!==null||game.centerAimDirection!==null||(!stick&&!game.pointerAiming)){
  const direction=rollAim??game.centerAimDirection??p.facing;
  aim.x=direction;aim.y=0;
  target.x=p.x+direction*3.2;target.y=p.y+.73;
  return;
 }
 if(stick){
  if(bombHeld&&stick.aiming){
   point(stick.aimX,stick.aimY);
   game.bombAimDirection={...aim};
  }
  if(bombHeld&&game.bombAimDirection)Object.assign(aim,game.bombAimDirection);
  else point(...padAimDirection(stick,p.facing));
  target.x=p.x+aim.x*3.2;target.y=p.y+.73+aim.y*3.2;
  return;
 }
 Object.assign(target,game.pointed);
 point(target.x-p.x,target.y-p.y-.73);
}
/** Which way she faces, and whether she points her weapon or a bomb. */
export function weaponUse({stick,firing,bombHeld}:Aiming){
 const aiming=!tuning.friendAlias&&(stick?stick.aiming:game.pointerAiming&&game.centerAimDirection===null);
 const shooting=firing||game.muzzleFlash>0;
 const combat=combatPose(p.facing,aim.x,aim.y,(aiming||shooting||bombHeld)&&!p.fluid);
 if(!p.ground&&p.stride&&!shooting&&!bombHeld)combat.facing=p.facing;
 return {combat,aiming,shooting};
}
/** Moves her weapon on by one step of the game. */
export function holdWeapon(aiming:Aiming,dt:number){
 const {combat,aiming:raised,shooting}=weaponUse(aiming),{sprite}=game;
 stepWeapon(game.held,p,{facing:combat.facing,aimX:aim.x,aimY:aim.y,raised:raised||shooting},dt);
 const frame=sprite.motion.update(dt,p.vx,p.vy,!!p.ground,shooting,p.fluid,!!p.ground&&p.stride);
 if(!p.fluid)sprite.frame=frame;
}
const smoothstep=(n:number,lo:number,hi:number)=>{const t=Math.max(0,Math.min(1,(n-lo)/(hi-lo)));return t*t*(3-2*t);};
/** Where her ink starts. `preparing` is the moment she fires, before the sprite has raised its weapon. */
export function playerMuzzle(facing:number,preparing=false){
 if(!tuning.friendAlias){
  const {x,y}=weaponMuzzle(game.held,game.weapon);
  return {x:p.x+x*facing,y:p.y+y};
 }
 const {frame}=game.sprite,lowered=preparing&&['idle','walk','squid'].includes(frame.row);
 const offset=spriteMuzzle(lowered?motionFrame(Math.abs(p.vx)>.3?'walkshoot':'shoot',0):frame,facing);
 // Bring the outlet under the grip for vertical fire, so the shot can hit what is right beneath her.
 const down=smoothstep(-aim.y,.87,.994);
 return {x:p.x+offset.x*(1-down),y:p.y+Math.max(offset.y,.31*down)};
}
/** The mouse picks a point, so a shot turns a little to meet it. A stick picks a direction. */
export function playerShotDirection(origin:{x:number;y:number},stick:boolean){
 if(stick||isSquidRolling(p)||game.centerAimDirection!==null||!game.pointerAiming)return {...aim};
 const x=target.x-origin.x,y=target.y-origin.y,size=Math.sqrt(x*x+y*y);
 return size>.01?{x:x*(1/size),y:y*(1/size)}:{...aim};
}
