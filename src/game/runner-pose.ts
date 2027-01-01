/** Posing the runner's character in each drawn frame. */
import * as T from 'three';
import {submerged} from '../enemy';
import {offBalance,overlapsCeiling,HALF,HEIGHT,SWIM_HEIGHT,faceExposed,CELL,isHostileInk,groundInkOwner,sample,type State} from '../physics';
import {weaponMuzzle} from '../weapon-pose';
import {physicsConsole} from './page';
import {actors,sideCamera,silhouette} from './stage';
import {bombInput,directionalInput,inputMode,pressed,pad,touchControls} from './input';
import {camera,flatSide} from './camera';
import {distanceToLanding} from './effects';
import {playerMuzzle,playerShotDirection,weaponUse} from '../sim/aim';
import {readAiming} from './runner';
import {friendAlias} from './look';
import {jumpCeilings,passInFront} from '../runner-depth';
import {p,game,tuning} from '../sim/state';
import {room} from '../sim/level';
import {bs} from '../sim/contacts';
import {display} from './display';

type Wall=State['wall'];
/** Whether the player is keeping her on the wall she touches. */
function holdsWall(surgingWall:boolean){
 return !!p.wall&&!!(surgingWall||p.charge||p.rollWall||pressed('KeyW','KeyS','ArrowUp','ArrowDown')||pad.up||pad.down
  ||(inputMode==='touch'&&(touchControls.down||Math.abs(touchControls.move)>.08))||p.ledgeHang
  ||(p.wall.face==='left'?(pressed('KeyD','ArrowRight')||pad.move>.08):(pressed('KeyA','ArrowLeft')||pad.move<-.08)));
}
/** How far a squid hangs over the end of a ledge, from 0 to 1, and where that end is. */
function overLip(onWall:boolean){
 let overhang=0,ledgeEdge:number|undefined;
 if(p.fluid&&p.ground&&!onWall&&p.rollTime<=0){
  const b=p.ground,edge=p.facing===1?b.x+b.w:b.x;
  const side=p.facing===1?'right':'left';
  if(faceExposed(b,side,b.h-.03,bs)&&(!submerged(p)||sample(b,side,b.h-.03)!==1)){
   overhang=T.MathUtils.smoothstep((p.x-edge)*p.facing,-.24,.34);
   if(overhang>0)ledgeEdge=edge;
  }
 }
 return {overhang,ledgeEdge};
}
/** Sits the squid against whatever she swims on. */
function placeSquid(onWall:boolean,wallPose:Wall|false|undefined,clinging:boolean,surgingWall:boolean,overhang:number,ledgeEdge?:number){
 actors.fluid.scale.x=wallPose?1:p.facing;
 actors.fluid.rotation.z=onWall&&!wallPose?(p.wall!.face==='left'?Math.PI/2:-Math.PI/2):0;
 if(game.launch||p.rollTime>0){
  // Axial roll frames are oriented along the flight arc.
  actors.fluid.scale.x=1;actors.fluid.rotation.z=0;
 }
 actors.fluid.scale.y=(p.swimHeight??SWIM_HEIGHT)/SWIM_HEIGHT;actors.fluid.position.set(0,0,0);
 if(p.charge&&p.wall&&!wallPose){
  actors.fluid.scale.x=p.wall.face==='left'?1:-1;
  actors.fluid.scale.y=1;
 }
 if(p.fluid&&p.wall&&!p.ground&&(p.charge||clinging||!submerged(p))&&p.rollTime<=0){
  const {b,face}=p.wall;actors.alignFluidToWall(face==='left'?b.x:b.x+b.w,face,p.charge>0||surgingWall);
 }else if(!friendAlias&&p.fluid&&p.ground&&(overhang>0||!submerged(p))&&p.rollTime<=0){
  actors.alignFluidToGround(p.y,ledgeEdge,p.facing);
 }
}
/** How far she is into losing her balance, where the edge is from her middle, and which way the drop is. */
const wobble={weight:0,edge:0,drop:1 as -1|1};
/** Standing still with no floor under two of the three lines down from her, she teeters. It is only for show. */
function teeter(dt:number,busy:boolean,now:number){
 const drop=busy||p.dead||game.launch||Math.abs(p.vx)>.6?0:offBalance(p,bs);
 if(drop&&p.ground){
  const {x,w}=p.ground;
  Object.assign(wobble,{drop,edge:T.MathUtils.clamp((drop>0?x+w:x)-p.x,-HALF,HALF)});
 }
 wobble.weight+=(Number(!!drop)-wobble.weight)*(1-Math.exp(-dt*12));
 if(wobble.weight<.02||p.fluid||!p.ground)wobble.weight=drop?wobble.weight:0;
 return wobble.weight?{...wobble,ahead:wobble.drop===p.facing,time:now/1000}:undefined;
}
const crownPoint=new T.Vector3();
/** Takeoff briefly stretches the animated crown above the upright jump height. */
function fitJumpPose(){
 const runner=actors.runner;
 if(p.ground||p.fluid||friendAlias||!runner.visible||game.launch)return;
 let ceiling=Infinity;
 for(const b of [...bs,...jumpCeilings(room,p)]){
  if(overlapsCeiling(p.x,p.y+HEIGHT,b)&&!passInFront(room,p,b,!!tuning.fezDepth))ceiling=Math.min(ceiling,b.y);
 }
 if(ceiling>p.y+1.9)return;
 const hair=runner.getObjectByName('Har_SQD000_F__M_TeamColor');
 if(!(hair instanceof T.SkinnedMesh))return;
 actors.group.updateMatrixWorld(true);
 let crown=-Infinity;
 for(let i=0;i<hair.geometry.attributes.position.count;i++){
  crown=Math.max(crown,hair.getVertexPosition(i,crownPoint).applyMatrix4(hair.matrixWorld).y);
 }
 runner.position.y=Math.min(0,ceiling-crown);
}
/** `now` is in milliseconds. Returns what the rest of the frame needs to know about the pose. */
export function poseRunner(dt:number,now:number,at:{x:number;z:number},inFlight:boolean,roomSide:boolean){
 const {characterAngle,squidTilt}=physicsConsole.settings;
 const {combat,aiming,shooting}=weaponUse(readAiming());
 const surgingWall=p.fluid&&!p.ground&&p.surgeCrest!==null;
 const onWall=holdsWall(surgingWall);
 const coatContact=p.wall??(p.wallCoatDelay>0?p.coatWall:null);
 const onTrail=coatContact?.b.trail?.[coatContact.face]?.has(Math.floor((p.y+.31-coatContact.b.y)/CELL));
 const struggling=p.fluid&&!p.ground&&!p.charge&&!surgingWall&&p.rollTime<=0&&
  (!!p.wallCoatDelay||!!(onWall&&onTrail));
 const wallPose=!friendAlias&&p.fluid&&p.rollTime<=0&&(onWall?p.wall:struggling?coatContact:null);
 const wallNormal=wallPose?(wallPose.face==='left'?-1:1):undefined;
 const {overhang,ledgeEdge}=overLip(onWall);
 actors.setCharacterAngle(camera===sideCamera||roomSide?characterAngle:90,squidTilt);
 const weaponDirection=playerShotDirection(playerMuzzle(combat.facing),!!directionalInput());
 actors.group.position.set(p.x,p.y,0);
 actors.group.visible=!p.dead&&(!!game.launch||game.invuln<=0||Math.floor(now/80)%2===0);
 actors.runner.visible=!p.fluid;
 actors.fluid.visible=p.fluid;
 actors.animate({dt,teeter:teeter(dt,aiming||shooting||bombInput.held,now),overhang,wallNormal,wallPeek:!!p.charge||surgingWall,wallStruggle:struggling,vx:p.vx,vy:p.vy,
  grounded:!!p.ground||onWall,stride:p.stride,charge:p.charge,hostileFooting:isHostileInk(groundInkOwner(p)),facing:combat.facing,
  aimX:weaponDirection.x,aimY:weaponDirection.y,aiming,ink:p.ink,recoil:game.muzzleFlash/.07,launching:inFlight,
  landingDistance:distanceToLanding(),shooting,
  weapon:{...weaponMuzzle(game.held,game.weapon),...game.held},sprite:game.active?game.sprite.frame:undefined,
  bombHeld:bombInput.held,bombThrown:display.bombThrown,visible:!p.fluid,
  rollProgress:inFlight?.82:p.rollTime>0?1-p.rollTime/p.rollDuration:null,rollHeading:Math.atan2(p.vy,p.vx||p.facing)});
 fitJumpPose();
 display.bombThrown=false;
 placeSquid(onWall,wallPose,surgingWall||struggling,surgingWall,overhang,ledgeEdge);
 actors.group.position.x=at.x;
 actors.group.position.z=at.z;
 const sideView=flatSide();
 silhouette.update(sideView?room:undefined,p,actors.group);
 return {facing:combat.facing,clinging:overhang>0||struggling};
}
