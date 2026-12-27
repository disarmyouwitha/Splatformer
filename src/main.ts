/// <reference types="vite/client" />
import './style.css';
import {placeOrbitCamera} from './orbit-camera';
import {exitOpen} from './exit-rule';
import {SquareInkRender} from './square-ink';
import {SquareCourse,quarterTurn} from './square-course';
import {drainsInSight,patrolInView,roomSpot,turnLock,turnSpot,type TurnLock} from './square-actors';
import {SewerDrain} from './sewer-drain';
import {ShoulderCamera} from './shoulder-camera';
import {TravelCamera} from './travel-camera';
import {setInkMatchLook} from './ink-match-look';
import {InkRunoff} from './ink-runoff';
import {faceInk,inkCoatMaterials,activeInkMaterial,tintInkCoat} from './ink-coating';
import {customInksKey,inkChoices,inkUniforms,ownStyle,refreshCustomInks,savedInkFinish,setInkFinish,styleInk} from './ink-finish';
import {SpawnShield,protectionBubble} from './spawn-shield';
import {areaTheme,terrainMaterials,inkEffect,refreshInkEffects,droneArt} from './chamber-art';
import {enemyAttention,enemyTarget,enemyBulletHits,submerged,healInFriendlyInk,damageInHostileInk} from './enemy';
import {InkStream} from './ink-stream';
import {advanceInk,INK_SPEED,INK_LIFETIME,INK_DRIP_SPACING,INK_DRIP_RADIUS} from './ink-flight';
import * as T from 'three';
import {mesh,cube} from './actors';
import {player,step,groundInkOwner,advanceWallCoat,faceExposed,facePoint,faceVisibleFrom,hitBlock,isSquidRolling,CELL,HALF,ROLL_ARMOR,SURGE_ARMOR,hostileInkOwner,isHostileInk,sample,friendlyWallContact,type Block,type Face,faceCellCenter} from './physics';
import {FRIENDLY_INK,HOSTILE_INK,SALMON_INK,SALMON_INK_OWNER,playerInk,type InkPalette} from './ink-palette';
import {BombPreview} from './bomb-preview';
import {CourseProps} from './course-props';
import {CourseLaunchPad,launchChargeTime,launchLegTime,landingSettleTime,launchOffset} from './course-launch';
import {SplatBombModel} from './splat-bomb-model';
import {cuttleWeapons,type CuttleWeapon} from './cuttle-weapons';
import {addColorPanel,paintedParts,runnerParts,savedRunnerColors,saveRunnerColors} from './runner-colors';
import {padAimDirection} from './gamepad';
import {combatPose,keyboardMovement} from './input';
import {basic} from './art';
import {BONUS,backdropShift,nextCampaignCourse,patrolLimits} from './maps';
import {BOMB_REST_HEIGHT,bombSupport} from './bomb-shape';
import {advanceBomb,blastDamage,launchBomb,blastReachesDeckMark,BOMB_MARK_HALF_WIDTH,BOMB_COST,BLAST_RADIUS,type Bomb} from './bomb';
import {enemyMaterial,enemyStats} from './combat-art';
import {goldenEgg,hasEnemyModel} from './enemy-model';
import {MAWS_WINDUP,MAWS_EXPOSED,MAWS_BITE_DAMAGE,MAWS_BITE_LIFT,mawsCanCatchBomb,SCRAPPER_STUN,inBiteZone,shielded as shieldFaces} from './enemy-tactics';
import {isSalmon,salmonStats} from './salmon-enemy';
import {createEnemyVisual} from './enemy-visual';
import {bossCannons,enemyMuzzle} from './enemy-motion';
import {nextRenderPreset,presetLook,readGameLook,renderLooks,watchGameLook} from './render-looks';
import {RenderLookPass} from './render-look-pass';
import {el,physicsConsole,toast} from './game/page';
import {type SquareView,p,type Shot,type Enemy,setPlayer,keys,game} from './game/state';
import {courses,course,scenic,courseTheme} from './game/campaign';
import {scene,sideCamera,overviewCamera,group,batch,trim,modelLook,rand,teal,hazard,floorHaz,chamber,surveyWater,silhouette,deathEffect,actors,damageVeil,canvas,renderer} from './game/stage';
import {inputMode,clearInput,directionalInput,bombInput,jumpInput,shiftJumpInput,pressed,pad,touchControls,firing,pollController} from './game/controls';
import {hud} from './game/hud';

const squareInk=new SquareInkRender();
scene.add(squareInk.group,squareInk.rims);
const runoff=new InkRunoff(scene);
const roomBounds=new T.Box3(),roomCenter=new T.Vector3();
const shoulderCamera=new ShoulderCamera(),pointerRay=new T.Vector3();
let camera:T.OrthographicCamera|T.PerspectiveCamera=sideCamera;
const cameraForward=new T.Vector3(0,0,-1),screenCue=new T.Vector3();
let viewW=28,viewH=16;
const friendlyPalette:InkPalette=playerInk;
const friendlyInkMat=new T.MeshBasicMaterial({color:FRIENDLY_INK.top,toneMapped:false}),hostileInkMat=new T.MeshBasicMaterial({color:HOSTILE_INK.top,toneMapped:false});
const salmonInkMat=new T.MeshBasicMaterial({color:SALMON_INK.top,toneMapped:false});
const inkMats=[null,...[friendlyInkMat,hostileInkMat,salmonInkMat].map(m=>styleInk(m.clone()))];
const coatings=[null,...[FRIENDLY_INK,HOSTILE_INK,SALMON_INK].map((palette,i)=>inkCoatMaterials(palette.top,i===0))];
let bs:Block[]=[];
const paintGroups=new Map<Block,T.Group>();
let square:SquareCourse;
let squareShotCandidates:Block[]=[];
const squareShotTargets=new Map<number,Block[]>();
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
const levelPivot=()=>pivotSelect.value==='level';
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
function sideSight(){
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
const playDepth=()=>square.z??0;
/** Following the runner through a room from behind. The overhead views and the super jump take over from it. */
const overShoulder=()=>squareView==='side'&&!game.launch&&!!physicsConsole.settings.shoulderCamera;
const flatSide=()=>squareView==='side'&&game.squareTurn===0&&!overShoulder();
const drawDepth=()=>flatSide()?square.foregroundDepth+.26:playDepth();
function playerDepth(){
 if(!flatSide())return playDepth();
 const support=p.ground??p.wall?.b;
 const surface=square.surfaces.find(s=>s.block===support);
 // Only a projected jump across a depth gap needs a visual depth change.
 return surface?square.faceDepth(surface.block,playDepth()):playDepth();
}
function goalInPlane(goal:{x:number;y:number;z?:number}){
 return !!p.ground&&square.goalOnSupport(p.ground,{...goal,z:goal.z??0});
}
let shots:Shot[]=[];
let bombs:(Bomb&{z:number;mesh:T.Object3D;model?:SplatBombModel})[]=[];
export const bombPreview=new BombPreview();
bombPreview.group.position.z=-3.3;
scene.add(bombPreview.group);
const bombObjectives=new Set<number>();
let courseProps:CourseProps;
let launchPad:CourseLaunchPad|undefined,spawnPad:CourseLaunchPad|undefined;
let spawnShield:SpawnShield;
export const goals=()=>square.puzzles;
export const exitGoal=()=>goals().at(-1)!;
const goalDepth=(goal:{x:number;y:number;z?:number})=>goal.z??0;
const bombMarkers=new Map<number,{material:T.MeshBasicMaterial;ring:T.Mesh;locked:T.Sprite;unlocked:T.Sprite}>();
const mapSelect=el('mapSelect') as HTMLSelectElement;
mapSelect.replaceChildren(...courses.map((level,i)=>new Option(level.name.replace(/^\d+ · /,'')+(i===BONUS?' (bonus)':''),String(i))));
const inkGlow={value:0};
const inkStream=new InkStream(inkGlow);
scene.add(inkStream.mesh);
export const travelCamera=new TravelCamera();
export const pointer=new T.Vector2(.65,0);
const aim=new T.Vector2(1,0),target=new T.Vector3();

function textSprite(text:string,color='#fff7df',size=1.25){const c=document.createElement('canvas');c.width=768;c.height=128;const ctx=c.getContext('2d')!;ctx.font='italic 1000 53px Arial';ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeStyle='#38263f';ctx.lineWidth=9;ctx.strokeText(text,384,64);ctx.fillText(text,384,64);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;const spr=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));spr.scale.set(size*6,size,1);return spr;}
function sign(label:string,x:number,y:number,z=0){
 // Edited ledges can cross the label. Keep it above the highest obstruction
 // in its path without moving the checkpoint or changing the collision map.
 const halfWidth=2.3,halfHeight=.575,clearance=.25;
 const obstacles=bs.filter(b=>b.x<x+halfWidth&&b.x+b.w>x-halfWidth);
 for(const b of obstacles.sort((a,b)=>a.y-b.y)){
  if(b.y<y+halfHeight+clearance&&b.y+b.h>y-halfHeight-clearance)
   y=b.y+b.h+halfHeight+clearance;
 }
 const c=document.createElement('canvas');c.width=640;c.height=160;const g=c.getContext('2d')!;
 g.fillStyle='#142b38';g.beginPath();g.moveTo(10,10);g.lineTo(630,10);g.lineTo(600,150);g.lineTo(10,150);g.closePath();g.fill();g.strokeStyle='#e9bd65';g.lineWidth=6;g.stroke();
 g.fillStyle='#35d8ba';g.fillRect(22,28,12,104);g.fillStyle='#f4e6c5';g.font='900 44px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText(label,320,80,540);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;const m=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false});const sign=mesh(new T.PlaneGeometry(halfWidth*2,halfHeight*2),m,x,y,z-1.45);sign.userData.checkpointSign=true;group.add(sign);
}
function clearPaint(group:T.Group){
 for(const obj of group.children){
  if(!(obj instanceof T.Mesh))continue;
  if(obj instanceof T.InstancedMesh)obj.dispose();
  if(obj.userData.inkFront){
   const material=obj.material as T.MeshBasicMaterial;
   material.map?.dispose();material.dispose();obj.geometry.dispose();
  }else if(obj.userData.inkCoat)obj.geometry.dispose();
 }
 group.clear();
}
/** Ink a block starts with is not shown on the side that squarely faces the camera. It closes up as a turn brings that side round. */
function shapeFacingInk(){
 for(const paintGroup of paintGroups.values()){
  const across=Math.abs(paintGroup.userData.verticalOnly?Math.sin(cameraOrbit):Math.cos(cameraOrbit));
  const open=squareView==='side'&&!overShoulder()?T.MathUtils.smoothstep(across,.1,.6):1;
  for(const coat of paintGroup.children)if(coat.userData.upright){coat.visible=open>0;coat.scale.z=Math.max(.001,open);}
 }
}
function drawInk(b:Block){
 const g=paintGroups.get(b)!;
 clearPaint(g);
 const faces:Face[]=g.userData.verticalOnly?['left','right']:['top','bottom','left','right'];
 const rounded=inkUniforms.inkFinish.value>=0;
 const ink=square.authoredInk(b)??b.ink;
 for(const f of faces){const a=ink[f];let i=0;while(i<a.length){if(!a[i]){i++;continue}let j=i+1;while(j<a.length&&a[j]===a[i])j++;const mat=inkMats[a[i]]!,start=i*CELL,len=Math.min((j-i)*CELL,(f==='top'||f==='bottom'?b.w:b.h)-start),mid=start+len/2;
  const horizontal=f==='top'||f==='bottom';
  const x=horizontal?b.x+mid:f==='left'?b.x:b.x+b.w;
  const y=horizontal?(f==='top'?b.y+b.h:b.y):b.y+mid;
  const coat=faceInk(len,g.userData.depth,f,x,y,rounded?activeInkMaterial(coatings[a[i]]!):mat);
  coat.userData.inkCoat=a[i];coat.userData.upright=!horizontal;
  g.add(coat);
 i=j;}}batch(g);
}
const squarePanels=new Map<Block,{materials:T.MeshBasicMaterial[];colors:T.Color[];slab:T.Mesh;edges:T.Group}>();
function makeBlock(b:Block,index:number,z:number,depth:number,glass=false){
 if(course().platforms[index][4]==='invisible')return;
 if(glass){
  const geometry=new T.BoxGeometry(b.w,b.h,depth);
  const material=new T.MeshBasicMaterial({color:0x6ddeef,transparent:true,opacity:.22,depthWrite:false});
  const slab=mesh(geometry,material,b.x+b.w/2,b.y+b.h/2,z);
  const edges=new T.LineSegments(new T.EdgesGeometry(geometry),new T.LineBasicMaterial({
   color:0xa1efff,transparent:true,opacity:.8,depthWrite:false
  }));
  slab.add(edges);
  slab.userData.glassEdges=edges;
  slab.userData.terrainMaterials=[material];
  group.add(slab);
  return;
 }
 // A campaign room's hidden floor comes first, so its textures count from the platform after it.
 const panels=terrainMaterials(scenic()?index-1:index,b.w,b.h,depth,!b.paintable,areaTheme(game.courseIndex));
 // Only opaque terrain can reveal a hidden character or ledge.
 for(const material of panels.unique){
  material.stencilWrite=true;
  material.stencilRef=1;
  material.stencilZPass=T.ReplaceStencilOp;
 }
 const slab=new T.Mesh(new T.BoxGeometry(b.w,b.h,depth),panels.faces);
 slab.position.set(b.x+b.w/2,b.y+b.h/2,z);
 slab.userData.terrainMaterials=panels.unique;
 group.add(slab);
 const edges=new T.Group();
 edges.add(
  cube(trim,b.x+b.w/2,b.y+b.h-.035,z+depth/2+.03,b.w,.075,.16),
  cube(trim,b.x+b.w/2,b.y+.035,z+depth/2+.03,b.w,.075,.16));
 group.add(edges);
 squarePanels.set(b,{slab,edges,materials:panels.unique,colors:panels.unique.map(material=>material.color.clone())});
 const paintGroup=new T.Group();
 paintGroup.position.z=z;paintGroup.userData.depth=depth;
 paintGroups.set(b,paintGroup);group.add(paintGroup);drawInk(b);
}
const droneMat=droneArt();
function makeEnemy(spawn:ReturnType<typeof course>['enemies'][number]):Enemy{
 const {y,kind}=spawn,stats=enemyStats[kind],e=new T.Group();
 const spot=roomSpot(course(),spawn),{x}=spot,range=patrolLimits(spawn);
 const visual=createEnemyVisual(kind,(isSalmon(kind)||hasEnemyModel(kind))?salmonInkMat:kind==='drone'?droneMat:enemyMaterial(kind),modelLook);
 visual.body.position.z=0;
 const bar=mesh(new T.PlaneGeometry(stats.width*.8,.09),isSalmon(kind)||kind==='maws'||kind==='scrapper'?salmonInkMat:hostileInkMat,0,stats.height+.14,0);
 const warning=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),new T.LineBasicMaterial({color:HOSTILE_INK.light,transparent:true,opacity:.75}));
 warning.visible=false;bar.visible=kind!=='maws';e.add(visual.body,bar,warning);e.position.set(x,y,0);group.add(e);
 return {z:spot.z,deck:spot.deck,home:{x:spot.x,z:spot.z},range,kind,x,y,origin:x,patrol:{...range},hp:stats.hp,mesh:e,visual,timer:1+rand(x),attention:enemyAttention(),warning,bar,direction:-1,aimAngle:0,attackTime:0,attackSlot:0,attackCount:0,hitTime:0,deathTime:0,moving:false,rise:0,exposed:0,stun:0,shieldHits:0};
}
function beacon(x:number,y:number,z=0){group.add(cube(trim,x,y+.08,z,1.4,.16,1.4),cube(teal,x,y+1,z,.13,2,.13));const ring=mesh(new T.TorusGeometry(.5,.055,10,32),teal,x,y+1.65,z);ring.userData.checkpointRing=true;group.add(ring);}
function bombMarker(index:number,x:number,y:number,z=0){
 const marker=new T.Group();
 marker.position.z=z;
 const material=new T.MeshBasicMaterial({color:0xffc957,transparent:true,opacity:.93,toneMapped:false,depthWrite:false});
 const ring=mesh(new T.RingGeometry(.48,.61,40),material,x,y+.72,2.25);
 marker.add(ring,cube(material,x,y+.075,2.24,BOMB_MARK_HALF_WIDTH*2,.12,.04));
 const locked=textSprite('BOMB TARGET','#ffcf62',.52),unlocked=textSprite('TARGET SECURED','#76f5d6',.52);
 locked.position.set(x,y+2.35,2.3);unlocked.position.copy(locked.position);unlocked.visible=false;
 marker.add(locked,unlocked);group.add(marker);
 bombMarkers.set(index,{material,ring,locked,unlocked});
}
function showBombSecured(index:number){
 const mark=bombMarkers.get(index);
 if(mark){mark.material.color.setHex(0x76f5d6);mark.locked.visible=false;mark.unlocked.visible=true;}
}
function unlockBombMarker(index:number){
 if(bombObjectives.has(index))return;
 bombObjectives.add(index);
 showBombSecured(index);
 if(index===course().puzzles.length-1)toast('TARGET SECURED — REACH THE LAUNCH PAD');
 else if(index===game.checkpoint)toast('TARGET SECURED — REACH THE BEACON');
}
function clearProjectiles(){
 for(const s of shots)if(s.mesh)scene.remove(s.mesh);shots=[];
 for(const b of bombs)removeBomb(b);bombs=[];
}
function rebuild(turning=false){
 if(!turning){
  square=new SquareCourse(course());
  game.squareTurn=game.refusedTurn=game.lockLinger=game.unlockedFor=0;game.viewLock=undefined;
  square.z=square.start.z;
  square.setSingleView(levelPivot());
  setSquareView('side');
  resize();
 }
 hazard.visible=floorHaz.visible=scenic();
 chamber.root.visible=true;
 chamber.setTheme(courseTheme());
 launchPad?.dispose();launchPad=undefined;spawnPad?.dispose();spawnShield?.dispose();
 runoff.clear();
 for(const paintGroup of paintGroups.values())clearPaint(paintGroup);
 for(const slab of group.children){
  if(slab instanceof T.Mesh&&slab.userData.checkpointSign){
   const material=slab.material as T.MeshBasicMaterial;
   material.map?.dispose();material.dispose();slab.geometry.dispose();
  }
  if(slab instanceof T.Mesh&&slab.userData.checkpointRing)slab.geometry.dispose();
  const materials=slab.userData.terrainMaterials as T.MeshBasicMaterial[]|undefined;
  if(!(slab instanceof T.Mesh)||!materials)continue;
  slab.geometry.dispose();
  const edges=slab.userData.glassEdges as T.LineSegments<T.EdgesGeometry,T.LineBasicMaterial>|undefined;
  if(edges){edges.geometry.dispose();edges.material.dispose();}
  for(const material of materials){material.map?.dispose();material.dispose();}
 }
 group.clear();squarePanels.clear();paintGroups.clear();bombMarkers.clear();
 // A turn or respawn redraws the same room: monsters, crates and targets keep their state.
 if(!turning)bombObjectives.clear();
 square.syncInk();
 updateSquareContacts(false);
 roomBounds.makeEmpty();
 square.surfaces.forEach(({block,z,depth,glass,ghost},index)=>{
  if(!ghost)makeBlock(block,index,z,depth,glass);
  roomBounds.expandByPoint(new T.Vector3(block.x,block.y,z-depth/2));
  roomBounds.expandByPoint(new T.Vector3(block.x+block.w,block.y+block.h,z+depth/2));
 });
 roomBounds.getCenter(roomCenter);
 surveyWater.position.y=roomBounds.min.y-4.2;
 const perpendicular=new T.Group();
 perpendicular.rotation.y=Math.PI/2;
 group.add(perpendicular);
 for(const [i,{block,z,depth,glass}] of square.perpendicularSurfaces.entries()){
  if(i===0||glass||course().platforms[i][4]==='invisible')continue;
  const paintGroup=new T.Group();
  paintGroup.userData.verticalOnly=true;
  paintGroup.position.z=z;
  paintGroup.userData.depth=depth;
  perpendicular.add(paintGroup);
  paintGroups.set(block,paintGroup);
  drawInk(block);
 }
 if(turning)courseProps.reattach(group,square.view);else courseProps=new CourseProps(course(),bs,group,modelLook);
 updateSquareContacts();
 const start=square.start;
 spawnPad=new CourseLaunchPad(start.x,start.y,false,modelLook);
 spawnShield=new SpawnShield(start.x,start.y,modelLook);
 spawnPad.group.position.z=spawnShield.group.position.z=goalDepth(start);
 group.add(spawnPad.group,spawnShield.group);
 scene.add(spawnPad.trail);
 goals().forEach((stage,i)=>{
  if(stage===exitGoal()){
   launchPad=new CourseLaunchPad(stage.x,stage.y,true,modelLook);
   launchPad.group.position.z=goalDepth(stage);
   group.add(launchPad.group);
   scene.add(launchPad.trail);
  }else{
   sign(stage.name,stage.x,stage.y+3.1,goalDepth(stage));
   beacon(stage.x,stage.y,goalDepth(stage));
  }
  if(stage.ink){
   const b=square.surfaces[stage.ink.block].block;
   const mark=square.puzzles[i].mark;
   bombMarker(i,b.x+(mark?.at??stage.ink.at),b.y+b.h,mark?.z);
   if(bombObjectives.has(i))showBombSecured(i);
  }
 });
 for(const at of course().eggs??[]){
  const egg=goldenEgg(modelLook);
  const spot=roomSpot(course(),at),seen=quarterTurn(spot.x,spot.z,square.view);
  egg.position.set(seen.x,at.y,seen.z);
  group.add(egg);
 }
 if(turning)for(const e of game.enemies)group.add(e.mesh);else game.enemies=course().enemies.map(makeEnemy);
 if(!turning){for(const d of game.drains)d.dispose();game.drains=(course().drains??[]).map(d=>new SewerDrain(course(),d,modelLook));game.turnedDrains=false;}
 for(const d of game.drains){d.turnTo(square.view);group.add(d.group);}
 batch(group);clearProjectiles();
 for(const s of game.particles)scene.remove(s.mesh);game.particles=[];
 mapSelect.value=String(game.courseIndex);
 (el('editor-link') as HTMLAnchorElement).href='/corner-editor.html?level='+game.courseIndex;
 el('square-heading').textContent=['South','East','North','West'][square.view]+' view';
}
/** The monster keeps its place in the room while the view goes round it. */
function turnEnemy(e:Enemy,dir:-1|1){
 ({x:e.x,z:e.z}=turnSpot(e,dir));
 e.home=turnSpot(e.home,dir);e.origin=e.home.x;
 e.patrol=patrolInView(e.range,square.view);
 e.attackTime=0;e.warning.visible=false;e.mesh.position.x=e.x;
}
const mostDrains=3,fallGravity=26;
/** Once a turn has settled, the nearest drains on screen open. Each works once until the level restarts. */
function updateDrains(dt:number){
 if(game.turnedDrains){
  game.turnedDrains=false;
  if(!p.dead)for(const d of drainsInSight(game.drains.filter(d=>d.waiting),sideSight().here,{x:p.x,y:p.y,z:square.z}).slice(0,mostDrains))d.start();
 }
 for(const d of game.drains){
  const next=d.advance(dt);
  if(next!==undefined)dropEnemy(d,next);
 }
}
function dropEnemy(d:SewerDrain,index:number){
 const {kind,y}=d.spawn,deck=square.surfaces[d.deck].block,side=(index%2?-1:1)*Math.ceil(index/2)*.8;
 const margin=Math.min(deck.w/2,enemyStats[kind].width*.45);
 const x=T.MathUtils.clamp(d.x+side,deck.x+margin,deck.x+deck.w-margin);
 const e=makeEnemy({kind,x:0,y});
 const range=patrolLimits({kind,x,y});
 Object.assign(e,{x,z:d.z,deck:d.deck,home:{x,z:d.z},origin:x,range,patrol:patrolInView(range,square.view),fall:0,direction:Math.sign(p.x-x)||1});
 e.y=Math.max(y,d.mouth-enemyStats[kind].height*.6);
 e.mesh.position.set(x,e.y,0);
 game.enemies.push(e);
 burst(d.x,d.mouth-.1,false,SALMON_INK);
}
/** A dropped monster falls to its platform and only then starts to hunt. */
function fallEnemy(e:Enemy,dt:number){
 const deck=enemyDeck(e)!,floor=deck.y+deck.h;
 e.fall!+=fallGravity*dt;e.y-=e.fall!*dt;
 if(e.y<=floor){
  e.y=floor;e.fall=undefined;e.timer=Math.max(e.timer,.5);
  if(isSalmon(e.kind)||e.kind==='scrapper')squareBlast(e.x,floor+.07,.9,SALMON_INK_OWNER,e.z);
  burst(e.x,floor+.15,false,SALMON_INK);
 }
 e.mesh.position.y=e.y;
}
/** The ledge a monster stands on. */
function enemyDeck(e:Enemy):Block|undefined{
 return square.surfaces[e.deck]?.block;
}
/** Ink from a blast, on every face it can see. */
function squareBlast(x:number,y:number,radius:number,owner:number,z:number){
 const solids=shotBlocks(z);
 for(const block of solids)for(const face of ['top','bottom','left','right'] as const){
  const horizontal=face==='top'||face==='bottom';
  const at=horizontal?T.MathUtils.clamp(x-block.x,0,block.w):T.MathUtils.clamp(y-block.y,0,block.h);
  const point=facePoint(block,face,at);
  const distance=Math.hypot(x-point.x,y-point.y);
  if(distance>=radius||!faceVisibleFrom(block,face,at,x,y,solids))continue;
  const span=Math.sqrt(radius**2-distance**2)*.83;
  square.splat(block,face,at,z,span,span*.78,owner);
  const rim=square.visibleRim(block,point.x-point.nx*.035,point.y-point.ny*.035);
  if(rim!==undefined)runoff.splash(block,face,at,owner,rim+.09);
 }
}
/** Salmonids leave a strip of ink behind them. */
function leaveTrail(e:Enemy,deck:Block,oldX:number,reach:number){
 const at=(oldX+e.x)/2-deck.x,radius=reach+Math.abs(e.x-oldX)/2;
 const bare=deck.ink.top.some((owner,i)=>owner!==SALMON_INK_OWNER&&Math.abs(faceCellCenter(deck,'top',i)-at)<=radius);
 if(!bare)return;
 square.splat(deck,'top',at,e.z,radius,radius,SALMON_INK_OWNER);
 runoff.splash(deck,'top',at,SALMON_INK_OWNER);
}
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

const startButton=el('start') as HTMLButtonElement;
let liveLoad:Promise<void>|undefined;
export let characterReady=false;
function readyToPlay(){
 if(characterReady)return;
 characterReady=true;
 startButton.textContent='ENTER CHROMA WORKS';
 startButton.disabled=false;
}
export let liveStyle=false;
let gameWeapon:CuttleWeapon='blaster';
const gameLookPass=new RenderLookPass();
let appliedGameLook=readGameLook()??presetLook();
let gameLook=presetLook();
const inkSelect=el('inkFinish') as HTMLSelectElement;

const inkKey='splatformer.ink-finish';
const listInks=()=>inkSelect.replaceChildren(...inkChoices().map(name=>new Option(name,name)));
listInks();
try{
 inkSelect.value=savedInkFinish(localStorage.getItem(inkKey));
}catch{}
const runnerColors=savedRunnerColors();
setInkFinish(inkSelect.value,runnerColors);
const showRunnerColors=addColorPanel(el('physics-controls'),runnerColors,
 part=>part==='ink'?playerInk.top:runnerParts.find(p=>p.key===part)!.own,
 ()=>ownStyle(inkSelect.value),
 ()=>{saveRunnerColors(runnerColors);setInkFinish(inkSelect.value,runnerColors);tintPlayerInk();},
 ()=>{saveRunnerColors(runnerColors);selectInkFinish(savedInkFinish(null));toast('LOOK RESET');});
/** Put everything the runner's ink touches in its current colour. */
function tintPlayerInk(){
 refreshInkEffects(playerInk);
 tintInkCoat(coatings[1]!,playerInk.top);
 runoff.tint(playerInk.top);silhouette.recolor(playerInk.top);
 friendlyInkMat.color.set(playerInk.top);
 inkMats[1]!.color.set(playerInk.top).lerp(new T.Color(playerInk.light),.38*inkGlow.value);
 inkStream.setPalette(playerInk);
 retMat.color.set(playerInk.light);
 wakeMats.forEach((material,i)=>material.color.set(i?playerInk.light:playerInk.dark));
 el('ink').style.backgroundColor=playerInk.top;
 el('game').style.setProperty('--runner-ink',playerInk.top);
 deathEffect.recolor(playerInk);
 actors.setColors(playerInk,paintedParts(runnerColors,playerInk.top));
 showRunnerColors();
}
function selectInkFinish(mode:string){
 const previous=inkUniforms.inkFinish.value;
 setInkFinish(mode,runnerColors);tintPlayerInk();
 inkSelect.value=mode;
 const next=inkUniforms.inkFinish.value;
 if((previous<0)!==(next<0)){
  for(const block of paintGroups.keys())drawInk(block);
 }else{
  for(const group of paintGroups.values())for(const coat of group.children){
   if(coat instanceof T.Mesh&&coat.userData.inkCoat)coat.material=activeInkMaterial(coatings[coat.userData.inkCoat]!);
  }
 }
 try{localStorage.setItem(inkKey,inkSelect.value);}catch{}
 inkSelect.blur();
}
inkSelect.onchange=()=>selectInkFinish(inkSelect.value);
// Inks saved or deleted in the Render Lab show up here straight away.
addEventListener('storage',event=>{
 if(event.key!==customInksKey)return;
 const current=inkSelect.value;
 refreshCustomInks();listInks();
 runnerColors.styleInks=savedRunnerColors().styleInks;
 selectInkFinish(savedInkFinish(current));
});
export function cycleInkFinish(){
 const mode=inkSelect.options[(inkSelect.selectedIndex+1)%inkSelect.length].value;
 selectInkFinish(mode);
 toast(mode);
}
function applyGameLook(){
 setInkMatchLook(gameLook);
 actors.setLook(gameLook);
 modelLook.setLook(gameLook,gameLook.wireframe);
 inkGlow.value=gameLook.glow;
 inkMats[1]!.color.set(playerInk.top).lerp(new T.Color(playerInk.light),.38*inkGlow.value);
}
const lookSelect=el('gameLook') as HTMLSelectElement;
for(const [index,look] of renderLooks.entries())lookSelect.add(new Option(look.name,String(index)));
lookSelect.value=String(gameLook.preset);
watchGameLook(look=>{
 appliedGameLook=gameLook=look??presetLook();
 lookSelect.value=String(gameLook.preset);
 applyGameLook();
});
lookSelect.onchange=()=>{
 selectRenderLook(Number(lookSelect.value));
 lookSelect.blur();
};
export function toggleFriendAlias(){
 if(!characterReady)return;
 liveStyle=!liveStyle;
 actors.setLiveStyle(liveStyle);
 el('lookControl').hidden=el('weaponControl').hidden=!liveStyle;
 el('sprite-credit').textContent=liveStyle?'Inkling Girl · supplied rig':'Inkling sprite sheet by FriendAlias · used with artist permission';
 if(game.closeView)resize();
 toast(liveStyle?'Inkling Girl':'FriendAlias 2D');
}
export function cycleRenderLook(){
 if(!liveStyle)return;
 selectRenderLook(nextRenderPreset(gameLook.preset));
}
function selectRenderLook(preset:number){
 lookSelect.value=String(preset);
 gameLook=preset===appliedGameLook.preset?appliedGameLook:presetLook(preset);
 applyGameLook();
 toast(renderLooks[preset].name);
}
const weaponSelect=el('gameWeapon') as HTMLSelectElement;
function setWeapon(weapon:CuttleWeapon){
 gameWeapon=weapon;
 weaponSelect.value=weapon;
 actors.setWeapon(weapon);
}
weaponSelect.onchange=()=>{
 setWeapon(weaponSelect.value==='rifle'?'rifle':'blaster');
 weaponSelect.blur();
};
function loadCharacter(){
 liveLoad??=actors.loadLive().then(()=>actors.loadInkling()).catch(error=>{
  liveLoad=undefined;
  throw error;
 });
 liveLoad.then(()=>{
  liveStyle=true;
  actors.setLiveStyle(true);
  actors.setInklingScale();
  actors.setCharacterAngle(physicsConsole.settings.characterAngle,physicsConsole.settings.squidTilt);
  applyGameLook();
  actors.setWeapon(gameWeapon);
  readyToPlay();
  el('lookControl').hidden=false;
  el('weaponControl').hidden=false;
  el('sprite-credit').hidden=false;
  el('sprite-credit').textContent='Inkling Girl · supplied rig';
 }).catch(error=>{
  console.warn(error);
  startButton.textContent='Retry loading Inkling Girl';
  startButton.disabled=false;
  toast('Could not load Inkling Girl. Try again.');
 });
}

export function exitReady(){
 const guard=exitGoal()?.guard;
 return exitOpen(goals(),{checkpoint:game.checkpoint,gate:!course().gate?'none':courseProps.gateOpen?'open':'locked',
  guardHp:guard===undefined?undefined:game.enemies[guard]?.hp,targetHit:bombObjectives.has(course().puzzles.length-1)});
}
const jumpPadCue=el('jump-pad-cue');
const jumpPadTitle=el('jump-pad-title');
const jumpPadInstruction=el('jump-pad-instruction');

export function jumpPadControl(){
 return inputMode==='touch'?'down on the left stick':inputMode==='gamepad'?'ZL':'Left Shift';
}
function onLaunchPad(goal=exitGoal()){
 return !!p.ground&&goalInPlane(goal)&&Math.abs(p.x-goal.x)<.86&&Math.abs(p.y-goal.y)<.15;
}

function updateJumpPadCue(){
 const goal=exitGoal();
 if(!goal){jumpPadCue.hidden=true;return;}
 screenCue.set(goal.x,goal.y+1.65,goalDepth(goal)).project(camera);
 const x=.5+screenCue.x*.5,y=.5-screenCue.y*.5;
 const offscreen=x<=.025||x>=.975||y<=.12||y>=.88;
 const show=game.active&&!game.launch&&!p.dead&&exitReady();
 jumpPadCue.hidden=!show;
 if(!show)return;
 const charging=game.launchCharge>0;
 const onPad=onLaunchPad(goal);
 jumpPadCue.dataset.offscreen=String(offscreen);
 jumpPadCue.dataset.charging=String(charging);
 jumpPadCue.style.left=`clamp(var(--cue-inset), ${x*100}%, calc(100% - var(--cue-inset)))`;
 jumpPadCue.style.top=`clamp(18%, ${y*100}%, 81%)`;
 jumpPadCue.style.setProperty('--pad-charge',String(game.launchCharge/launchChargeTime));
 jumpPadCue.style.setProperty('--pad-direction',`${Math.atan2(y-.5,x-.5)}rad`);
 const next=nextCampaignCourse(courses,game.courseIndex),title=next<0?'SUPER JUMP TO FINISH':next===BONUS?'SUPER JUMP TO THE BONUS LEVEL':'SUPER JUMP TO NEXT LEVEL';
 const control=jumpPadControl();
 const instruction=charging
  ?`Keep holding ${control} · ${(Math.ceil((launchChargeTime-game.launchCharge)*10)/10).toFixed(1)}s`
  :onPad?`Hold ${control} to launch`
   :offscreen?'Follow the arrow to the jump pad':`Stand on the pad and hold ${control}`;
 if(jumpPadTitle.textContent!==title)jumpPadTitle.textContent=title;
 if(jumpPadInstruction.textContent!==instruction)jumpPadInstruction.textContent=instruction;
}
function startLaunch(){
 const goal=exitGoal();
 game.launch={x:goal.x,y:goal.y,time:0,arriving:false};
 burst(goal.x,goal.y+.18);
 game.checkpoint=course().puzzles.length;
 clearInput();
 clearProjectiles();
 const next=nextCampaignCourse(courses,game.courseIndex);
 toast(game.courseIndex===BONUS?'BONUS LEVEL CLEARED':next<0||next===BONUS?'CAMPAIGN CLEARED':'COURSE CLEARED — SQUID JUMP!');
}
function updateLaunch(dt:number){
 if(!game.launch)return;
 game.launch.time+=dt;
 const offset=launchOffset(game.launch.time,game.launch.arriving);
 p.x=game.launch.x+offset.x;
 p.y=game.launch.y+offset.y;
 p.vx=offset.vx;
 p.vy=offset.vy;
 p.fluid=true;
 p.facing=1;
 p.ground=null;
 p.wall=null;
 const seam=game.launch.arriving?1-game.launch.time/.18:(game.launch.time-launchLegTime+.18)/.18;
 el('launch-veil').style.opacity=String(.92*T.MathUtils.smoothstep(seam,0,1));
 if(game.launch.time<launchLegTime)return;
 const next=nextCampaignCourse(courses,game.courseIndex);
 if(!game.launch.arriving&&next>=0){
  game.courseIndex=next;
  game.checkpoint=0;game.deaths=0;game.elapsed=0;game.launchCharge=0;
  rebuild();
  const {x,y}=square.start;
  game.launch={x,y,time:0,arriving:true};
  setPlayer(player(x-3.4,y+7.6));
  p.fluid=true;
  game.cameraX=p.x+.55;game.cameraY=p.y-.7;
  return;
 }
 if(game.launch.arriving){
  p.fluid=false;
  p.vx=p.vy=0;
  if(game.launch.time<launchLegTime+landingSettleTime)return;
  game.launch=null;
  game.invuln=.6;
  clearInput();
  toast(game.courseIndex===BONUS?'BONUS LEVEL · '+course().name.replace(/^\d+ · /,''):course().name);
  return;
 }
 game.launch=null;
 el('launch-veil').style.opacity='0';
 launchPad?.showTrail(0,0,0,0);
 game.complete=true;
 game.active=false;
 el('overlay').hidden=false;delete el('overlay').dataset.paused;
 el('overlay').querySelector('h1')!.innerHTML=game.courseIndex===BONUS?'BONUS <span>CLEARED</span>':'CAMPAIGN <span>CLEARED</span>';
 el('overlay').querySelector('p')!.textContent=course().name+' · '+game.elapsed.toFixed(1)+' seconds · '+game.deaths+' reconstitutions';
 el('start').textContent='PLAY AGAIN';
}
export function respawn(atSpawner=false){
 game.launchCharge=0;
 const cp=atSpawner||game.checkpoint===0?square.start:goals()[game.checkpoint-1];
 game.squareTurn=0;square.moveTo(goalDepth(cp));rebuild(true);
 deathEffect.stop();
 setPlayer(player(cp.x,cp.y+.02));game.lastHostileOwner=0;game.leftSpawn=false;damageVeil.reset();game.centerAimDirection=null;game.waitForStickNeutral=false;game.pointerAiming=false;game.invuln=1.2;game.cooldown=0;game.muzzleFlash=0;
 for(const e of game.enemies){e.attention=enemyAttention();e.timer=.7;e.warning.visible=false;e.attackTime=0;e.rise=e.exposed=e.stun=e.shieldHits=0;}
 for(const d of game.drains)d.calm();game.turnedDrains=false;
 clearProjectiles();clearInput();game.cameraX=cp.x+6;game.cameraY=cp.y+3.5;
}
function reset(){if(!characterReady)return;game.launch=null;el('launch-veil').style.opacity='0';game.checkpoint=0;game.deaths=0;game.elapsed=0;game.complete=false;rebuild();respawn();game.active=true;el('overlay').hidden=true;toast(course().name);}
export function nextCourse(){
 // The last level leads back to the first.
 game.courseIndex=0;
 reset();
}
mapSelect.addEventListener('change',()=>{game.courseIndex=Number(mapSelect.value);reset();mapSelect.blur();});
export function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;renderer.setSize(w,h,false);damageVeil.resize(w,h);viewH=game.closeView?(liveStyle?8.8:7.6):squareView!=='side'?(17+(liveStyle?8.8:7.6))/2:10.8;viewW=viewH*w/h;sideCamera.left=-viewW/2;sideCamera.right=viewW/2;sideCamera.top=viewH/2;sideCamera.bottom=-viewH/2;sideCamera.updateProjectionMatrix();}
window.addEventListener('resize',resize);
function updateAim(){
 const directional=directionalInput();
 const rollAim=isSquidRolling(p)?p.rollDirection:null;
 if(rollAim===null&&directional){
  if(!directional.aiming){game.waitForStickNeutral=false;game.centerAimDirection=null;}
  else if(!game.waitForStickNeutral)game.centerAimDirection=null;
 }
 if(rollAim!==null||game.centerAimDirection!==null||(!directional&&!game.pointerAiming)){
  const direction=rollAim??game.centerAimDirection??p.facing;
  if(direction!==null){
   aim.set(direction,0);
   target.set(p.x+direction*3.2,p.y+.73,0);return;
  }
 }
 if(directional){
  if(bombInput.held&&directional.aiming){
   game.bombAimDirection??=new T.Vector2();
   game.bombAimDirection.set(directional.aimX,directional.aimY).normalize();
  }
  if(bombInput.held&&game.bombAimDirection)aim.copy(game.bombAimDirection);
  else aim.set(...padAimDirection(directional,p.facing)).normalize();
  target.set(p.x+aim.x*3.2,p.y+.73+aim.y*3.2,0);return;
 }
 const v=pointerRay.set(pointer.x,pointer.y,0).unproject(camera);
 if(camera instanceof T.PerspectiveCamera){
  v.sub(camera.position).normalize();
  const towardPlane=(playDepth()-camera.position.z)*v.z;
  const distance=towardPlane>0?Math.min(24,(playDepth()-camera.position.z)/v.z):24;
  target.copy(camera.position).addScaledVector(v,distance);
 }else{
  const depth=cameraForward.z;
  // Limit the pick distance when the ray grazes the play plane.
  target.copy(v).addScaledVector(cameraForward,(playDepth()-v.z)*depth/Math.max(depth*depth,.04));
 }
 target.z=0;
 aim.set(target.x-p.x,target.y-p.y-.73).normalize();
}
function spawnShot(x:number,y:number,vx:number,vy:number,enemy:boolean,droplet=false,gravity=.7,blast=false,damage=1,z=playDepth()){
 const m=enemy?inkEffect(true,'drop',.43,.25):null;
 if(m){m.position.set(x,y,z);m.rotation.z=Math.atan2(vy,vx);scene.add(m);}
 shots.push({x,y,z,vx,vy,age:0,life:enemy?3:INK_LIFETIME,damage,enemy,droplet,gravity,blast,distance:0,nextDrip:.3,mesh:m});
}
export function protectedBySpawn(){return !p.dead&&(Math.abs(playDepth()-square.start.z)<1.25)&&spawnShield.contains(p.x,p.y+.55);}
function playerMuzzle(facing:number,preparing=false){
 const offset=actors.muzzle(facing,preparing,Math.abs(p.vx)>.3);
 // Bring the outlet under the grip for vertical fire so the 2D shot can hit
 // enemies beneath the Inkling's center, including at low jump heights.
 const down=T.MathUtils.smoothstep(-aim.y,.87,.994);
 return {x:p.x+offset.x*(1-down),y:p.y+Math.max(offset.y,.31*down)};
}
function playerShotDirection(origin:{x:number;y:number}){
 if(directionalInput()||isSquidRolling(p)||game.centerAimDirection!==null||!game.pointerAiming)return aim;
 const direction=new T.Vector2(target.x-origin.x,target.y-origin.y);
 return direction.lengthSq()>.0001?direction.normalize():aim;
}
function updateSquareContacts(withProps=true){
 const props=withProps?courseProps.bodies(square.z):[];
 bs=[...square.blocks(true,p),...props];
 squareShotCandidates=p.ground?[...square.blocks(true,p,false),...props]:bs;
 squareShotTargets.clear();
}
function shotBlocks(z=playDepth()){
 let blocks=squareShotTargets.get(z);
 if(!blocks){
  blocks=square.inkTargets(squareShotCandidates,z);
  squareShotTargets.set(z,blocks);
 }
 return blocks;
}
function paintImpact(hit:NonNullable<ReturnType<typeof hitBlock>>,enemy:boolean,droplet:boolean,damage=1,z=playDepth()){
 if(courseProps.isCrate(hit.b)){
  if(!enemy&&!droplet){
   courseProps.damage(bs,hit.b,damage,hit);
   burst(hit.x,hit.y);
  }
  return;
 }
 const radius=droplet?INK_DRIP_RADIUS:enemy?.65:1.05;
 square.splat(hit.b,hit.face,hit.at,z,radius,radius*.86,enemy?2:1);
 if(!droplet){
  burst(hit.x,hit.y,enemy,friendlyPalette,square.faceDepth(hit.b,z));
  const point=facePoint(hit.b,hit.face,hit.at);
  const rim=square.visibleRim(hit.b,point.x-point.nx*.035,point.y-point.ny*.035);
  if(rim!==undefined)runoff.splash(hit.b,hit.face,hit.at,enemy?2:1,rim+.09);
 }
}
function firePlayer(weapon:(typeof cuttleWeapons)[CuttleWeapon]){
 const facing=combatPose(p.facing,aim.x,aim.y,true).facing;
 const origin=playerMuzzle(facing,true),direction=playerShotDirection(origin);
 const blocked=hitBlock(shotBlocks(),p.x,p.y+.73,origin.x,origin.y);
 if(blocked)paintImpact(blocked,false,false,weapon.damage);
 else spawnShot(origin.x,origin.y,direction.x*weapon.speed,direction.y*weapon.speed,false,false,.7,false,weapon.damage);
}
function fire(x:number,y:number,dx:number,dy:number,enemy=false){
 const speed=enemy?11:INK_SPEED;
 spawnShot(x,y,dx*speed,dy*speed,enemy);
}
function shedInk(s:Shot,nx:number,ny:number){
 // Simulate falling paint coverage without showing individual tiny sprinkles.
 const length=Math.hypot(nx-s.x,ny-s.y);
 const end=s.distance+length;
 while(s.nextDrip<=end&&length>0){
  const t=(s.nextDrip-s.distance)/length;
  spawnShot(s.x+(nx-s.x)*t,s.y+(ny-s.y)*t,s.vx*.035,Math.min(0,s.vy*.15),false,true,.7,false,1,s.z);
  s.nextDrip+=INK_DRIP_SPACING;
 }
 s.distance=end;
}
function burst(x:number,y:number,enemy=false,palette=friendlyPalette,z=playDepth()){for(let i=0;i<8;i++){const sz=.13+rand(i)*.22;const m=inkEffect(enemy,i===0?'hit':'drop',sz,sz,palette);m.position.set(x,y,z+.12);m.rotation.z=rand(i+10)*6.28;scene.add(m);game.particles.push({mesh:m,vx:(rand(i+2)-.5)*5,vy:rand(i+30)*4,life:.3+rand(i+1)*.23});}}
function damage(amount=25,palette:InkPalette=HOSTILE_INK){
 if(protectedBySpawn()){spawnShield.flash(p.x,p.y+.55);return false;}
 if(p.rollArmor>0||p.surgeArmor>0){burst(p.x,p.y+.35);return false;}
 if(game.invuln>0)return false;
 p.health=Math.max(0,p.health-amount);
 damageVeil.hit(palette);
 game.invuln=.85;
 burst(p.x,p.y+.5,false,palette);
 if(p.health<=0)p.dead=true;
 return true;
}
function enemyFlash(x:number,y:number,size=.65){
 const flash=inkEffect(true,'hit',size,size*.75);flash.position.set(x,y,2.45);scene.add(flash);
 game.particles.push({mesh:flash,vx:0,vy:.7,life:.16});
}
function destroyBossGun(e:Enemy,slot:number){
 const stats=enemyStats.boss,offset=enemyMuzzle('boss',stats.width,stats.height,e.direction,slot);
 const x=e.x+offset.x*.82,y=e.mesh.position.y+offset.y;
 enemyFlash(x,y,2.2);burst(x,y,true);
 for(let i=0;i<14;i++){
  const size=.12+rand(i+slot*20)*.21,material=basic(i%3===0?0x302833:i%3===1?0xffb545:0xe56b2e);
  const chunk=mesh(new T.PlaneGeometry(size,size*.58),material,x,y,2.5);
  chunk.rotation.z=rand(i+2)*6.28;scene.add(chunk);
  game.particles.push({mesh:chunk,vx:(rand(i+8)-.5)*9+e.direction*2,vy:2+rand(i+13)*5,life:.4+rand(i+22)*.45});
 }
 toast(slot===0?'UPPER CANNON DESTROYED':'LOWER CANNON DESTROYED');
}
function hurtEnemy(e:Enemy,amount:number){
 // The opening encounter starts when the player leaves the bubble, even if
 // a longer-range weapon can reach the far end of the runway.
 if(e.hp<=0||((e.kind==='smallfry'||e.kind==='goldie')&&!game.leftSpawn))return;
 const maxHp=enemyStats[e.kind].hp,oldHp=e.hp;
 e.hp=Math.max(0,e.hp-amount);e.bar.scale.x=e.hp/maxHp;e.hitTime=.16;
 if(e.kind==='boss'){
  const before=bossCannons(oldHp,maxHp),after=bossCannons(e.hp,maxHp);
  for(let guns=before;guns>after;guns--)destroyBossGun(e,2-guns);
  if(before!==after)e.timer=Math.max(e.timer,.65);
 }
 if(e.hp===0){
  e.warning.visible=false;e.deathTime=.55;e.bar.visible=false;
  burst(e.x,e.y+enemyStats[e.kind].height*.5);
  if(e.kind==='boss'){enemyFlash(e.x,e.y+1.5,4);burst(e.x-1,e.y+1.5);burst(e.x+1,e.y+1.5);}
  const clearedExit=e===game.enemies[exitGoal()?.guard??-1]&&exitReady();
  toast(clearedExit?'GUARDIAN DOWN — LAUNCH PAD READY':enemyStats[e.kind].name.toUpperCase()+' DISABLED');
 }
}
function aimedBomb(){
 const direction=playerShotDirection(playerMuzzle(combatPose(p.facing,aim.x,aim.y,true).facing));
 return launchBomb(p.x,p.y+(p.fluid?.6:1),direction.x,direction.y,physicsConsole.settings,p.vx);
}
function directBombHit(b:Bomb){
 return game.enemies.some(e=>e.hp>0&&(e.kind==='maws'?mawsCanCatchBomb(e,b.x,b.y):
  Math.abs(b.x-e.x)<enemyStats[e.kind].width*.42&&b.y>=e.y-.1&&b.y<e.y+enemyStats[e.kind].height));
}
function throwBomb(){
 const previewed=bombPreview.takeLaunch();
 game.bombAimDirection=null;
 if(p.ink<BOMB_COST){toast('NOT ENOUGH INK');return;}
 const b=previewed??aimedBomb();p.ink-=BOMB_COST;game.bombThrown=true;
 const model=new SplatBombModel(friendlyPalette,modelLook);
 const mesh=model.group;
 model.update(b.x,b.y,b.roll,b.landed,b.fuse,b.onSurface);
 mesh.position.z=drawDepth();
 scene.add(mesh);
 bombs.push({...b,z:playDepth(),mesh,model});
}
function explode(x:number,y:number,hostile=false,z=playDepth()){
 const radius=hostile?2.2:BLAST_RADIUS,owner=hostile?2:1;
 squareBlast(x,y,radius,owner,z);
 const flash=inkEffect(hostile,'hit',hostile?3.8:6,hostile?3.8:6,friendlyPalette);
 flash.position.set(x,y+.35,z+2.5);scene.add(flash);game.particles.push({mesh:flash,vx:0,vy:1,life:.27});
 for(let i=0;i<9;i++){
  const angle=i*Math.PI/4,drop=inkEffect(hostile,'drop',.38+rand(i)*.45,.26+rand(i+7)*.24,friendlyPalette);
  drop.position.set(x,y+.3,z+2.4);drop.rotation.z=angle;scene.add(drop);
  game.particles.push({mesh:drop,vx:Math.cos(angle)*5,vy:Math.sin(angle)*4+2,life:.32+rand(i)*.16});
 }
 if(hostile){if(Math.hypot(p.x-x,p.y+.4-y)<2.2)damage();return;}
 courseProps.blast(bs,x,y,BLAST_RADIUS,z);
 goals().forEach((goal,i)=>{
  if(!goal.ink)return;
  const mark=square.puzzles[i].mark;
  if(mark&&square.view%2&&Math.abs(mark.z-z)>BLAST_RADIUS)return;
  const b=square.surfaces[goal.ink.block].block;
  if(blastReachesDeckMark(b,mark?.at??goal.ink.at,x,y,BLAST_RADIUS,bs))unlockBombMarker(i);
 });
 for(const e of game.enemies)if(e.hp>0){
  const stats=enemyStats[e.kind],distance=Math.hypot(Math.max(0,Math.abs(x-e.x)-stats.width*.32),Math.max(0,Math.abs(y-e.y-stats.height*.5)-stats.height*.36));
  if(e.kind==='maws')continue;
  if(e.kind==='scrapper'&&shieldFaces(e,x))continue;
  const amount=blastDamage(distance,stats.hp,e.kind==='boss');if(amount)hurtEnemy(e,amount);
 }
}
function removeBomb(b:(typeof bombs)[number]){
 if(b.model)b.model.dispose();
 else scene.remove(b.mesh);
}
function updateBombs(dt:number){
 for(let i=bombs.length-1;i>=0;i--){
  const b=bombs[i],expired=advanceBomb(b,shotBlocks(b.z),dt);
  if(b.model)b.model.update(b.x,b.y,b.roll,b.landed,b.fuse,b.onSurface);
  else{
   b.mesh.position.set(b.x,b.y+(b.onSurface?bombSupport(b.roll).height:BOMB_REST_HEIGHT),2.3);
   b.mesh.rotation.z=b.roll;
  }
  b.mesh.position.z=squareView!=='side'?b.z:drawDepth();
  const trap=game.enemies.find(e=>e.kind==='maws'&&e.hp>0&&mawsCanCatchBomb(e,b.x,b.y));
  if(trap)hurtEnemy(trap,trap.hp);
  const direct=!!trap||directBombHit(b);
  if(expired||direct){explode(b.x,b.y,false,b.z);removeBomb(b);bombs.splice(i,1);}
 }
}
function salmonHit(enemy:Enemy,amount:number){
 if(!damage(amount,SALMON_INK))return false;
 p.ground=null;
 p.vx=(Math.sign(p.x-enemy.x)||enemy.direction)*3.6;
 p.vy=Math.max(p.vy,1.9);
 return true;
}

function salmonPlayerDeck(){
 if(p.ground&&!courseProps.isCrate(p.ground))return p.ground;
 // An airborne player still belongs to the highest ledge below their feet.
 // A gap, or a landing on a different ledge, breaks pursuit.
 let deck:Block|null=null;
 for(const b of bs){
  const top=b.y+b.h;
  if(p.x<b.x||p.x>b.x+b.w||top>p.y+.04||courseProps.isCrate(b))continue;
  if(!deck||top>deck.y+deck.h)deck=b;
 }
 return deck;
}

const SCRAPPER_TRAIL=.5;
function updateAmbusher(e:Enemy,dt:number,playerDeck:Block|null){
 const deck=enemyDeck(e);
 if(!deck)return;
 const nearby=playerDeck===deck;
 const margin=e.kind==='scrapper' ? .82 : .15;
 const left=Math.max(deck.x+margin,e.origin-e.patrol.left);
 const right=Math.min(deck.x+deck.w-margin,e.origin+e.patrol.right);
 const dx=p.x-e.x;
 e.moving=false;
 if(e.kind==='maws'){
  e.bar.visible=e.exposed>0;
  if(e.exposed>0){
   e.exposed=Math.max(0,e.exposed-dt);
   e.rise=Math.min(1,(MAWS_EXPOSED-e.exposed)*8,e.exposed*5);
   return;
  }
  if(e.attackTime>0){
   e.attackTime=Math.max(0,e.attackTime-dt);
   if(!e.attackTime){
    e.exposed=MAWS_EXPOSED;e.rise=.01;
    e.timer=MAWS_EXPOSED+.7;
    if(nearby&&inBiteZone(e,p.x,p.y)&&damage(MAWS_BITE_DAMAGE,SALMON_INK)){
     p.ground=null;p.wall=null;
     p.vx=0;p.vy=Math.max(p.vy,MAWS_BITE_LIFT);
    }
   }
   return;
  }
  if(nearby&&Math.abs(dx)<.45&&e.timer<=0){
   e.attackTime=MAWS_WINDUP;
   return;
  }
 }else{
  e.stun=Math.max(0,e.stun-dt);
  if(e.stun>0)return;
 }
 const target=nearby?p.x:undefined;
 const lo=deck.x+margin,hi=deck.x+deck.w-margin;
 if(lo>=hi)return;
 if(target===undefined&&((e.direction>0&&e.x>=right-.02)||(e.direction<0&&e.x<=left+.02)))e.direction*=-1;
 const goal=target===undefined?(e.direction>0?right:left):T.MathUtils.clamp(target,lo,hi);
 const delta=goal-e.x;
 if(Math.abs(delta)>.02)e.direction=Math.sign(delta);
 const contact=e.kind==='scrapper'&&nearby&&Math.abs(dx)<1.17&&dx*e.direction>=0&&p.y<e.y+enemyStats.scrapper.height*.74;
 if(contact){
  if(e.timer<=0&&salmonHit(e,25))e.timer=.9;
  return;
 }
 const speed=target===undefined ? .85 : e.kind==='maws'?3.8:2.45;
 const next=e.x+T.MathUtils.clamp(delta,-speed*dt,speed*dt);
 if(!hitBlock(bs,e.x,e.y+.25,next+e.direction*margin,e.y+.25)){
  const oldX=e.x;
  e.moving=Math.abs(next-oldX)>.001;
  e.x=next;e.mesh.position.x=next;
  // A Maws swims under the surface, so only the Scrapper paints.
  if(e.moving&&e.kind==='scrapper')leaveTrail(e,deck,oldX,SCRAPPER_TRAIL);
 }else if(target===undefined)e.direction*=-1;
}

function updateEnemies(dt:number){
 const playerDeck=p.dead||protectedBySpawn()?null:salmonPlayerDeck();
 for(const e of game.enemies){
  if(e.hp<=0)continue;
  if(e.fall!==undefined){e.hitTime=Math.max(0,e.hitTime-dt);fallEnemy(e,dt);continue;}
  const stats=enemyStats[e.kind];
  const outside=spawnShield.enemyBoundary(e.x,e.y+Math.min(stats.height*.5,.7),stats.width*.45);
  if(outside!==e.x){
   const next=e.x+Math.sign(outside-e.x)*Math.min(Math.abs(outside-e.x),dt*13);
   if(!hitBlock(bs,e.x,e.y+.2,next,e.y+.2)){
    e.x=next;e.mesh.position.x=next;e.direction=Math.sign(outside-spawnShield.x);
    e.moving=true;e.attackTime=0;e.timer=Math.max(e.timer,.15);
    spawnShield.flash(e.x,e.y+.3);
    continue;
   }
  }
  if(e.kind==='maws'||e.kind==='scrapper'){
   e.hitTime=Math.max(0,e.hitTime-dt);e.timer-=dt;
   updateAmbusher(e,dt,playerDeck);
   continue;
  }
  const wasAttacking=e.attackTime;
  e.timer-=dt;e.attackTime=Math.max(0,e.attackTime-dt);e.hitTime=Math.max(0,e.hitTime-dt);
  const oldX=e.x;
  if(isSalmon(e.kind)){
   const spec=salmonStats[e.kind];
   const deck=enemyDeck(e);
   const margin=stats.width*.38;
   const lo=deck?deck.x+margin:e.origin,hi=deck?deck.x+deck.w-margin:e.origin;
   const patrolLeft=Math.min(e.origin,Math.max(lo,e.origin-e.patrol.left));
   const patrolRight=Math.max(e.origin,Math.min(hi,e.origin+e.patrol.right));
   const smallfry=e.kind==='smallfry'||e.kind==='goldie';
   const nearby=!!deck&&playerDeck===deck;
   const dx=p.x-e.x;
   const touching=nearby&&Math.abs(dx)<spec.reach&&p.y>=e.y-.1&&p.y<e.y+stats.height;
   if(smallfry&&touching&&e.timer<=0&&salmonHit(e,spec.damage)){
    e.timer=spec.recovery;
    e.attackTime=spec.windup;
   }
   if(!smallfry&&wasAttacking>.14&&e.attackTime<=.14){
    const strikeX=e.x+e.direction*spec.reach*.66;
    squareBlast(strikeX,e.y+.07,spec.reach*.78,SALMON_INK_OWNER,e.z);
    burst(strikeX,e.y+.15,false,SALMON_INK);
    if(nearby&&Math.abs(p.x-strikeX)<spec.reach*.85&&Math.abs(p.y-e.y)<.85)salmonHit(e,spec.damage);
   }
   if(!e.attackTime&&lo<hi){
    if(!nearby){
     if(e.x<=patrolLeft+.02)e.direction=1;
     else if(e.x>=patrolRight-.02)e.direction=-1;
    }
    const approach=nearby&&smallfry?(Math.sign(e.x-p.x)||-e.direction)*.54:0;
    const goal=nearby?T.MathUtils.clamp(p.x+approach,lo,hi):e.direction===1?patrolRight:patrolLeft;
    const delta=goal-e.x;
    if(Math.abs(delta)>.015)e.direction=Math.sign(delta);
    const inReach=nearby&&!smallfry&&Math.abs(dx)<=spec.reach&&Math.abs(p.y-e.y)<.95;
    if(inReach&&e.timer<=0){
     e.attackTime=spec.windup;
     e.timer=spec.recovery;
    }else{
     // A Chum shuffles back into swing range during its recovery.
     const move=inReach?(Math.abs(delta)<spec.reach*.85?-e.direction*spec.pace*dt:0)
      :Math.sign(delta)*Math.min(Math.abs(delta),(nearby?spec.speed:spec.pace)*dt);
     const next=T.MathUtils.clamp(e.x+move,lo,hi);
     const direction=Math.sign(next-e.x);
     const height=e.y+stats.height*.35;
     const blocked=direction&&hitBlock(bs,e.x,height,next+direction*margin,height);
     if(blocked){
      if(!nearby)e.direction=-e.direction;
     }else e.x=next;
     e.mesh.position.x=e.x;
    }
   }
   e.moving=Math.abs(e.x-oldX)>.12*dt;
   if(e.moving&&deck)leaveTrail(e,deck,oldX,spec.trail);
   continue;
  }
  const target=enemyTarget(e.attention,e.x,e.y,p,dt,stats.range);
  if(e.patrol.left||e.patrol.right){
   const wave=Math.sin(game.elapsed*(e.kind==='boss'?.65:1.3)+e.origin);
   e.x=e.origin+wave*(wave<0?e.patrol.left:e.patrol.right);
   e.mesh.position.x=e.x;
  }
  e.speed=dt>0?(e.x-oldX)/dt:0;
  e.moving=Math.abs(e.speed)>.12;
  e.mesh.position.y=e.y+(e.kind==='drone'||e.kind==='lobber'?Math.sin(game.elapsed*3+e.x)*.12:0);
  e.warning.visible=false;
  if(!target){if(e.moving)e.direction=e.x<oldX?-1:1;continue;}
  const dx=target.x-e.x;
  e.direction=dx<0?-1:1;
  const guns=e.kind==='boss'?bossCannons(e.hp,stats.hp):0;
  const slot=e.kind==='boss'?(guns===2?e.attackCount%2:guns===1?1:2):0;
  const origin=enemyMuzzle(e.kind,stats.width,stats.height,e.direction,slot);
  const x=e.x+origin.x,y=e.mesh.position.y+origin.y;
  const aimX=target.x-x,aimY=target.y-y,d=Math.hypot(aimX,aimY)||1,angle=Math.atan2(aimY,aimX);
  e.aimAngle=Math.atan2(aimY,Math.abs(aimX));
  if(e.kind==='sentry'&&e.timer<.65&&e.timer>0){
   e.warning.visible=true;
   const pos=e.warning.geometry.attributes.position;pos.setXYZ(0,origin.x,origin.y,0);pos.setXYZ(1,target.x-e.x,target.y-e.mesh.position.y,0);pos.needsUpdate=true;e.warning.geometry.computeBoundingSphere();
  }
  if(e.timer>0)continue;
  e.attackTime=.24;e.attackSlot=slot;e.attackCount++;
  enemyFlash(x,y,e.kind==='boss'?1.1:.55);
  if(e.kind==='lobber'||(e.kind==='boss'&&slot===1)){
   const time=Math.max(.75,Math.min(1.5,Math.abs(aimX)/8));
   spawnShot(x,y,aimX/time,aimY/time+7*time,true,false,14,true);
   e.timer=e.kind==='boss'?(guns===2?1.35:1.75):2.45;
  }else if(e.kind==='sentry'){
   spawnShot(x,y,aimX/d*24,aimY/d*24,true,false,0);e.timer=2.3;
  }else{
   const spread=e.kind==='boss'?(slot===2?[-.36,-.18,0,.18,.36]:[-.25,0,.25]):e.kind==='rival'?[-.075,.075]:[0];
   for(const offset of spread)fire(x,y,Math.cos(angle+offset),Math.sin(angle+offset),true);
   e.timer=e.kind==='boss'?(slot===2?1.5:1.05):e.kind==='rival'?1.15:1.45;
  }
 }
}
function animateEnemies(dt:number){
 for(const d of game.drains)d.draw(game.elapsed,flatSide()?square.foregroundDepth-.1:d.z);
 for(const e of game.enemies){
  // Seen flat, monsters draw in front of the scenery, as everything collides in 2D.
  e.mesh.position.z=flatSide()?square.foregroundDepth:e.z;
  if(e.hp<=0){e.deathTime=Math.max(0,e.deathTime-dt);if(e.deathTime<=0){e.mesh.visible=false;continue;}}
  e.visual.update({speed:e.moving&&e.speed!==undefined?e.speed*e.direction:undefined,cameraYaw:cameraOrbit,rise:e.rise,stunned:e.stun>0,time:game.elapsed+e.origin*.13,moving:e.moving,aim:e.aimAngle,direction:e.direction,attackTime:e.attackTime,attackSlot:e.attackSlot,hitTime:e.hitTime,hp:e.hp,deathTime:e.deathTime});
 }
}
/** Move every shot, and settle what it hits. */
function updateShots(dt:number){
 for(let i=shots.length-1;i>=0;i--){
 const s=shots[i];
 const next=s.enemy?{x:s.x+s.vx*dt,y:s.y+s.vy*dt}:advanceInk(s,dt,s.droplet);
 const nx=next.x,ny=next.y;
 s.life-=dt;
 if(s.enemy)s.vy-=dt*(s.gravity??.7);
 let kill=s.life<=0;const hit=hitBlock(shotBlocks(s.z),s.x,s.y,nx,ny);
 const shield=s.enemy&&!s.deflected?spawnShield.intercept(s.x,s.y,nx,ny):null;
 if(!kill&&shield&&(!hit||shield.t<=hit.t)){
  spawnShield.flash(shield.x,shield.y);
  const speed=s.vx*shield.normal.x+s.vy*shield.normal.y;
  s.vx=(s.vx-2*speed*shield.normal.x)*.53;
  s.vy=(s.vy-2*speed*shield.normal.y)*.53;
  s.x=shield.x;s.y=shield.y;s.deflected=true;s.blast=false;s.life=.19;
  continue;
 }
 if(hit){
  if(s.blast)explode(hit.x,hit.y,true,s.z);
  else if(!s.deflected)paintImpact(hit,s.enemy,s.droplet,s.damage,s.z);
  kill=true;
 }
 if(!kill){if(s.enemy&&!s.deflected&&enemyBulletHits(p,nx,ny)){if(s.blast)explode(nx,ny,true,s.z);else damage();kill=true;}else if(!s.enemy&&!s.droplet){for(const e of game.enemies){if(e.hp<=0||Math.abs(nx-e.x)>=enemyStats[e.kind].width*.45||ny<e.y||ny>=e.y+enemyStats[e.kind].height)continue;
 if(e.kind==='maws'&&e.rise<.35)continue;
 if(e.kind==='scrapper'&&shieldFaces(e,s.x)){
  enemyFlash(nx,ny,.45);
  if(!e.stun&&(e.shieldHits+=s.damage)>=5){
   e.stun=SCRAPPER_STUN;e.shieldHits=0;
   toast('SCRAPPER STUNNED — HIT THE BACK');
  }
 }else{
  hurtEnemy(e,e.kind==='maws'?s.damage*.35:s.damage);
  burst(nx,ny);
 }
 kill=true;break;}}}
 if(kill){if(s.mesh){scene.remove(s.mesh);s.mesh.geometry.dispose();(s.mesh.material as T.Material).dispose();}shots.splice(i,1);}
 else{if(!s.enemy&&!s.droplet)shedInk(s,nx,ny);s.x=nx;s.y=ny;if(s.mesh){s.mesh.position.set(nx,ny,s.z);s.mesh.rotation.z=Math.atan2(s.vy,s.vx);}}}
}
function updateParticles(dt:number){
 for(let i=game.particles.length-1;i>=0;i--){const s=game.particles[i];s.life-=dt;s.vy-=11*dt;s.mesh.position.x+=s.vx*dt;s.mesh.position.y+=s.vy*dt;s.mesh.rotation.z+=dt*3;s.mesh.scale.multiplyScalar(.985);if(s.life<=0){scene.remove(s.mesh);s.mesh.geometry.dispose();(s.mesh.material as T.Material).dispose();game.particles.splice(i,1);}}
}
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
export function toggle(){if(game.launch||!characterReady)return;if(game.complete){nextCourse();return}game.active=!game.active;el('overlay').hidden=game.active;if(!game.active){el('overlay').dataset.paused='true';el('overlay').querySelector('h1')!.innerHTML='LAB <span>PAUSED</span>';el('overlay').querySelector('p')!.textContent='Take a breath. Your progress is preserved.';el('start').textContent='RESUME LAB';}clearInput();}
startButton.addEventListener('click',()=>{
 if(!characterReady){
  startButton.disabled=true;
  startButton.textContent='Loading Inkling Girl…';
  loadCharacter();
  return;
 }
 if(game.complete){nextCourse();return}game.active=true;el('overlay').hidden=true;});
el('pause').onclick=toggle;
el('reset').onclick=reset;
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
const reticle=new T.Group();
const retMat=new T.MeshBasicMaterial({color:FRIENDLY_INK.light,transparent:true,opacity:.75,depthTest:false});
reticle.add(mesh(new T.RingGeometry(.12,.155,24),retMat),cube(retMat,0,0,0,.045,.045,.01));
reticle.position.z=2;
scene.add(reticle);
const wake=new T.Group();
scene.add(wake);
const wakeMats=[new T.MeshBasicMaterial({color:FRIENDLY_INK.dark,transparent:true,opacity:.85,depthWrite:false,side:T.DoubleSide}),new T.MeshBasicMaterial({color:FRIENDLY_INK.light,transparent:true,opacity:.8,depthWrite:false,side:T.DoubleSide})];
for(let i=0;i<4;i++){const ring=new T.Mesh(new T.RingGeometry(.26,.32,36),wakeMats[i%2]);ring.position.x=-(i*.29);ring.scale.set(1+i*.25,.27,1);wake.add(ring);}

function updateWake(now:number,peeking:boolean){
 const sub=!peeking&&!p.dead&&!p.charge&&p.surgeCrest===null&&submerged(p);wake.visible=sub;
 if(!sub)return;
 actors.fluid.visible=false;
 const w=p.wall&&!p.ground?p.wall:null;const d=p.facing;
 wake.position.set(p.x,p.y+.07,drawDepth());wake.rotation.z=w?(w.face==='left'?Math.PI/2:-Math.PI/2):0;
 if(w){wake.position.x=w.face==='left'?w.b.x-.12:w.b.x+w.b.w+.12;wake.position.y=p.y+.35;}
 wake.scale.x=w?1:d;
 for(let i=0;i<wake.children.length;i++){const m=wake.children[i];const pulse=(now*.0025+i*.25)%1;m.scale.set(.6+pulse*.75,.15+pulse*.13,1);m.position.x=-i*.22-pulse*.12;}
}
const speedFX=new T.Group();
scene.add(speedFX);
const streaks=Array.from({length:7},(_,i)=>{const m=inkEffect(false,'speed',.9,.13);speedFX.add(m);return m;});
const rollShield=protectionBubble(modelLook);
scene.add(rollShield.mesh);
function kineticFX(dt:number,now:number){
 const velocity=Math.hypot(p.vx,p.vy);game.surgeFlash=Math.max(0,game.surgeFlash-dt*2.5);
 speedFX.visible=game.active&&(velocity>7||p.charge>.15||game.surgeFlash>0);
 speedFX.position.set(p.x,p.y+(p.fluid?.27:.65),drawDepth());
 speedFX.rotation.z=Math.atan2(p.vy,p.vx||p.facing);
 for(let i=0;i<streaks.length;i++){
  const m=streaks[i],t=(now*.0017+i*.161)%1;
  if(p.rollTime>0){
   const phase=Math.min(1,(1-p.rollTime/p.rollDuration)/.8)*Math.PI*2-i*.95;
   const radius=.22+t*.24;
   m.position.set(-.24-t*1.7,Math.sin(phase)*radius,Math.cos(phase)*.18);
   m.rotation.z=Math.atan2(Math.cos(phase)*radius,-1.7);
   m.scale.x=.75+t*.75;
   (m.material as T.MeshBasicMaterial).opacity=(1-t)*(.45+.5*(.5+Math.cos(phase)*.5));
  }else{
   m.position.set(-.24-t*1.7,(i%2?1:-1)*(.13+rand(i)*.55),0);
   m.rotation.z=0;m.scale.x=.6+t*1.6;
   (m.material as T.MeshBasicMaterial).opacity=(1-t)*Math.min(1,velocity/13+.15);
  }
 }
 const protection=Math.max(p.rollArmor/ROLL_ARMOR,p.surgeArmor/SURGE_ARMOR);
 rollShield.mesh.visible=!p.dead&&protection>0;
 rollShield.mesh.position.set(p.x,p.y+.34,drawDepth());
 rollShield.mesh.scale.setScalar(.49*(1+(1-protection)*.35));
 rollShield.level.value=.35+.65*protection;
 rollShield.flicker.value=game.surgeFlash*.32;
}
function distanceToLanding(){
 if(p.ground||p.vy>=0||(!liveStyle&&!p.fluid))return undefined;
 // Look down the short portion of the path the character can cover before bracing.
 const lead=p.x+p.vx*.09;
 let nearest=Infinity;
 for(const block of bs){
  const distance=p.y-(block.y+block.h);
  if(distance<0||lead+HALF<=block.x+.015||lead-HALF>=block.x+block.w-.015)continue;
  nearest=Math.min(nearest,distance);
 }
 return nearest;
}
let last=performance.now(),acc=0,hudTick=0,cameraOrbit=0;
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
