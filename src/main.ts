/// <reference types="vite/client" />
import './style.css';
import {placeOrbitCamera} from './orbit-camera';
import {quarterTurn} from './square-course';
import {turnLock,type TurnLock} from './square-actors';
import {ShoulderCamera} from './shoulder-camera';
import {TravelCamera} from './travel-camera';
import {activeInkMaterial} from './ink-coating';
import {inkUniforms} from './ink-finish';
import {submerged,healInFriendlyInk,damageInHostileInk} from './enemy';
import * as T from 'three';
import {step,groundInkOwner,advanceWallCoat,faceExposed,isSquidRolling,CELL,HALF,hostileInkOwner,isHostileInk,sample,friendlyWallContact} from './physics';
import {HOSTILE_INK,SALMON_INK,SALMON_INK_OWNER} from './ink-palette';
import {launchChargeTime,launchLegTime} from './course-launch';
import {cuttleWeapons} from './cuttle-weapons';
import {combatPose,keyboardMovement} from './input';
import {backdropShift} from './maps';
import {BOMB_COST} from './bomb';
import {enemyStats} from './combat-art';
import {el,physicsConsole,toast} from './game/page';
import {type SquareView,p,keys,game} from './game/state';
import {course,scenic} from './game/campaign';
import {sideCamera,overviewCamera,canvas,renderer,damageVeil,deathEffect,chamber,surveyWater,hazard,floorHaz,actors,silhouette,scene} from './game/stage';
import {bombInput,jumpInput,shiftJumpInput,inputMode,pressed,pad,touchControls,directionalInput,firing,clearInput,pollController} from './game/controls';
import {hud} from './game/hud';
import {runoff,shapeFacingInk,friendlyPalette,squareInk,inkMats,coatings,inkStream} from './game/paint';
import {liveStyle,gameWeapon,gameLookPass,gameLook,tintPlayerInk,loadCharacter} from './game/look';
import {burst,updateParticles,distanceToLanding,updateWake,kineticFX} from './game/effects';
import {updateAim,aim,playerShotDirection,playerMuzzle,target,reticle,pointer} from './game/aim';
import {updateSquareContacts,protectedBySpawn,bs,firePlayer,throwBomb,updateBombs,updateShots,bombPreview,aimedBomb,directBombHit,shots} from './game/weapons';
import {turnEnemy,updateDrains,updateEnemies,animateEnemies} from './game/enemies';
import {square,rebuild,courseProps,exitGoal,goals,goalInPlane,bombObjectives,squarePanels,roomBounds,roomCenter,spawnShield,launchPad,spawnPad,bombMarkers} from './game/room';
import {exitReady,onLaunchPad,startLaunch,updateLaunch,updateJumpPadCue} from './game/launch';
import {respawn} from './game/session';

const shoulderCamera=new ShoulderCamera();
export let camera:T.OrthographicCamera|T.PerspectiveCamera=sideCamera;
export const cameraForward=new T.Vector3(0,0,-1);
let viewW=28,viewH=16;
const followToggle=el('square-follow') as HTMLInputElement;
try{followToggle.checked=localStorage.getItem('splatformer.four-corners.follow')!=='0';}catch{}
const pivotSelect=el('square-turn-pivot') as HTMLSelectElement;
const pivotKey='splatformer.four-corners.turn-pivot';
const levelZoom=el('square-level-zoom') as HTMLInputElement;
const levelZoomKey='splatformer.four-corners.level-zoom';
try{levelZoom.value=localStorage.getItem(levelZoomKey)??'200';}catch{}
function showLevelZoom(){
 el('square-level-zoom-value').textContent=levelZoom.value+'%';
}
showLevelZoom();
levelZoom.oninput=()=>{
 showLevelZoom();
 try{localStorage.setItem(levelZoomKey,levelZoom.value);}catch{}
};
try{pivotSelect.value=localStorage.getItem(pivotKey)==='level'?'level':'runner';}catch{}
export const levelPivot=()=>pivotSelect.value==='level';
function syncPivotControls(){
 followToggle.disabled=levelPivot();
 el('square-level-zoom-row').hidden=!levelPivot();
}
syncPivotControls();
pivotSelect.onchange=()=>{
 syncPivotControls();
 square.setSingleView(levelPivot());
 updateSquareContacts();
 try{localStorage.setItem(pivotKey,pivotSelect.value);}catch{}
 pivotSelect.blur();
};
export let squareView:SquareView='side';
export function setSquareView(view:SquareView){
 squareView=view;
 resize();
 for(const key of ['side','top','angle'])el('square-'+key).setAttribute('aria-pressed',String(view===key));
 if(view==='side'){game.cameraX=p.x;game.cameraY=p.y+2.25;}
}
const shoulderToggle=el('square-shoulder') as HTMLInputElement;
const lockToggle=el('square-turn-lock') as HTMLInputElement;
const lockKey='splatformer.four-corners.turn-lock';
try{lockToggle.checked=localStorage.getItem(lockKey)!=='0';}catch{}
const squareTurnSeconds=.24,centerSeconds=.14,refusedTurnSeconds=.45;
let refusedTurnDir=0;
/** Whether monsters are holding this view, judged by what the side view shows. */
function findTurnLock():TurnLock{
 if(!lockToggle.checked||game.launch)return undefined;
 const living=game.enemies.filter(e=>e.hp>0).map(e=>({x:e.x,y:e.y,z:e.z,...enemyStats[e.kind]}));
 // A drain that is opening counts as the monsters it is about to drop.
 for(const d of game.drains)if(d.opening)living.push({x:d.x,y:d.spawn.y,z:d.z,...enemyStats[d.spawn.kind]});
 const {here,width,height}=sideSight();
 return turnLock(living,here,{x:square.z,y:p.y+2.25,width,height});
}
/** What the side view shows. */
export function sideSight(){
 const height=game.closeView?(liveStyle?8.8:7.6):10.8,width=height*viewW/viewH;
 const wholeRoom=squareView==='side'&&levelPivot();
 const here=wholeRoom?{x:roomFraming.x,y:roomFraming.y,width:overviewCamera.right-overviewCamera.left,height:overviewCamera.top-overviewCamera.bottom}:
  {x:game.cameraX,y:game.cameraY,width,height};
 return {here,width,height};
}
function updateTurnLock(dt:number){
 game.refusedTurn=Math.max(0,game.refusedTurn-dt);
 // Hold on briefly, so a monster pacing at the edge does not flicker the lock.
 const found=findTurnLock(),was=game.viewLock;
 if(found){game.viewLock=found;game.lockLinger=.35;}
 // Falling away from monsters does not count as beating them.
 else if(!lockToggle.checked||((p.ground||p.wall)&&!p.dead&&(game.lockLinger-=dt)<=0))game.viewLock=undefined;
 game.unlockedFor=game.viewLock||!lockToggle.checked?0:was?1.3:Math.max(0,game.unlockedFor-dt);
 const badge=el('turn-lock');
 badge.hidden=!game.active||!!game.launch||(!game.viewLock&&!game.unlockedFor);
 badge.dataset.state=game.viewLock??'open';
 badge.dataset.refused=String(game.refusedTurn>0);
 const title=game.viewLock?'VIEW LOCKED':'VIEW UNLOCKED';
 if(el('turn-lock-title').textContent!==title)el('turn-lock-title').textContent=title;
 const reason=game.viewLock==='here'?'Beat the monsters on screen to turn':game.viewLock?'Monsters are waiting around the corner':'Free to turn';
 if(el('turn-lock-reason').textContent!==reason)el('turn-lock-reason').textContent=reason;
 for(const id of ['square-left','square-right'])el(id).setAttribute('aria-disabled',String(!!game.viewLock));
}
let centerFrom:{x:number;z:number}|undefined;
let squareTurnDir=0;
export const playDepth=()=>square.z??0;
/** Following the runner through a room from behind. The overhead views and the super jump take over from it. */
export const overShoulder=()=>squareView==='side'&&!game.launch&&!!physicsConsole.settings.shoulderCamera;
export const flatSide=()=>squareView==='side'&&game.squareTurn===0&&!overShoulder();
export const drawDepth=()=>flatSide()?square.foregroundDepth+.26:playDepth();
function playerDepth(){
 if(!flatSide())return playDepth();
 const support=p.ground??p.wall?.b;
 const surface=square.surfaces.find(s=>s.block===support);
 // Only a projected jump across a depth gap needs a visual depth change.
 return surface?square.faceDepth(surface.block,playDepth()):playDepth();
}
export const travelCamera=new TravelCamera();
export function rotateSquare(dir:-1|1){
 if(!game.active||game.launch||p.dead||game.squareTurn>0)return;
 if(game.viewLock||findTurnLock()){
  if(!game.refusedTurn){game.refusedTurn=refusedTurnSeconds;refusedTurnDir=dir;}
  return;
 }
 const before={x:p.x,z:square.z};
 square.rotate(p,dir);
 for(const e of game.enemies)turnEnemy(e,dir);
 game.turnedDrains=true;
 centerFrom=quarterTurn(before.x,before.z,dir);
 const center=Math.hypot(centerFrom.x-p.x,centerFrom.z-square.z)>.01;
 squareTurnDir=dir;game.squareTurn=squareTurnSeconds+(center?centerSeconds:0);
 if(overShoulder())shoulderCamera.turned(before,centerFrom,dir);
 rebuild(true);
 game.cameraX=p.x;
 game.centerAimDirection=p.facing;
 const side=['South','East','North','West'][square.view];
 el('square-heading').textContent=side+' view';
}
export function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;renderer.setSize(w,h,false);damageVeil.resize(w,h);viewH=game.closeView?(liveStyle?8.8:7.6):squareView!=='side'?(17+(liveStyle?8.8:7.6))/2:10.8;viewW=viewH*w/h;sideCamera.left=-viewW/2;sideCamera.right=viewW/2;sideCamera.top=viewH/2;sideCamera.bottom=-viewH/2;sideCamera.updateProjectionMatrix();}
window.addEventListener('resize',resize);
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
 const input={move,up:keyboard.up||pad.up,down:keyboard.down||pad.down||(mobile&&touchControls.down&&!!p.wall),fluid:fluidHeld&&!bomb.jump&&!bomb.jumpReleased,...jump,jump:jump.jump||shift.jump,jumpPressed:jump.jumpPressed||shift.jumpPressed,surgeHeld:jump.jump,surgeReleased:jump.jumpReleased,
  steadyWall:p.wall&&square.isProjectedLedge(p.wall.b)?p.wall.b:undefined};
 square.syncInk();updateSquareContacts();
 p.spawnInk=protectedBySpawn();
 const beforeMoveX=p.x;
 const previousCharge=p.charge,previousRollDirection=p.rollDirection,wasRolling=isSquidRolling(p),previousFacing=p.facing,hadSurgeArmor=p.surgeArmor>0;step(p,input,bs,dt,physicsConsole.settings);
 square.followSupport(p);
 square.syncInk();
 if(fromShoulder)travelCamera.track(dt,move,(p.x-beforeMoveX)/dt,physicsConsole.settings.cameraFlipDelay);
 if(previousCharge<1&&p.charge===1){
  surgeReadyCue.currentTime=0;
  void surgeReadyCue.play().catch(()=>{});
  game.surgeFlash=1;
 }
 const wallNeighbors=p.wall?square.physicalNeighbors(p.wall.b):bs;
 const newWallInk=input.up&&!input.down?advanceWallCoat(p,wallNeighbors):null;
 if(newWallInk){
  if(p.coatWall){
   const at=Math.floor((p.y+.47-newWallInk.y)/CELL)*CELL+CELL/2;
   square.splat(newWallInk,p.coatWall.face,at,playDepth(),.24,.26,1,true);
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
 const needsKey=course().gate&&goal&&!courseProps.hasKey&&course().crates?.some(c=>c.key&&Math.abs(c.x-spot.x)<.01&&Math.abs(c.y-spot.y)<.01);
 if(goal&&goal!==exit&&!needsKey&&p.ground&&goalInPlane(goal)&&Math.abs(p.x-goal.x)<1.55&&Math.abs(p.y-goal.y)<.15&&
    (goal.guard===undefined||game.enemies[goal.guard]?.hp===0)&&
    (!goal.stealth||submerged(p))&&(!goal.ink||bombObjectives.has(game.checkpoint))){
  game.checkpoint++;
  toast('CHECKPOINT '+game.checkpoint+' SAVED');
 }

}
export function setShoulderView(on:boolean){
 if(!!physicsConsole.settings.shoulderCamera!==on)physicsConsole.toggleShoulder();
 if(squareView!=='side')setSquareView('side');
 toast(on?'OVER-THE-SHOULDER VIEW':'SIDE VIEW');
}
shoulderToggle.onchange=()=>{setShoulderView(shoulderToggle.checked);shoulderToggle.blur();};
lockToggle.onchange=()=>{
 try{localStorage.setItem(lockKey,lockToggle.checked?'1':'0');}catch{}
 lockToggle.blur();
};
followToggle.onchange=()=>{
 try{localStorage.setItem('splatformer.four-corners.follow',followToggle.checked?'1':'0');}catch{}
 followToggle.blur();
};
for(const view of ['side','top','angle'] as const)el('square-'+view).onclick=()=>setSquareView(view);
el('square-left').onclick=()=>rotateSquare(-1);
el('square-right').onclick=()=>rotateSquare(1);
let last=performance.now(),acc=0,hudTick=0;
export let cameraOrbit=0;
const roomSize=new T.Vector3();
const roomFraming=new T.Vector2();
const offLaneTint=new T.Color(0x567f9a);
function updateSquareLaneTint(){
 const depthView=flatSide();
 for(const {block,z,depth} of square.surfaces){
  const entry=squarePanels.get(block);
  if(!entry)continue;
  const offLane=depthView&&!levelPivot()&&!bs.includes(block)&&Math.abs(z-square.z)>depth/2+HALF;
  for(const [i,material] of entry.materials.entries()){
   material.color.copy(entry.colors[i]);
   if(offLane)material.color.lerp(offLaneTint,.55);
  }
 }
}
function frameSquareOverview(yaw:number,tilt:number,focus?:{x:number;y:number;z:number}){
 roomBounds.getSize(roomSize);
 const sin=Math.abs(Math.sin(yaw)),cos=Math.abs(Math.cos(yaw));
 const diameter=Math.hypot(roomSize.x,roomSize.z);
 const width=focus?diameter:cos*roomSize.x+sin*roomSize.z;
 const height=Math.sin(tilt)*(sin*roomSize.x+cos*roomSize.z)+Math.cos(tilt)*roomSize.y;
 const aspect=viewW/viewH;
 const zoom=focus?levelZoom.valueAsNumber/100:1;
 const halfHeight=.56*Math.max(height,width/aspect)/zoom;
 const framing=focus?T.MathUtils.smoothstep(zoom,1,2.25):0;
 // Shift the orthographic frame toward the runner. The camera itself
 // keeps its position and look-at pivot on the room's orbit.
 const offsetX=focus?((focus.x-roomCenter.x)*Math.cos(yaw)-(focus.z-roomCenter.z)*Math.sin(yaw))*framing:0;
 const offsetY=focus?(focus.y+.85-roomCenter.y)*framing:0;
 roomFraming.set(roomCenter.x+offsetX,roomCenter.y+offsetY);
 overviewCamera.left=offsetX-halfHeight*aspect;overviewCamera.right=offsetX+halfHeight*aspect;
 overviewCamera.top=offsetY+halfHeight;overviewCamera.bottom=offsetY-halfHeight;
 const distance=focus?Math.max(46,diameter/2+16):46;
 overviewCamera.far=focus?distance+diameter:140;
 overviewCamera.updateProjectionMatrix();
 placeOrbitCamera(overviewCamera,roomCenter.x,roomCenter.y,distance,yaw,tilt,roomCenter.z);
}
/** Point the camera for this frame. */
function placeCamera(dt:number,renderX:number,renderZ:number,inFlight:boolean){
 const cx=game.launch?p.x+.55:!followToggle.checked?p.x:p.x+p.facing*Math.min(3.1,viewW*.15),cy=game.launch?p.y-.7:p.y+2.25;game.cameraX+=(cx-game.cameraX)*Math.min(1,dt*5);game.cameraY+=(cy-game.cameraY)*Math.min(1,dt*5);
 if(inFlight){game.cameraX=cx;game.cameraY=cy;}
 else if(!followToggle.checked)game.cameraX=p.x;
 const fromShoulder=overShoulder();
 if(shoulderToggle.checked!==!!physicsConsole.settings.shoulderCamera)shoulderToggle.checked=!shoulderToggle.checked;
 const roomSide=squareView==='side'&&levelPivot()&&!game.launch&&!fromShoulder;
 if(fromShoulder){
  // Only what stands at the runner's depth can get between them and the camera.
  camera=shoulderCamera.place(dt,renderX,p.y,travelCamera.direction,viewW/viewH,physicsConsole.settings.cameraEaseTime,square.blocks(),renderZ);
  cameraOrbit=Math.atan2(camera.position.x-renderX,camera.position.z-renderZ);
 }else{
  shoulderCamera.disable();
  camera=sideCamera;
  const turn=T.MathUtils.smoothstep(game.squareTurn,0,squareTurnSeconds);
  // A refused turn starts the right way, then rattles back into place.
  const strain=game.refusedTurn/refusedTurnSeconds;
  const spin=-turn*squareTurnDir*Math.PI/2+refusedTurnDir*.075*strain*Math.sin((1-strain)*Math.PI*5);
  if(squareView==='side'){
   cameraOrbit=spin;
   if(roomSide){
    camera=overviewCamera;
    frameSquareOverview(cameraOrbit,0,{x:renderX,y:p.y,z:renderZ});
   }else placeOrbitCamera(sideCamera,game.cameraX+renderX-p.x,game.cameraY,34,cameraOrbit,0,renderZ);
  }else{
   camera=overviewCamera;
   cameraOrbit=spin+(squareView==='angle'?Math.PI/5:0);
   const tilt=squareView==='top'?Math.PI/2:Math.PI*.31;
   frameSquareOverview(cameraOrbit,tilt);
  }
 }
 return {fromShoulder,roomSide};
}
function frame(now:number){const dt=Math.min(.15,(now-last)/1000);last=now;pollController();if(inputMode==='touch'&&game.active)touchControls.update(now);if(game.launch){acc=0;updateLaunch(dt);}else if(game.squareTurn>0){acc=0;game.squareTurn=Math.max(0,game.squareTurn-dt);}else if(game.active&&!p.dead){acc+=dt;while(acc>=1/120&&game.active&&!game.launch&&!p.dead){sim(1/120);acc-=1/120;}}else acc=0;

 runoff.update(game.active?dt:0);
 spawnShield.update(dt,game.active&&protectedBySpawn());
 const inFlight=!!game.launch&&game.launch.time<launchLegTime;
 const centering=centerFrom?T.MathUtils.smoothstep(game.squareTurn,squareTurnSeconds,squareTurnSeconds+centerSeconds):0;
 const renderX=T.MathUtils.lerp(p.x,centerFrom?.x??p.x,centering);
 const renderZ=T.MathUtils.lerp(playerDepth(),centerFrom?.z??playDepth(),centering);
 const {fromShoulder,roomSide}=placeCamera(dt,renderX,renderZ,inFlight);
 const settings=physicsConsole.settings;
 updateTurnLock(dt);
 shapeFacingInk();
 inkUniforms.inkTime.value=now/1000;
 camera.getWorldDirection(cameraForward);
 chamber.root.visible=squareView==='side'&&(fromShoulder?game.squareTurn===0:Math.abs(cameraOrbit)<.68);
 surveyWater.visible=!scenic();
 hazard.visible=floorHaz.visible=scenic()&&chamber.root.visible;
 // Rooms count x from their middle, so the backdrop moves with them.
 const shift=backdropShift(game.courseIndex);
 hazard.position.x=-shift;
 chamber.update((roomSide?roomFraming.x:game.cameraX)+shift,roomSide?roomFraming.y:game.cameraY);
 chamber.root.position.x=-shift;
 updateAim();
 const aiming=liveStyle&&(!!directionalInput()?.aiming||(inputMode==='keyboard'&&game.pointerAiming&&game.centerAimDirection===null));
 const weaponPose=firing()||game.muzzleFlash>0;
 const combat=combatPose(p.facing,aim.x,aim.y,(aiming||weaponPose||bombInput.held)&&!p.fluid);
 if(!p.ground&&p.stride&&!weaponPose&&!bombInput.held)combat.facing=p.facing;
 const surgingWall=p.fluid&&!p.ground&&p.surgeCrest!==null;
 const onWall=p.wall&&(surgingWall||p.charge||p.rollWall||pressed('KeyW','KeyS','ArrowUp','ArrowDown')||pad.up||pad.down||(inputMode==='touch'&&(touchControls.down||Math.abs(touchControls.move)>.08))||p.ledgeHang||(p.wall.face==='left'?(pressed('KeyD','ArrowRight')||pad.move>.08):(pressed('KeyA','ArrowLeft')||pad.move<-.08)));
 const coatContact=p.wall??(p.wallCoatDelay>0?p.coatWall:null);
 const onTrail=coatContact?.b.trail?.[coatContact.face]?.has(Math.floor((p.y+.31-coatContact.b.y)/CELL));
 const struggling=p.fluid&&!p.ground&&!p.charge&&!surgingWall&&p.rollTime<=0&&
  (!!p.wallCoatDelay||!!(onWall&&onTrail));
 const wallPose=liveStyle&&p.fluid&&p.rollTime<=0&&(onWall?p.wall:struggling?coatContact:null);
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
 const weaponDirection=playerShotDirection(playerMuzzle(combat.facing));actors.group.position.set(p.x,p.y,0);actors.group.visible=!p.dead&&(!!game.launch||game.invuln<=0||Math.floor(now/80)%2===0);actors.runner.visible=!p.fluid;actors.fluid.visible=p.fluid;actors.animate({dt,overhang,wallNormal,wallPeek:!!p.charge||surgingWall,wallStruggle:struggling,vx:p.vx,vy:p.vy,grounded:!!p.ground||!!onWall,stride:p.stride,charge:p.charge,hostileFooting:isHostileInk(groundInkOwner(p)),facing:combat.facing,aimX:weaponDirection.x,aimY:weaponDirection.y,aiming,ink:p.ink,recoil:game.muzzleFlash/.07,launching:inFlight,landingDistance:distanceToLanding(),shooting:weaponPose,bombHeld:bombInput.held,bombThrown:game.bombThrown,visible:!p.fluid,rollProgress:inFlight?.82:p.rollTime>0?1-p.rollTime/p.rollDuration:null,rollHeading:Math.atan2(p.vy,p.vx||p.facing)});actors.fluid.scale.x=wallPose?1:p.facing;actors.fluid.rotation.z=onWall&&!wallPose?(p.wall!.face==='left'?Math.PI/2:-Math.PI/2):0;if(game.launch||p.rollTime>0){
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
 }else if(liveStyle&&p.fluid&&p.ground&&(overhang>0||!submerged(p))&&p.rollTime<=0){
  actors.alignFluidToGround(p.y,ledgeEdge,p.facing);
 }
 actors.group.position.x=renderX;
 actors.group.position.z=renderZ;
 silhouette.update(flatSide()?square:undefined,p,actors.group);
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
 reticle.visible=game.active&&!game.launch&&!p.dead&&!p.fluid&&game.squareTurn===0&&squareView==='side';
 launchPad?.update(exitReady(),now,friendlyPalette,game.launchCharge/launchChargeTime);
 updateJumpPadCue();
 spawnPad?.update(true,now,friendlyPalette);
 const heading=Math.atan2(p.vy,p.vx);
 launchPad?.showTrail(p.x,p.y,heading,inFlight&&!game.launch?.arriving?Math.min(1,game.launch!.time*9):0);
 spawnPad?.showTrail(p.x,p.y,heading,inFlight&&game.launch?.arriving?1:0);
 if(launchPad)launchPad.trail.position.z=0;
 if(spawnPad)spawnPad.trail.position.z=0;
 bombPreview.group.position.z=drawDepth()-3.3;
 if(game.active&&!game.launch&&!p.dead&&bombInput.held)bombPreview.show(aimedBomb(),bs,p.ink>=BOMB_COST,directBombHit,friendlyPalette);else bombPreview.hide();
 updateWake(now,overhang>0||struggling);kineticFX(dt,now);animateEnemies(game.active?dt:0);for(const [index,mark] of bombMarkers){mark.ring.scale.setScalar(bombObjectives.has(index)?1:1+.09*Math.sin(game.elapsed*6));}const origin=playerMuzzle(combat.facing);
 const direction=playerShotDirection(origin);
 const muzzle=!p.dead&&!p.fluid&&game.muzzleFlash>0?{...origin,dx:direction.x,dy:direction.y,amount:game.muzzleFlash/.07}:null;
 updateSquareLaneTint();
 squareInk.rims.visible=squareView==='side'&&!fromShoulder&&Math.abs(cameraOrbit)<.45;
 squareInk.update(square,owner=>inkUniforms.inkFinish.value<0?inkMats[owner]!:activeInkMaterial(coatings[owner]!));
 inkStream.update(shots.filter(s=>!s.enemy&&!s.droplet&&(Math.abs(s.z-playDepth())<.12)),roomSide?roomFraming.x:game.cameraX,roomSide?roomFraming.y:game.cameraY,roomSide?overviewCamera.right-overviewCamera.left:viewW,roomSide?overviewCamera.top-overviewCamera.bottom:viewH,muzzle);inkStream.mesh.position.z=drawDepth();if(now-hudTick>75){hud();hudTick=now;}if(liveStyle)gameLookPass.render(renderer,scene,camera,gameLook);else renderer.render(scene,camera);deathEffect.update(game.active?dt:0,game.cameraX,game.cameraY,viewH);damageVeil.update(p.health,dt);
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
