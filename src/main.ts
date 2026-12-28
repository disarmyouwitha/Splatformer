/// <reference types="vite/client" />
import './style.css';
import {activeInkMaterial} from './ink-coating';
import {inkUniforms} from './ink-finish';
import {submerged,healInFriendlyInk,damageInHostileInk} from './enemy';
import * as T from 'three';
import {step,groundInkOwner,advanceWallCoat,faceExposed,isSquidRolling,CELL,hostileInkOwner,isHostileInk,sample,
 friendlyWallContact} from './physics';
import {HOSTILE_INK,SALMON_INK,SALMON_INK_OWNER} from './ink-palette';
import {launchChargeTime,launchLegTime} from './course-launch';
import {cuttleWeapons} from './cuttle-weapons';
import {combatPose,keyboardMovement} from './input';
import {backdropShift} from './maps';
import {BOMB_COST} from './bomb';
import {physicsConsole,toast} from './game/page';
import {keys,p,game} from './game/state';
import {course,scenic} from './game/campaign';
import {damageVeil,deathEffect,chamber,surveyWater,hazard,floorHaz,actors,sideCamera,silhouette,overviewCamera,renderer,
 scene,bombPreview} from './game/stage';
import {room,courseProps,exitGoal,exitReady,goals,goalInPlane,bombObjectives,spawnShield,launchPad,spawnPad,bombMarkers,playDepth,
 protectedBySpawn} from './game/arena';
import {bs,updateContacts} from './game/contacts';
import {bombInput,jumpInput,shiftJumpInput,inputMode,pressed,pad,touchControls,directionalInput,firing,clearInput,pointer,
 travelCamera} from './game/input';
import {overShoulder,viewH,centerFrom,turnSeconds,centerSeconds,playerDepth,placeCamera,camera,cameraForward,cameraView,cameraOrbit,
 roomFraming,flatSide,drawDepth,updateLaneTint,viewW,resize} from './game/camera';
import {runoff,shapeFacingInk,friendlyPalette,roomInk,inkMats,coatings,inkStream} from './game/paint';
import {burst,updateParticles,distanceToLanding,updateWake,kineticFX} from './game/effects';
import {updateAim,aim,playerShotDirection,playerMuzzle,target,reticle} from './game/aim';
import {firePlayer,throwBomb,updateBombs,updateShots,aimedBomb,directBombHit,shots} from './game/weapons';
import {updateDrains,updateEnemies,animateEnemies} from './game/enemies';
import {friendAlias,gameWeapon,updateCharacter,gameLookPass,gameLook,tintPlayerInk,loadCharacter} from './game/look';
import {rebuild} from './game/level';
import {updateTurnLock} from './game/turn';
import {onLaunchPad,startLaunch,updateLaunch,updateJumpPadCue} from './game/launch';
import {respawn} from './game/session';
import {pollController} from './game/controls';
import {hud} from './game/hud';

const surgeReadyCue=new Audio('/surge-ready.wav');
surgeReadyCue.preload='auto';
surgeReadyCue.volume=.55;
function sim(dt:number){
 game.elapsed+=dt;game.invuln=Math.max(0,game.invuln-dt);game.cooldown-=dt;game.muzzleFlash=Math.max(0,game.muzzleFlash-dt);
 const keyboard=keyboardMovement(keys);
 const bomb=bombInput.consume();
 const jump=jumpInput.consume(),shift=shiftJumpInput.consume();
 const mobile=inputMode==='touch';
 const fluidHeld=pressed('ShiftLeft')||pad.fluid||(mobile&&touchControls.fluid&&!touchControls.fire);
 const wallControl=fluidHeld&&p.wall&&friendlyWallContact(p);
 const horizontal=keyboard.move||pad.move||(mobile?touchControls.move:0);
 const forward=Number(keyboard.up)-Number(keyboard.down)||pad.forward;
 const fromShoulder=overShoulder(),move=fromShoulder?travelCamera.movement(horizontal,wallControl?0:forward):horizontal;
 const input={move,up:keyboard.up||pad.up,down:keyboard.down||pad.down||(mobile&&touchControls.down&&!!p.wall),
  fluid:fluidHeld&&!bomb.jump&&!bomb.jumpReleased,...jump,jump:jump.jump||shift.jump,jumpPressed:jump.jumpPressed||shift.jumpPressed,
  surgeHeld:jump.jump,surgeReleased:jump.jumpReleased,
  steadyWall:p.wall&&room.isProjectedLedge(p.wall.b)?p.wall.b:undefined};
 room.syncInk();updateContacts();
 p.spawnInk=protectedBySpawn();
 const beforeMoveX=p.x;
 const previousCharge=p.charge,previousRollDirection=p.rollDirection,wasRolling=isSquidRolling(p),previousFacing=p.facing,
  hadSurgeArmor=p.surgeArmor>0;
 step(p,input,bs,dt,physicsConsole.settings);
 room.followSupport(p);
 room.syncInk();
 if(fromShoulder)travelCamera.track(dt,move,(p.x-beforeMoveX)/dt,physicsConsole.settings.cameraFlipDelay);
 if(previousCharge<1&&p.charge===1){
  surgeReadyCue.currentTime=0;
  void surgeReadyCue.play().catch(()=>{});
  game.surgeFlash=1;
 }
 const wallNeighbors=p.wall?room.physicalNeighbors(p.wall.b):bs;
 const newWallInk=input.up&&!input.down?advanceWallCoat(p,wallNeighbors):null;
 if(newWallInk){
  if(p.coatWall){
   const at=Math.floor((p.y+.47-newWallInk.y)/CELL)*CELL+CELL/2;
   room.splat(newWallInk,p.coatWall.face,at,playDepth(),.24,.26,1,true);
  }
  burst(p.x,p.y+.32);
 }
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
 const rolling=isSquidRolling(p);
 if(!wasRolling&&rolling){
  game.centerAimDirection=p.rollDirection;game.waitForStickNeutral=directionalInput()?.aiming??false;
  if(p.rollDirection!==previousRollDirection){burst(p.x,p.y+.12);toast(p.surgeFlight>0?'SQUID SURGE!':'SQUID ROLL!');}
 }else if(wasRolling&&!rolling){
  game.centerAimDirection=game.pointerAiming&&!directionalInput()?null:p.facing;game.waitForStickNeutral=directionalInput()?.aiming??false;
 }else if(!rolling&&previousFacing!==p.facing&&(!directionalInput()?.aiming)&&!(inputMode==='keyboard'&&game.pointerAiming)){
  // A turn restores the forward aim when the right stick is neutral.
  // An intentional right-stick deflection continues to control the weapon.
  game.centerAimDirection=p.facing;
  game.waitForStickNeutral=false;
 }
 if(!hadSurgeArmor&&p.surgeArmor>0){burst(p.x,p.y+.35);toast('SURGE ARMOR!');}
 if(input.jumpReleased&&previousCharge>0&&p.vy>9){burst(p.x,p.y+.3);game.surgeFlash=1;toast('SQUID SURGE!');}
 updateAim();
 const weapon=cuttleWeapons[gameWeapon];
 if(firing()&&!bomb.jumpReleased&&!p.fluid&&game.cooldown<=0&&p.ink>=weapon.inkCost){
  p.ink-=weapon.inkCost;game.cooldown=weapon.interval;game.muzzleFlash=.07;firePlayer(weapon);
 }
 if(bomb.jumpReleased)throwBomb();
 updateBombs(dt);
 updateDrains(dt);updateEnemies(dt);
 updateShots(dt);
 updateParticles(dt);
 if(p.dead){
  game.deaths++;
  clearInput();
  p.vx=p.vy=0;
  game.muzzleFlash=game.surgeFlash=0;
  // Keep the burst visible even when the player falls below the arena.
  deathEffect.play(p.x,Math.max(p.y,game.cameraY-viewH/2+.25));
  return;
 }
 courseProps.stepDebris(bs,dt);
 const event=courseProps.update(bs,p.x,p.y,game.elapsed,playDepth());
 if(event==='key'){
  toast(course().gate?'KEY FOUND — RETURN TO THE DOOR':'KEY FOUND');
 }else if(event==='gate')toast(exitReady()?'DOOR OPEN — EXIT PAD READY':'DOOR OPEN');
 const exit=exitGoal();
 const onExit=exitReady()&&onLaunchPad(exit);
 game.launchCharge=onExit&&input.fluid?Math.min(launchChargeTime,game.launchCharge+dt):0;
 if(game.launchCharge>=launchChargeTime-1e-6){startLaunch();return;}
 const goal=goals()[game.checkpoint];
 // The lockbox course places a checkpoint directly on the key crate. Custom
 // doors elsewhere don't change the order of existing checkpoints.
 const spot=course().puzzles[game.checkpoint];
 const needsKey=course().gate&&goal&&!courseProps.hasKey
  &&course().crates?.some(c=>c.key&&Math.abs(c.x-spot.x)<.01&&Math.abs(c.y-spot.y)<.01);
 if(goal&&goal!==exit&&!needsKey&&p.ground&&goalInPlane(goal)&&Math.abs(p.x-goal.x)<1.55&&Math.abs(p.y-goal.y)<.15&&
    (goal.guard===undefined||game.enemies[goal.guard]?.hp===0)&&
    (!goal.stealth||submerged(p))&&(!goal.ink||bombObjectives.has(game.checkpoint))){
  game.checkpoint++;
  toast('CHECKPOINT '+game.checkpoint+' SAVED');
 }

}
let last=performance.now(),acc=0,hudTick=0;
function frame(now:number){
 const dt=Math.min(.15,(now-last)/1000);
 last=now;
 pollController();
 if(inputMode==='touch'&&game.active)touchControls.update(now);
 if(game.launch){acc=0;updateLaunch(dt);}else if(game.viewTurn>0){acc=0;game.viewTurn=Math.max(0,game.viewTurn-dt);}else if(game.active
  &&!p.dead){
  acc+=dt;
  while(acc>=1/120&&game.active&&!game.launch&&!p.dead){sim(1/120);acc-=1/120;}
 }else acc=0;

 runoff.update(game.active?dt:0);
 spawnShield.update(dt,game.active&&protectedBySpawn());
 const inFlight=!!game.launch&&game.launch.time<launchLegTime;
 const centering=centerFrom?T.MathUtils.smoothstep(game.viewTurn,turnSeconds,turnSeconds+centerSeconds):0;
 const renderX=T.MathUtils.lerp(p.x,centerFrom?.x??p.x,centering);
 const renderZ=T.MathUtils.lerp(playerDepth(),centerFrom?.z??playDepth(),centering);
 updateCharacter();
 const {fromShoulder,roomSide}=placeCamera(dt,renderX,renderZ,inFlight);
 const settings=physicsConsole.settings;
 updateTurnLock(dt);
 shapeFacingInk();
 inkUniforms.inkTime.value=now/1000;
 camera.getWorldDirection(cameraForward);
 const backdrop=fromShoulder?Number(game.viewTurn===0):1-T.MathUtils.smoothstep(Math.abs(cameraOrbit),.15,.68);
 chamber.fade(cameraView==='side'?backdrop:0);
 surveyWater.visible=!scenic();
 hazard.visible=floorHaz.visible=scenic()&&chamber.root.visible;
 // Rooms count x from their middle, so the backdrop moves with them.
 const shift=backdropShift(game.courseIndex);
 hazard.position.x=-shift;
 chamber.update((roomSide?roomFraming.x:game.cameraX)+shift,roomSide?roomFraming.y:game.cameraY);
 chamber.root.position.x=-shift;
 updateAim();
 const aiming=!friendAlias&&(!!directionalInput()?.aiming||(inputMode==='keyboard'&&game.pointerAiming&&game.centerAimDirection===null));
 const weaponPose=firing()||game.muzzleFlash>0;
 const combat=combatPose(p.facing,aim.x,aim.y,(aiming||weaponPose||bombInput.held)&&!p.fluid);
 if(!p.ground&&p.stride&&!weaponPose&&!bombInput.held)combat.facing=p.facing;
 const surgingWall=p.fluid&&!p.ground&&p.surgeCrest!==null;
 const onWall=p.wall&&(surgingWall||p.charge||p.rollWall||pressed('KeyW','KeyS','ArrowUp','ArrowDown')||pad.up||pad.down
  ||(inputMode==='touch'&&(touchControls.down||Math.abs(touchControls.move)>.08))||p.ledgeHang
  ||(p.wall.face==='left'?(pressed('KeyD','ArrowRight')||pad.move>.08):(pressed('KeyA','ArrowLeft')||pad.move<-.08)));
 const coatContact=p.wall??(p.wallCoatDelay>0?p.coatWall:null);
 const onTrail=coatContact?.b.trail?.[coatContact.face]?.has(Math.floor((p.y+.31-coatContact.b.y)/CELL));
 const struggling=p.fluid&&!p.ground&&!p.charge&&!surgingWall&&p.rollTime<=0&&
  (!!p.wallCoatDelay||!!(onWall&&onTrail));
 const wallPose=!friendAlias&&p.fluid&&p.rollTime<=0&&(onWall?p.wall:struggling?coatContact:null);
 const wallNormal=wallPose?(wallPose.face==='left'?-1:1):undefined;
 let overhang=0,ledgeEdge:number|undefined;
 if(p.fluid&&p.ground&&!onWall&&p.rollTime<=0){
  const b=p.ground,edge=p.facing===1?b.x+b.w:b.x;
  const side=p.facing===1?'right':'left';
  if(faceExposed(b,side,b.h-.03,bs)&&(!submerged(p)||sample(b,side,b.h-.03)!==1)){
   overhang=T.MathUtils.smoothstep((p.x-edge)*p.facing,-.24,.34);
   if(overhang>0)ledgeEdge=edge;
  }
 }
 actors.setCharacterAngle(camera===sideCamera||roomSide?settings.characterAngle:90,settings.squidTilt);
 const weaponDirection=playerShotDirection(playerMuzzle(combat.facing));
 actors.group.position.set(p.x,p.y,0);
 actors.group.visible=!p.dead&&(!!game.launch||game.invuln<=0||Math.floor(now/80)%2===0);
 actors.runner.visible=!p.fluid;
 actors.fluid.visible=p.fluid;
 actors.animate({dt,overhang,wallNormal,wallPeek:!!p.charge||surgingWall,wallStruggle:struggling,vx:p.vx,vy:p.vy,
  grounded:!!p.ground||!!onWall,stride:p.stride,charge:p.charge,hostileFooting:isHostileInk(groundInkOwner(p)),facing:combat.facing,
  aimX:weaponDirection.x,aimY:weaponDirection.y,aiming,ink:p.ink,recoil:game.muzzleFlash/.07,launching:inFlight,
  landingDistance:distanceToLanding(),shooting:weaponPose,bombHeld:bombInput.held,bombThrown:game.bombThrown,visible:!p.fluid,
  rollProgress:inFlight?.82:p.rollTime>0?1-p.rollTime/p.rollDuration:null,rollHeading:Math.atan2(p.vy,p.vx||p.facing)});
 actors.fluid.scale.x=wallPose?1:p.facing;
 actors.fluid.rotation.z=onWall&&!wallPose?(p.wall!.face==='left'?Math.PI/2:-Math.PI/2):0;
 if(game.launch||p.rollTime>0){
  // Axial roll frames are oriented along the flight arc.
  actors.fluid.scale.x=1;actors.fluid.rotation.z=0;
 }
 game.bombThrown=false;actors.fluid.scale.y=1;actors.fluid.position.set(0,0,0);
 if(p.charge&&p.wall&&!wallPose){
  actors.fluid.scale.x=p.wall.face==='left'?1:-1;
  actors.fluid.scale.y=1;
 }
 if(p.fluid&&p.wall&&!p.ground&&(p.charge||surgingWall||struggling||!submerged(p))&&p.rollTime<=0){
  const {b,face}=p.wall;actors.alignFluidToWall(face==='left'?b.x:b.x+b.w,face,p.charge>0||surgingWall);
 }else if(!friendAlias&&p.fluid&&p.ground&&(overhang>0||!submerged(p))&&p.rollTime<=0){
  actors.alignFluidToGround(p.y,ledgeEdge,p.facing);
 }
 actors.group.position.x=renderX;
 actors.group.position.z=renderZ;
 silhouette.update(flatSide()?room:undefined,p,actors.group);
 if(!p.fluid&&(directionalInput()||game.centerAimDirection!==null)){
  const barrel=playerMuzzle(combat.facing);
  target.set(barrel.x+aim.x*3.2,barrel.y+aim.y*3.2,0);
 }
 if(camera instanceof T.PerspectiveCamera&&inputMode==='keyboard'&&game.pointerAiming&&game.centerAimDirection===null){
  reticle.position.set(pointer.x,pointer.y,0).unproject(camera);
 }else{
  reticle.position.copy(target);
  if(camera===sideCamera||roomSide)reticle.position.addScaledVector(cameraForward,-3);
 }
 const scale=camera instanceof T.PerspectiveCamera?
  reticle.position.distanceTo(camera.position)*.105:1;
 reticle.scale.setScalar(scale);
 reticle.position.z+=drawDepth();
 reticle.quaternion.copy(camera.quaternion);
 reticle.visible=game.active&&!game.launch&&!p.dead&&!p.fluid&&game.viewTurn===0&&cameraView==='side';
 launchPad?.update(exitReady(),now,friendlyPalette,game.launchCharge/launchChargeTime);
 updateJumpPadCue();
 spawnPad?.update(true,now,friendlyPalette);
 const heading=Math.atan2(p.vy,p.vx);
 launchPad?.showTrail(p.x,p.y,heading,inFlight&&!game.launch?.arriving?Math.min(1,game.launch!.time*9):0);
 spawnPad?.showTrail(p.x,p.y,heading,inFlight&&game.launch?.arriving?1:0);
 if(launchPad)launchPad.trail.position.z=0;
 if(spawnPad)spawnPad.trail.position.z=0;
 bombPreview.group.position.z=drawDepth()-3.3;
 if(game.active&&!game.launch&&!p.dead
  &&bombInput.held)bombPreview.show(aimedBomb(),bs,p.ink>=BOMB_COST,directBombHit,friendlyPalette);else bombPreview.hide();
 updateWake(now,overhang>0||struggling);
 kineticFX(dt,now);
 animateEnemies(game.active?dt:0);
 for(const [index,mark] of bombMarkers){mark.ring.scale.setScalar(bombObjectives.has(index)?1:1+.09*Math.sin(game.elapsed*6));}
 const origin=playerMuzzle(combat.facing);
 const direction=playerShotDirection(origin);
 const muzzle=!p.dead&&!p.fluid&&game.muzzleFlash>0?{...origin,dx:direction.x,dy:direction.y,amount:game.muzzleFlash/.07}:null;
 updateLaneTint();
 roomInk.rims.visible=cameraView==='side'&&!fromShoulder&&Math.abs(cameraOrbit)<.45;
 roomInk.update(room,owner=>inkUniforms.inkFinish.value<0?inkMats[owner]!:activeInkMaterial(coatings[owner]!));
 inkStream.update(shots.filter(s=>!s.enemy&&!s.droplet&&(Math.abs(s.z-playDepth())<.12)),roomSide?roomFraming.x:game.cameraX,
  roomSide?roomFraming.y:game.cameraY,roomSide?overviewCamera.right-overviewCamera.left:viewW,
  roomSide?overviewCamera.top-overviewCamera.bottom:viewH,muzzle);
 inkStream.mesh.position.z=drawDepth();
 if(now-hudTick>75){hud();hudTick=now;}
 if(friendAlias)renderer.render(scene,camera);else gameLookPass.render(renderer,scene,camera,gameLook);
 deathEffect.update(game.active?dt:0,game.cameraX,game.cameraY,viewH);
 damageVeil.update(p.health,dt);
 if(p.dead&&!deathEffect.playing){
  respawn(true);
  toast('RESPAWNED AT SPAWNER');
 }
 requestAnimationFrame(frame);
}
resize();
rebuild();
respawn();
tintPlayerInk();
loadCharacter();
requestAnimationFrame(frame);
