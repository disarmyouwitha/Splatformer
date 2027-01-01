/// <reference types="vite/client" />
import './style.css';
import * as T from 'three';
import {Compass} from './compass';
import {activeInkMaterial} from './ink-coating';
import {inkUniforms} from './ink-finish';
import {launchLegTime} from './launch-timing';
import {freshPanels} from './chamber-art';
import {backdropShift} from './maps';
import {bombMarkers,propsView,roomBounds,shieldView} from './game/arena';
import {placeReticle,readPointer} from './game/aim';
import {scenic} from './game/campaign';
import {camera,cameraForward,cameraOrbit,cameraView,glideDepth,placeCamera,resize,roomFraming,shareSight,updateLaneTint,viewH,
 viewW,slideSeconds,turnedFrom,turnSeconds} from './game/camera';
import {pollController} from './game/controls';
import {updateDepthDebug} from './game/depth-debug';
import {display} from './game/display';
import {kineticFX,updateParticles,updateWake} from './game/effects';
import {hud} from './game/hud';
import {directionalInput,inputMode,touchControls} from './game/input';
import {drawLaunchVeil,updateJumpPadCue,updatePads} from './game/launch';
import {friendAlias,gameLook,gameLookPass,loadCharacter,tintPlayerInk,updateCharacter} from './game/look';
import {drawMonsters} from './game/monsters';
import './game/news';
import {coatings,drawInkStreams,inkMats,roomInk,runoff,shapeFacingInk} from './game/paint';
import {el} from './game/page';
import {drawProjectiles} from './game/projectiles';
import {play} from './game/runner';
import {poseRunner} from './game/runner-pose';
import './game/session';
import {chamber,damageVeil,deathEffect,floorHaz,hazard,overviewCamera,renderer,scene,surveyWater} from './game/stage';
import {showTurnLock,stepTurns} from './game/turn';
import {playerMuzzle,playerShotDirection} from './sim/aim';
import {startLevel} from './sim/campaign';
import {bs} from './sim/contacts';
import {bombObjectives,protectedBySpawn,room} from './sim/level';
import {game,p} from './sim/state';
import {STEP} from './sim/step';
import {playerInkLaunch} from './sim/weapons';

const compass=new Compass(el('game'));
let last=performance.now(),acc=0,hudTick=0;
/** Runs the steps that fit in this frame. A pause lets a turn finish. */
function runClock(dt:number){
 acc+=dt;
 while(acc>=STEP){
  acc-=STEP;
  if(game.active||game.viewTurn>0)play();
  stepTurns(STEP);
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
 chamber.update((roomSide?roomFraming.x:display.cameraX)+shift,roomSide?roomFraming.y:display.cameraY,
  roomBounds.min.z,fromShoulder||!chamber.root.visible?0:cameraOrbit);
 chamber.root.position.x=-shift;
}
function drawInk(facing:number,fromShoulder:boolean,roomSide:boolean){
 const launch=!p.dead&&!p.fluid&&game.muzzleFlash>0?playerInkLaunch(playerMuzzle(facing)):undefined;
 const direction=launch&&playerShotDirection(launch.origin,!!directionalInput());
 const muzzle=launch&&direction&&!launch.hit?{...launch.origin,dx:direction.x,dy:direction.y,amount:game.muzzleFlash/.07}:null;
 updateLaneTint();
 roomInk.rims.visible=cameraView==='side'&&!fromShoulder&&Math.abs(cameraOrbit)<.45;
 const material=(owner:number)=>inkUniforms.inkFinish.value<0?inkMats[owner]!:activeInkMaterial(coatings[owner]!);
 roomInk.update(room,material,roomInk.rims.visible,cameraView!=='side'||fromShoulder);
 // A little of each frame goes to the other sides, so that turning to one does not freeze the game.
 if(!game.viewTurn)roomInk.prepare(room,material,2);
 drawInkStreams(game.shots,roomSide?roomFraming.x:display.cameraX,
  roomSide?roomFraming.y:display.cameraY,roomSide?overviewCamera.right-overviewCamera.left:viewW,
  roomSide?overviewCamera.top-overviewCamera.bottom:viewH,muzzle,p.z);
}
/** One drawn frame. */
function frame(now:number){
 const dt=Math.min(.15,(now-last)/1000);
 last=now;
 // Walls that do not show yet would otherwise wait for a turn, and freeze it.
 for(const panel of freshPanels())renderer.initTexture(panel);
 pollController();
 if(inputMode==='touch'&&game.active)touchControls.update(now);
 shareSight();readPointer();
 runClock(dt);
 runoff.update(game.active?dt:0);
 if(game.active&&!game.launch&&!p.dead&&game.viewTurn===0){updateParticles(dt);propsView.step(bs,dt);}
 propsView.draw(room.view,game.elapsed);
 shieldView.update(dt,game.active&&protectedBySpawn());
 const inFlight=!!game.launch&&game.launch.time<launchLegTime;
 const sliding=turnedFrom?T.MathUtils.smoothstep(game.viewTurn,turnSeconds,turnSeconds+slideSeconds):0;
 const at={x:T.MathUtils.lerp(p.x,turnedFrom?.x??p.x,sliding),
  z:T.MathUtils.lerp(glideDepth(dt),turnedFrom?.z??p.z,sliding)};
 updateCharacter();
 const {fromShoulder,roomSide}=placeCamera(dt,at.x,at.z,inFlight);
 showTurnLock();
 compass.point(room.view*Math.PI/2+cameraOrbit);
 shapeFacingInk();
 inkUniforms.inkTime.value=now/1000;
 camera.getWorldDirection(cameraForward);
 drawSurroundings(fromShoulder,roomSide);
 readPointer();
 const {facing,clinging}=poseRunner(dt,now,at,inFlight,roomSide);
 placeReticle(facing,roomSide);
 updatePads(now,inFlight);drawLaunchVeil();
 updateJumpPadCue();
 drawProjectiles();
 updateWake(now,clinging);
 kineticFX(dt,now);
 drawMonsters();
 for(const [index,mark] of bombMarkers){mark.ring.scale.setScalar(bombObjectives.has(index)?1:1+.09*Math.sin(game.elapsed*6));}
 drawInk(facing,fromShoulder,roomSide);
 updateDepthDebug(now,at.z);
 if(now-hudTick>75){hud();hudTick=now;}
 if(friendAlias)renderer.render(scene,camera);else gameLookPass.render(renderer,scene,camera,gameLook);
 deathEffect.update(game.active?dt:0,display.cameraX,display.cameraY,viewH);
 damageVeil.update(p.health,dt);
 requestAnimationFrame(frame);
}
resize();
startLevel();
tintPlayerInk();
loadCharacter();
requestAnimationFrame(frame);
