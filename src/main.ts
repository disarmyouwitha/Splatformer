/// <reference types="vite/client" />
import './style.css';
import {activeInkMaterial} from './ink-coating';
import {inkUniforms} from './ink-finish';
import {submerged} from './enemy';
import * as T from 'three';
import {launchChargeTime,launchLegTime} from './course-launch';
import {cuttleWeapons} from './cuttle-weapons';
import {backdropShift} from './maps';
import {toast} from './game/page';
import {p,game} from './game/state';
import {course,scenic} from './game/campaign';
import {damageVeil,deathEffect,chamber,surveyWater,hazard,floorHaz,overviewCamera,renderer,scene,bombPreview} from './game/stage';
import {room,courseProps,exitGoal,exitReady,goals,goalInPlane,bombObjectives,spawnShield,bombMarkers,playDepth,
 protectedBySpawn} from './game/arena';
import {bs} from './game/contacts';
import {bombInput,inputMode,touchControls,firing,clearInput} from './game/input';
import {viewH,centerFrom,centerStart,centerEnd,glideDepth,placeCamera,camera,cameraForward,cameraView,cameraOrbit,shareSight,
 roomFraming,drawDepth,updateLaneTint,viewW,resize} from './game/camera';
import {runoff,shapeFacingInk,roomInk,inkMats,coatings,drawInkStreams} from './game/paint';
import {updateParticles,updateWake,kineticFX} from './game/effects';
import {holdWeapon,readPointer,updateAim,placeReticle,playerShotDirection,playerMuzzle} from './game/aim';
import {playerInkLaunch,firePlayer,throwBomb,updateBombs,updateShots,previewBomb,shots} from './game/weapons';
import {updateDrains,updateEnemies,animateEnemies} from './game/enemies';
import {friendAlias,updateCharacter,gameLookPass,gameLook,tintPlayerInk,loadCharacter} from './game/look';
import {moveRunner} from './game/runner';
import {poseRunner} from './game/runner-pose';
import {rebuild} from './game/level';
import {showTurnLock,stepTurnLock} from './game/turn';
import {onLaunchPad,startLaunch,updateLaunch,updateJumpPadCue,updatePads} from './game/launch';
import {respawn} from './game/session';
import {pollController} from './game/controls';
import {hud} from './game/hud';
import {updateDepthDebug} from './game/depth-debug';

function useWeapons(bomb:{jumpReleased:boolean}){
 const weapon=cuttleWeapons[game.weapon];
 if(firing()&&!bomb.jumpReleased&&!p.fluid&&game.cooldown<=0&&p.ink>=weapon.inkCost){
  p.ink-=weapon.inkCost;game.cooldown=weapon.interval;game.muzzleFlash=.07;firePlayer(weapon);
 }
 if(bomb.jumpReleased)throwBomb();
}
function die(){
 game.deaths++;
 clearInput();
 p.vx=p.vy=0;
 game.muzzleFlash=game.surgeFlash=0;
 // Keep the burst visible even when the player falls below the arena.
 deathEffect.play(p.x,Math.max(p.y,game.cameraY-viewH/2+.25));
}
function useProps(dt:number){
 courseProps.stepDebris(bs,dt);
 const event=courseProps.update(bs,p.x,p.y,game.elapsed,playDepth());
 if(event==='key'){
  toast(course().gate?'KEY FOUND — RETURN TO THE DOOR':'KEY FOUND');
 }else if(event==='gate')toast(exitReady()?'DOOR OPEN — EXIT PAD READY':'DOOR OPEN');
}
/** Charges the exit pad, or saves the checkpoint she stands on. */
function reachGoals(dt:number,input:{fluid:boolean}){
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
/** One step of the game. */
function sim(dt:number){
 game.elapsed+=dt;game.invuln=Math.max(0,game.invuln-dt);game.cooldown-=dt;game.muzzleFlash=Math.max(0,game.muzzleFlash-dt);
 const bomb=bombInput.consume(),input=moveRunner(dt,bomb);
 updateAim();
 holdWeapon(dt);
 useWeapons(bomb);
 updateBombs(dt);
 updateDrains(dt);updateEnemies(dt);
 updateShots(dt);
 updateParticles(dt);
 if(p.dead){die();return;}
 useProps(dt);
 reachGoals(dt,input);
}
let last=performance.now(),acc=0,hudTick=0;
const STEP=1/120;
/** Runs the steps that fit in this frame. Play waits while the room turns and during a super jump. */
function runClock(dt:number){
 acc+=dt;
 while(acc>=STEP){
  acc-=STEP;
  if(game.launch)updateLaunch(STEP);
  else if(game.viewTurn>0)game.viewTurn=Math.max(0,game.viewTurn-STEP);
  else if(game.active&&!p.dead)sim(STEP);
  stepTurnLock(STEP);
 }
}
function drawSurroundings(fromShoulder:boolean,roomSide:boolean){
 const backdrop=fromShoulder?Number(game.viewTurn===0):1-T.MathUtils.smoothstep(Math.abs(cameraOrbit),.15,.68);
 chamber.fade(cameraView==='side'?backdrop:0);
 surveyWater.visible=!scenic();
 hazard.visible=floorHaz.visible=scenic()&&chamber.root.visible;
 // Rooms count x from their middle, so the backdrop moves with them.
 const shift=backdropShift(game.courseIndex);
 hazard.position.x=-shift;
 chamber.update((roomSide?roomFraming.x:game.cameraX)+shift,roomSide?roomFraming.y:game.cameraY);
 chamber.root.position.x=-shift;
}
function drawInk(facing:number,fromShoulder:boolean,roomSide:boolean){
 const launch=!p.dead&&!p.fluid&&game.muzzleFlash>0?playerInkLaunch(playerMuzzle(facing)):undefined;
 const direction=launch&&playerShotDirection(launch.origin);
 const muzzle=launch&&direction&&!launch.hit?{...launch.origin,dx:direction.x,dy:direction.y,amount:game.muzzleFlash/.07}:null;
 updateLaneTint();
 roomInk.rims.visible=cameraView==='side'&&!fromShoulder&&Math.abs(cameraOrbit)<.45;
 roomInk.update(room,owner=>inkUniforms.inkFinish.value<0?inkMats[owner]!:activeInkMaterial(coatings[owner]!),roomInk.rims.visible);
 drawInkStreams(shots,roomSide?roomFraming.x:game.cameraX,
  roomSide?roomFraming.y:game.cameraY,roomSide?overviewCamera.right-overviewCamera.left:viewW,
  roomSide?overviewCamera.top-overviewCamera.bottom:viewH,muzzle,playDepth());
}
/** One drawn frame. */
function frame(now:number){
 const dt=Math.min(.15,(now-last)/1000);
 last=now;
 pollController();
 if(inputMode==='touch'&&game.active)touchControls.update(now);
 shareSight();readPointer();
 runClock(dt);
 runoff.update(game.active?dt:0);
 spawnShield.update(dt,game.active&&protectedBySpawn());
 const inFlight=!!game.launch&&game.launch.time<launchLegTime;
 const centering=centerFrom?T.MathUtils.smoothstep(game.viewTurn,centerStart,centerEnd):0;
 const at={x:T.MathUtils.lerp(p.x,centerFrom?.x??p.x,centering),
  z:T.MathUtils.lerp(glideDepth(dt),centerFrom?.z??playDepth(),centering)};
 updateCharacter();
 const {fromShoulder,roomSide}=placeCamera(dt,at.x,at.z,inFlight);
 showTurnLock();
 shapeFacingInk();
 inkUniforms.inkTime.value=now/1000;
 camera.getWorldDirection(cameraForward);
 drawSurroundings(fromShoulder,roomSide);
 readPointer();
 updateAim();
 const {facing,clinging}=poseRunner(dt,now,at,inFlight,roomSide);
 placeReticle(facing,roomSide);
 updatePads(now,inFlight);
 updateJumpPadCue();
 bombPreview.group.position.z=drawDepth()-3.3;
 if(game.active&&!game.launch&&!p.dead
  &&bombInput.held)previewBomb();else bombPreview.hide();
 updateWake(now,clinging);
 kineticFX(dt,now);
 animateEnemies(game.active?dt:0);
 for(const [index,mark] of bombMarkers){mark.ring.scale.setScalar(bombObjectives.has(index)?1:1+.09*Math.sin(game.elapsed*6));}
 drawInk(facing,fromShoulder,roomSide);
 updateDepthDebug(now,at.z);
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
