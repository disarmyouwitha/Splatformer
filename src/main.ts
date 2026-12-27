import {placeOrbitCamera} from './orbit-camera';
import {SupportSilhouette} from './support-silhouette';
import {SquareInkRender} from './square-ink';
import {SquareCourse,quarterTurn} from './square-course';
import {drainsInSight,patrolInView,roomSpot,turnLock,turnSpot,type RoomSpot,type TurnLock} from './square-actors';
import {SewerDrain} from './sewer-drain';
import {signatureInks} from './ink-material';
import {createControlsHud} from './controls-hud';
import {ShoulderCamera} from './shoulder-camera';
import {DEFAULT_PHYSICS} from './physics-tuning';
import {TravelCamera} from './travel-camera';
import {setInkMatchLook} from './ink-match-look';
import {InkRunoff} from './ink-runoff';
import {faceInk,inkCoating,inkCoatMaterials,activeInkMaterial,tintInkCoat,platformDepth} from './ink-coating';
import {inkFinishes,inkUniforms,savedInkFinish,setInkFinish,styleInk,type InkFinish} from './ink-finish';
import {SpawnShield,protectionBubble} from './spawn-shield';
import {RaivoSpawn} from './raivo-spawn';
import {ChamberBackdrop,areaTheme,terrainMaterials,paintedFace,inkEffect,inkEffectMap,refreshInkEffects,droneArt} from './chamber-art';
import {enemyAttention,enemyTarget,enemyBulletHits,submerged,healInFriendlyInk,damageInHostileInk,type EnemyAttention} from './enemy';
import {InkStream} from './ink-stream';
import {advanceInk,INK_SPEED,INK_LIFETIME,INK_DRIP_SPACING,INK_DRIP_RADIUS,type InkFlight} from './ink-flight';
/// <reference types="vite/client" />
import * as T from 'three';
import {avatar,mesh,cube} from './actors';
import {player,step,groundInkOwner,advanceWallCoat,faceExposed,facePoint,faceVisibleFrom,paint,hitBlock,isSquidRolling,CELL,HALF,ROLL_ARMOR,SURGE_ARMOR,hostileInkContact,hostileInkOwner,isHostileInk,sample,friendlyWallContact,type Block,type Face,type State,faceCellCenter} from './physics';
import './style.css';
import {DamageVeil} from './damage-fx';
import {FRIENDLY_INK,HOSTILE_INK,SALMON_INK,SALMON_INK_OWNER,playerInk,type InkPalette} from './ink-palette';
import {BombPreview} from './bomb-preview';
import {CourseProps} from './course-props';
import {CourseLaunchPad,launchChargeTime,launchLegTime,landingSettleTime,launchOffset} from './course-launch';
import {SplatBombModel} from './splat-bomb-model';
import {cuttleWeapons,type CuttleWeapon} from './cuttle-weapons';
import {createPhysicsConsole} from './physics-console';
import {addColorPanel,paintedParts,runnerParts,savedRunnerColors,saveRunnerColors} from './runner-colors';
import {createTouchControls} from './touch-controls';
import {PadTracker,preferredGamepad,isSwitch2ProRaw,EMPTY_PAD,padAimDirection,type PadInput} from './gamepad';
import {JumpInput,MouseChord,combatPose,keyboardMovement} from './input';
import {basic} from './art';
import {connectSwitch2,type Switch2Usb} from './switch2-usb';
import {courseBlocks,nextCampaignCourse,patrolLimits,roomSource,type EnemyKind,type PatrolLimits} from './maps';
import {playableCourses} from './world';
import {BOMB_REST_HEIGHT,bombSupport} from './bomb-shape';
import {advanceBomb,blastDamage,launchBomb,paintBlast,blastReachesDeckMark,BOMB_MARK_HALF_WIDTH,BOMB_COST,BLAST_RADIUS,type Bomb} from './bomb';
import {enemyMaterial,enemyStats} from './combat-art';
import {goldenEgg,hasEnemyModel} from './enemy-model';
import {MAWS_WINDUP,MAWS_EXPOSED,MAWS_BITE_DAMAGE,MAWS_BITE_LIFT,mawsCanCatchBomb,SCRAPPER_STUN,inBiteZone,shielded as shieldFaces} from './enemy-tactics';
import {isSalmon,salmonStats} from './salmon-enemy';
import {createEnemyVisual} from './enemy-visual';
import {bossCannons,enemyMuzzle} from './enemy-motion';
import {nextRenderPreset,presetLook,readGameLook,renderLooks,watchGameLook} from './render-looks';
import {ModelLook} from './model-look';
import {RenderLookPass} from './render-look-pass';
const courses=await playableCourses();
const el=(id:string)=>document.getElementById(id)!;
const canvas=el('view') as HTMLCanvasElement;
const deathEffect=new RaivoSpawn(canvas);
el('ink').style.backgroundColor=FRIENDLY_INK.top;el('bosshealth').style.backgroundColor=HOSTILE_INK.top;
const bombNotch=el('bomb-ink-notch');bombNotch.style.left=BOMB_COST+'%';bombNotch.setAttribute('aria-label','Bomb requires '+BOMB_COST+'% ink');
const damageVeil=new DamageVeil(el('damage-veil') as HTMLCanvasElement);
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,stencil:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
const modelLook=new ModelLook();
const scene=new T.Scene();
const silhouette=new SupportSilhouette();scene.add(silhouette.group);
const squareInk=new SquareInkRender();scene.add(squareInk.group,squareInk.rims);scene.background=new T.Color(0x293d50);
const runoff=new InkRunoff(scene);
const sideCamera=new T.OrthographicCamera(-14,14,8,-8,.1,140);
const overviewCamera=new T.OrthographicCamera(-14,14,8,-8,.1,140);
const roomBounds=new T.Box3(),roomCenter=new T.Vector3();
const shoulderCamera=new ShoulderCamera(),pointerRay=new T.Vector3();
let camera:T.OrthographicCamera|T.PerspectiveCamera=sideCamera;
const cameraForward=new T.Vector3(0,0,-1),screenCue=new T.Vector3();
let viewW=28,viewH=16,closeView=false;
const ambient=new T.HemisphereLight(0xd7ecff,0x405074,2.3);scene.add(ambient);const key=new T.DirectionalLight(0xffe4bd,3.2);key.position.set(-9,15,12);scene.add(key);const rim=new T.DirectionalLight(0x70ebff,2.3);rim.position.set(5,6,-9);scene.add(rim);
const world=new T.Group();scene.add(world);const bg=new T.Group();scene.add(bg);
function batch(g:T.Group){
 const sets=new Map<string,T.Mesh[]>();for(const child of [...g.children]){if(!(child instanceof T.Mesh)||Array.isArray(child.material))continue;const k=child.geometry.uuid+child.material.uuid;const a=sets.get(k)||[];a.push(child);sets.set(k,a);}
 for(const a of sets.values()){if(a.length<2)continue;const inst=new T.InstancedMesh(a[0].geometry,a[0].material,a.length);a.forEach((m,i)=>{m.updateMatrix();inst.setMatrixAt(i,m.matrix);g.remove(m);});inst.computeBoundingSphere();g.add(inst);}
}
const teal=basic(0x17d8b9),trim=basic(0x2e253e),side=basic(0x464052),dark=basic(0x30263c),stripe=basic(0xf4d05a);
const friendlyPalette:InkPalette=playerInk;
const friendlyInkMat=new T.MeshBasicMaterial({color:FRIENDLY_INK.top,toneMapped:false}),hostileInkMat=new T.MeshBasicMaterial({color:HOSTILE_INK.top,toneMapped:false});
const salmonInkMat=new T.MeshBasicMaterial({color:SALMON_INK.top,toneMapped:false});
const inkMats=[null,...[friendlyInkMat,hostileInkMat,salmonInkMat].map(m=>styleInk(m.clone()))];
const coatings=[null,...[FRIENDLY_INK,HOSTILE_INK,SALMON_INK].map((palette,i)=>inkCoatMaterials(palette.top,i===0))];
const rand=(i:number)=>{const x=Math.sin(i*437.37+14.7)*43758.5453;return x-Math.floor(x)};
const chamber=new ChamberBackdrop();bg.add(chamber.root);
const surveyWater=new T.Mesh(new T.PlaneGeometry(260,260),new T.ShaderMaterial({
 vertexShader:`varying vec2 deck;void main(){deck=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec2 deck;void main(){
  float bands=.5+.5*sin(deck.x*.62+deck.y*.32+sin(deck.y*.55)*.8);
  float ripples=pow(.5+.5*sin(deck.y*2.35+deck.x*1.4+sin(deck.x*.74)),18.);
  float light=max(0.,1.-length(deck)*.022);
  gl_FragColor=vec4(vec3(.075,.16,.21)+light*.04+bands*.017+ripples*.023,1.);
 }`
}));
surveyWater.rotation.x=-Math.PI/2;surveyWater.visible=false;scene.add(surveyWater);
const floorHaz=cube(basic(0x142837),48,-5.3,-1,130,.4,10);scene.add(floorHaz);
const hazard=new T.Group();scene.add(hazard);
for(let i=0;i<48;i++){const x=i*2.7-12;const s=cube(stripe,x,-5.04,3,.95,.025,.36);s.rotation.y=.45;hazard.add(s);}batch(hazard);
let bs:Block[]=[],p:State=player(),paintGroups=new Map<Block,T.Group>(),actors=avatar(true);
let square:SquareCourse|undefined;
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
 square?.setSingleView(levelPivot());
 updateSquareContacts();
 try{localStorage.setItem(pivotKey,pivotSelect.value);}catch{}
 pivotSelect.blur();
};
type SquareView='side'|'top'|'angle';
let squareView:SquareView='side';
function setSquareView(view:SquareView){
 squareView=view;
 resize();
 for(const key of ['side','top','angle'])el('square-'+key).setAttribute('aria-pressed',String(view===key));
 if(view==='side'){cameraX=p.x;cameraY=p.y+2.25;}
}
const lockToggle=el('square-turn-lock') as HTMLInputElement;
const lockKey='splatformer.four-corners.turn-lock';
try{lockToggle.checked=localStorage.getItem(lockKey)!=='0';}catch{}
const squareTurnSeconds=.24,centerSeconds=.14,refusedTurnSeconds=.45;
let refusedTurn=0,refusedTurnDir=0;
let viewLock:TurnLock,lockLinger=0,unlockedFor=0;
/** Whether monsters are holding this view, judged by what the side view shows. */
function findTurnLock():TurnLock{
 if(!square||!lockToggle.checked||launch)return undefined;
 const living=enemies.filter(e=>e.hp>0).map(e=>({x:e.x,y:e.y,z:e.z,...enemyStats[e.kind]}));
 // A drain that is opening counts as the monsters it is about to drop.
 for(const d of drains)if(d.opening)living.push({x:d.x,y:d.spawn.y,z:d.z,...enemyStats[d.spawn.kind]});
 const {here,width,height}=sideSight();
 return turnLock(living,here,{x:square.z,y:p.y+2.25,width,height});
}
/** What the side view shows. */
function sideSight(){
 const height=closeView?(liveStyle?8.8:7.6):10.8,width=height*viewW/viewH;
 const wholeRoom=squareView==='side'&&levelPivot();
 const here=wholeRoom?{x:roomFraming.x,y:roomFraming.y,width:overviewCamera.right-overviewCamera.left,height:overviewCamera.top-overviewCamera.bottom}:
  {x:cameraX,y:cameraY,width,height};
 return {here,width,height};
}
function updateTurnLock(dt:number){
 refusedTurn=Math.max(0,refusedTurn-dt);
 // Hold on briefly, so a monster pacing at the edge does not flicker the lock.
 const found=findTurnLock(),was=viewLock;
 if(found){viewLock=found;lockLinger=.35;}
 // Falling away from monsters does not count as beating them.
 else if(!square||!lockToggle.checked||((p.ground||p.wall)&&!p.dead&&(lockLinger-=dt)<=0))viewLock=undefined;
 unlockedFor=viewLock||!square||!lockToggle.checked?0:was?1.3:Math.max(0,unlockedFor-dt);
 const badge=el('turn-lock');
 badge.hidden=!active||!!launch||(!viewLock&&!unlockedFor);
 badge.dataset.state=viewLock??'open';
 badge.dataset.refused=String(refusedTurn>0);
 const title=viewLock?'VIEW LOCKED':'VIEW UNLOCKED';
 if(el('turn-lock-title').textContent!==title)el('turn-lock-title').textContent=title;
 const reason=viewLock==='here'?'Beat the monsters on screen to turn':viewLock?'Monsters are waiting around the corner':'Free to turn';
 if(el('turn-lock-reason').textContent!==reason)el('turn-lock-reason').textContent=reason;
 for(const id of ['square-left','square-right'])el(id).setAttribute('aria-disabled',String(!!viewLock));
}
let centerFrom:{x:number;z:number}|undefined;
let squareTurn=0,squareTurnDir=0;
const playDepth=()=>square?.z??0;
const flatSide=()=>!!square&&squareView==='side'&&squareTurn===0;
const drawDepth=()=>flatSide()?square!.foregroundDepth+.26:playDepth();
function playerDepth(){
 if(!flatSide())return playDepth();
 const support=p.ground??p.wall?.b;
 const surface=square!.surfaces.find(s=>s.block===support);
 // Only a projected jump across a depth gap needs a visual depth change.
 return surface?square!.faceDepth(surface.block,playDepth()):playDepth();
}
function goalInPlane(goal:{x:number;y:number;z?:number}){
 if(!square)return true;
 return !!p.ground&&square.goalOnSupport(p.ground,{...goal,z:goal.z??0});
}
let group=new T.Group();scene.add(group);scene.add(actors.group);
type Enemy={z:number;deck:number;home:RoomSpot;range:PatrolLimits;kind:EnemyKind;x:number;y:number;origin:number;patrol:PatrolLimits;hp:number;mesh:T.Group;visual:ReturnType<typeof createEnemyVisual>;timer:number;attention:EnemyAttention;warning:T.Line;bar:T.Mesh;direction:number;aimAngle:number;attackTime:number;attackSlot:number;attackCount:number;hitTime:number;deathTime:number;moving:boolean;speed?:number;rise:number;exposed:number;stun:number;shieldHits:number;fall?:number};
type Shot=InkFlight&{z:number;life:number;damage:number;enemy:boolean;droplet:boolean;gravity?:number;blast?:boolean;deflected?:boolean;distance:number;nextDrip:number;mesh:T.Mesh|null};
let enemies:Enemy[]=[];let drains:SewerDrain[]=[],turnedDrains=false;let shots:Shot[]=[];
let bombs:(Bomb&{z:number;mesh:T.Object3D;model?:SplatBombModel})[]=[];
const bombPreview=new BombPreview();
bombPreview.group.position.z=-3.3;scene.add(bombPreview.group);
const selectedMap=Number(new URLSearchParams(location.search).get('map')??0);
let courseIndex=Number.isInteger(selectedMap)&&selectedMap>=0&&selectedMap<courses.length?selectedMap:0;const course=()=>courses[courseIndex];
const bombObjectives=new Set<number>();
let courseProps:CourseProps;
let launchPad:CourseLaunchPad|undefined,spawnPad:CourseLaunchPad|undefined;
let spawnShield:SpawnShield;
let launch:{x:number;y:number;time:number;arriving:boolean}|null=null;
let launchCharge=0;
const goals=()=>square?.puzzles??course().puzzles;
const exitGoal=()=>goals().at(-1)!;
const goalDepth=(goal:{x:number;y:number;z?:number})=>goal.z??0;
const bombMarkers=new Map<number,{material:T.MeshBasicMaterial;ring:T.Mesh;locked:T.Sprite;unlocked:T.Sprite}>();
const mapSelect=el('mapSelect') as HTMLSelectElement;
mapSelect.replaceChildren(...courses.map((level,i)=>new Option(level.name.replace(/^\d+ · /,''),String(i))));
const inkGlow={value:0};
const inkStream=new InkStream(inkGlow);scene.add(inkStream.mesh);
let particles:{mesh:T.Mesh,vx:number,vy:number,life:number}[]=[];
let elapsed=0,active=false,complete=false,invuln=0,cooldown=0,muzzleFlash=0,checkpoint=0,deaths=0,keys=new Set<string>();
let lastHostileOwner=0;
let leftSpawn=false;
const jumpInput=new JumpInput(),shiftJumpInput=new JumpInput(),bombInput=new JumpInput(),mouseChord=new MouseChord();
let bombAimDirection:T.Vector2|null=null;
const firing=()=>!bombInput.held&&(mouseChord.firing(performance.now())||pad.fire||(keys.has('Enter')||keys.has('NumpadEnter'))||(inputMode==='touch'&&touchControls.fire));
const travelCamera=new TravelCamera();
function clearInput(){travelCamera.clearReversal();touchControls.clear();bombInput.cancel();bombPreview.cancel();bombAimDirection=null;keys.clear();mouseChord.clear();jumpInput.cancel();shiftJumpInput.cancel();p.charge=0;p.rollInput.reverseTime=0;p.rollInput.wallJumpTime=0;}
const padTracker=new PadTracker();let pad:PadInput={...EMPTY_PAD},inputMode:'keyboard'|'gamepad'|'touch'=matchMedia('(pointer: coarse)').matches?'touch':'keyboard',padConnected=false,padId='',padMapping='';
let centerAimDirection:-1|1|null=null,waitForStickNeutral=false,pointerAiming=false;
let pointer=new T.Vector2(.65,0),aim=new T.Vector2(1,0),target=new T.Vector3(),cameraX=8,cameraY=3;
const touchControls=createTouchControls({
 activate:()=>{inputMode='touch';if(!isSquidRolling(p))centerAimDirection=null;},
 canAct:()=>active,
 onWall:()=>p.fluid&&!p.ground&&friendlyWallContact(p),
 jump:held=>jumpInput.set('touch',held),
 cancelJump:()=>{jumpInput.cancel('touch');p.charge=0;},
 bomb:held=>bombInput.set('touch',held),
 cancelBomb:()=>{bombInput.cancel('touch');bombPreview.cancel();bombAimDirection=null;}
});
document.getElementById('game')!.addEventListener('pointerdown',e=>{
 if(e.pointerType==='touch'){inputMode='touch';touchControls.setVisible(active);}
});
function directionalInput(){return inputMode==='gamepad'?pad:inputMode==='touch'?touchControls:null;}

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
 if(!square)return;
 for(const paintGroup of paintGroups.values()){
  const across=Math.abs(paintGroup.userData.verticalOnly?Math.sin(cameraOrbit):Math.cos(cameraOrbit));
  const open=squareView==='side'?T.MathUtils.smoothstep(across,.1,.6):1;
  for(const coat of paintGroup.children)if(coat.userData.upright){coat.visible=open>0;coat.scale.z=Math.max(.001,open);}
 }
}
function drawInk(b:Block){
 const g=paintGroups.get(b)!;
 clearPaint(g);
 const faces:Face[]=g.userData.verticalOnly?['left','right']:['top','bottom','left','right'];
 const rounded=inkUniforms.inkFinish.value>=0;
 const ink=square?.authoredInk(b)??b.ink;
 for(const f of faces){const a=ink[f],trailCells=square?undefined:b.trail?.[f];let i=0;while(i<a.length){if(!a[i]){i++;continue}const trail=!!trailCells?.has(i);let j=i+1;while(j<a.length&&a[j]===a[i]&&trail===!!trailCells?.has(j))j++;const mat=inkMats[a[i]]!,start=i*CELL,len=Math.min((j-i)*CELL,(f==='top'||f==='bottom'?b.w:b.h)-start),mid=start+len/2;
 if(rounded||square){
  const horizontal=f==='top'||f==='bottom';
  const x=horizontal?b.x+mid:f==='left'?b.x:b.x+b.w;
  const y=horizontal?(f==='top'?b.y+b.h:b.y):b.y+mid;
  const material=rounded?activeInkMaterial(coatings[a[i]]!):mat;
  const coat=square?faceInk(len,g.userData.depth,f,x,y,material,trail)
   :inkCoating(len,f,x,y,(horizontal?x:y)-len/2,material,trail);
  coat.userData.inkCoat=a[i];coat.userData.upright=!horizontal;
  g.add(coat);
 }else if(f==='top'||f==='bottom'){const y=f==='top'?b.y+b.h+.045:b.y-.045;g.add(cube(mat,b.x+mid,y,0,len,.10,platformDepth));}
 else {const x=f==='left'?b.x-.045:b.x+b.w+.045;g.add(cube(mat,x,b.y+mid,0,.10,len,trail?platformDepth*.22:platformDepth));}
 i=j;}}batch(g);
 if(square||rounded||g.userData.verticalOnly||!faces.some(face=>b.ink[face].some(Boolean)))return;
 const front=new T.Mesh(new T.PlaneGeometry(b.w,b.h),paintedFace(b,CELL,friendlyPalette,inkGlow));front.position.set(b.x+b.w/2,b.y+b.h/2,1.61);front.userData.inkFront=true;g.add(front);
}
const squarePanels=new Map<Block,{materials:T.MeshBasicMaterial[];colors:T.Color[];slab:T.Mesh;edges:T.Group}>();
// A room copied from an original level wears that level's scenery.
const lookAlike=()=>square?roomSource(courseIndex)?.source??-1:-1;
const courseTheme=()=>square&&lookAlike()<0?'spillway' as const:areaTheme(square?lookAlike():courseIndex);
function makeBlock(b:Block,index:number,z=0,depth=platformDepth,glass=false){
 if(course().platforms[index][4]==='invisible')return;
 if(glass){
  const geometry=new T.BoxGeometry(b.w,b.h,depth);
  const color=course().platforms[index][8]?.color;
  const material=new T.MeshBasicMaterial({color:color??0x6ddeef,transparent:true,opacity:.22,depthWrite:false});
  const slab=mesh(geometry,material,b.x+b.w/2,b.y+b.h/2,z);
  const edges=new T.LineSegments(new T.EdgesGeometry(geometry),new T.LineBasicMaterial({
   color:color??0xa1efff,transparent:true,opacity:.8,depthWrite:false
  }));
  slab.add(edges);
  slab.userData.glassEdges=edges;
  slab.userData.terrainMaterials=[material];
  group.add(slab);
  return;
 }
 // The room's hidden floor comes first, so borrowed textures count from the platform after it.
 const panels=terrainMaterials(lookAlike()<0?index:index-1,b.w,b.h,depth,!b.paintable,square&&lookAlike()>=0?courseTheme():areaTheme(courseIndex),course().platforms[index][8]);
 // Only opaque terrain can reveal a hidden character or ledge.
 if(square)for(const material of panels.unique){
  material.stencilWrite=true;
  material.stencilRef=1;
  material.stencilZPass=T.ReplaceStencilOp;
 }
 const slab=new T.Mesh(new T.BoxGeometry(b.w,b.h,depth),panels.faces);
 slab.position.set(b.x+b.w/2,b.y+b.h/2,z);
 slab.userData.terrainMaterials=panels.unique;
 group.add(slab);
 const edging=[
  cube(trim,b.x+b.w/2,b.y+b.h-.035,z+depth/2+.03,b.w,.075,.16),
  cube(trim,b.x+b.w/2,b.y+.035,z+depth/2+.03,b.w,.075,.16)];
 if(square){
  const edges=new T.Group();
  edges.add(...edging);
  group.add(edges);
  squarePanels.set(b,{slab,edges,materials:panels.unique,colors:panels.unique.map(material=>material.color.clone())});
 }else group.add(...edging);
 const paintGroup=new T.Group();
 paintGroup.position.z=z;paintGroup.userData.depth=depth;
 if(!square)paintGroup.scale.z=depth/platformDepth;
 paintGroups.set(b,paintGroup);group.add(paintGroup);drawInk(b);
}
const droneMat=droneArt();
function makeEnemy(spawn:ReturnType<typeof course>['enemies'][number]):Enemy{
 const {y,kind}=spawn,stats=enemyStats[kind],e=new T.Group();
 const spot=square?roomSpot(course(),spawn):{deck:-1,x:spawn.x,z:0},{x}=spot,range=patrolLimits(spawn);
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
 else if(index===checkpoint)toast('TARGET SECURED — REACH THE BEACON');
}
function clearProjectiles(){
 for(const s of shots)if(s.mesh)scene.remove(s.mesh);shots=[];
 for(const b of bombs)removeBomb(b);bombs=[];
}
function rebuild(turning=false){
 if(!turning){
  square=course().square?new SquareCourse(course()):undefined;
  squareTurn=refusedTurn=lockLinger=unlockedFor=0;viewLock=undefined;
  if(square){
   square.z=square.start.z;
   square.setSingleView(levelPivot());
   setSquareView('side');
  }
  resize();
 }
 el('square-views').hidden=!square;
 el('tuning-cameraOrbit').closest('fieldset')!.hidden=!!square;
 hazard.visible=floorHaz.visible=!square||lookAlike()>=0;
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
 if(square){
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
   if(i===0||glass||course().platforms[i][8]?.layer||course().platforms[i][4]==='invisible')continue;
   const paintGroup=new T.Group();
   paintGroup.userData.verticalOnly=true;
   paintGroup.position.z=z;
   paintGroup.userData.depth=depth;
   perpendicular.add(paintGroup);
   paintGroups.set(block,paintGroup);
   drawInk(block);
  }
 }else{
  bs=courseBlocks(course());
  bs.forEach((block,index)=>makeBlock(block,index));
 }
 if(turning)courseProps.reattach(group,square?.view);else courseProps=new CourseProps(course(),bs,group,modelLook);
 updateSquareContacts();
 const start=square?.start??course().start;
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
   const b=square?square.surfaces[stage.ink.block].block:bs[stage.ink.block];
   const mark=square?.puzzles[i].mark;
   bombMarker(i,b.x+(mark?.at??stage.ink.at),b.y+b.h,mark?.z);
   if(bombObjectives.has(i))showBombSecured(i);
  }
 });
 for(const {x,y} of course().eggs??[]){
  const egg=goldenEgg(modelLook);
  const spot=square?roomSpot(course(),{x,y}):{x,z:0},seen=quarterTurn(spot.x,spot.z,square?.view??0);
  egg.position.set(seen.x,y,seen.z);
  group.add(egg);
 }
 if(turning)for(const e of enemies)group.add(e.mesh);else enemies=course().enemies.map(makeEnemy);
 if(!turning){for(const d of drains)d.dispose();drains=square?(course().drains??[]).map(d=>new SewerDrain(course(),d,modelLook)):[];turnedDrains=false;}
 for(const d of drains){d.turnTo(square!.view);group.add(d.group);}
 batch(group);clearProjectiles();
 for(const s of particles)scene.remove(s.mesh);particles=[];
 mapSelect.value=String(courseIndex);
 (el('editor-link') as HTMLAnchorElement).href='/level-editor.html?map='+courseIndex;
 if(square)el('square-heading').textContent=['South','East','North','West'][square.view]+' view';
}
/** The monster keeps its place in the room while the view goes round it. */
function turnEnemy(e:Enemy,dir:-1|1){
 ({x:e.x,z:e.z}=turnSpot(e,dir));
 e.home=turnSpot(e.home,dir);e.origin=e.home.x;
 e.patrol=patrolInView(e.range,square!.view);
 e.attackTime=0;e.warning.visible=false;e.mesh.position.x=e.x;
}
const mostDrains=3,fallGravity=26;
/** Once a turn has settled, the nearest drains on screen open. Each works once until the level restarts. */
function updateDrains(dt:number){
 if(!square)return;
 if(turnedDrains){
  turnedDrains=false;
  if(!p.dead)for(const d of drainsInSight(drains.filter(d=>d.waiting),sideSight().here,{x:p.x,y:p.y,z:square.z}).slice(0,mostDrains))d.start();
 }
 for(const d of drains){
  const next=d.advance(dt);
  if(next!==undefined)dropEnemy(d,next);
 }
}
function dropEnemy(d:SewerDrain,index:number){
 const {kind,y}=d.spawn,deck=square!.surfaces[d.deck].block,side=(index%2?-1:1)*Math.ceil(index/2)*.8;
 const margin=Math.min(deck.w/2,enemyStats[kind].width*.45);
 const x=T.MathUtils.clamp(d.x+side,deck.x+margin,deck.x+deck.w-margin);
 const e=makeEnemy({kind,x:0,y});
 const range=patrolLimits({kind,x,y});
 Object.assign(e,{x,z:d.z,deck:d.deck,home:{x,z:d.z},origin:x,range,patrol:patrolInView(range,square!.view),fall:0,direction:Math.sign(p.x-x)||1});
 e.y=Math.max(y,d.mouth-enemyStats[kind].height*.6);
 e.mesh.position.set(x,e.y,0);
 enemies.push(e);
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
function enemyDeck(e:Enemy){
 if(square)return square.surfaces[e.deck]?.block;
 return bs.find(b=>Math.abs(b.y+b.h-e.y)<.04&&e.origin>=b.x&&e.origin<=b.x+b.w&&!courseProps.isCrate(b));
}
/** Four Corners ink from a blast, on every face it can see. */
function squareBlast(x:number,y:number,radius:number,owner:number,z:number){
 const solids=shotBlocks(z);
 for(const block of solids)for(const face of ['top','bottom','left','right'] as const){
  const horizontal=face==='top'||face==='bottom';
  const at=horizontal?T.MathUtils.clamp(x-block.x,0,block.w):T.MathUtils.clamp(y-block.y,0,block.h);
  const point=facePoint(block,face,at);
  const distance=Math.hypot(x-point.x,y-point.y);
  if(distance>=radius||!faceVisibleFrom(block,face,at,x,y,solids))continue;
  const span=Math.sqrt(radius**2-distance**2)*.83;
  square!.splat(block,face,at,z,span,span*.78,owner);
  const rim=square!.visibleRim(block,point.x-point.nx*.035,point.y-point.ny*.035);
  if(rim!==undefined)runoff.splash(block,face,at,owner,rim+.09);
 }
}
/** Salmonids leave a strip of ink behind them. */
function leaveTrail(e:Enemy,deck:Block,oldX:number,reach:number){
 const at=(oldX+e.x)/2-deck.x,radius=reach+Math.abs(e.x-oldX)/2;
 if(square){squareTrail(e,deck,at,radius);return;}
 const before=deck.ink.top.join('');
 paint(deck,'top',at,radius,SALMON_INK_OWNER,bs);
 if(before===deck.ink.top.join(''))return;
 drawInk(deck);runoff.splash(deck,'top',e.x-deck.x,SALMON_INK_OWNER);
}
function squareTrail(e:Enemy,deck:Block,at:number,radius:number){
 const bare=deck.ink.top.some((owner,i)=>owner!==SALMON_INK_OWNER&&Math.abs(faceCellCenter(deck,'top',i)-at)<=radius);
 if(!bare)return;
 square!.splat(deck,'top',at,e.z,radius,radius,SALMON_INK_OWNER);
 runoff.splash(deck,'top',at,SALMON_INK_OWNER);
}
function rotateSquare(dir:-1|1){
 if(!square||!active||launch||p.dead||squareTurn>0)return;
 if(viewLock||findTurnLock()){
  if(!refusedTurn){refusedTurn=refusedTurnSeconds;refusedTurnDir=dir;}
  return;
 }
 const before={x:p.x,z:square.z};
 square.rotate(p,dir);
 for(const e of enemies)turnEnemy(e,dir);
 turnedDrains=true;
 centerFrom=quarterTurn(before.x,before.z,dir);
 const center=Math.hypot(centerFrom.x-p.x,centerFrom.z-square.z)>.01;
 squareTurnDir=dir;squareTurn=squareTurnSeconds+(center?centerSeconds:0);
 rebuild(true);
 cameraX=p.x;
 centerAimDirection=p.facing;
 const side=['South','East','North','West'][square.view];
 el('square-heading').textContent=side+' view';
}
function toast(s:string){el('toast').textContent=s;el('toast').style.opacity='1';clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>el('toast').style.opacity='0',1900);}let toastTimer=0;
const physicsConsole=createPhysicsConsole(toast);

const startButton=el('start') as HTMLButtonElement;
let liveLoad:Promise<void>|undefined;
let characterReady=false;
function readyToPlay(){
 if(characterReady)return;
 characterReady=true;
 startButton.textContent='ENTER CHROMA WORKS';
 startButton.disabled=false;
}
let liveStyle=false,gameWeapon:CuttleWeapon='blaster';
const gameLookPass=new RenderLookPass();
let appliedGameLook=readGameLook()??presetLook();
let gameLook=presetLook();
const inkSelect=el('inkFinish') as HTMLSelectElement;

const inkKey='splatformer.ink-finish';
for(const finish of inkFinishes)inkSelect.add(new Option(finish,finish));
try{
 inkSelect.value=savedInkFinish(localStorage.getItem(inkKey));
}catch{}
const runnerColors=savedRunnerColors();
setInkFinish(inkSelect.value as InkFinish,runnerColors.ink);
const showRunnerColors=addColorPanel(el('physics-controls'),runnerColors,
 part=>part==='ink'?playerInk.top:runnerParts.find(p=>p.key===part)!.own,
 ()=>inkSelect.value!=='Glitter'&&!!signatureInks[inkSelect.value as InkFinish],
 ()=>{saveRunnerColors(runnerColors);setInkFinish(inkSelect.value as InkFinish,runnerColors.ink);tintPlayerInk();},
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
function selectInkFinish(mode:InkFinish){
 const previous=inkUniforms.inkFinish.value;
 setInkFinish(mode,runnerColors.ink);tintPlayerInk();
 inkSelect.value=mode;
 const next=inkUniforms.inkFinish.value;
 if((previous<0)!==(next<0)){
  for(const block of paintGroups.keys())drawInk(block);
 }else if((previous===1)!==(next===1)){
  for(const group of paintGroups.values())for(const coat of group.children){
   if(coat instanceof T.Mesh&&coat.userData.inkCoat)coat.material=activeInkMaterial(coatings[coat.userData.inkCoat]!);
  }
 }
 try{localStorage.setItem(inkKey,inkSelect.value);}catch{}
 inkSelect.blur();
}
inkSelect.onchange=()=>selectInkFinish(inkSelect.value as InkFinish);
function cycleInkFinish(){
 const mode=inkFinishes[(inkSelect.selectedIndex+1)%inkFinishes.length];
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
function toggleFriendAlias(){
 if(!characterReady)return;
 liveStyle=!liveStyle;
 actors.setLiveStyle(liveStyle);
 el('lookControl').hidden=el('weaponControl').hidden=!liveStyle;
 el('sprite-credit').textContent=liveStyle?'Inkling Girl · supplied rig':'Inkling sprite sheet by FriendAlias · used with artist permission';
 if(closeView)resize();
 toast(liveStyle?'Inkling Girl':'FriendAlias 2D');
}
function cycleRenderLook(){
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
let bombThrown=false;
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

function exitReady(){
 const goal=exitGoal();
 return !!goal&&(!square||checkpoint>=goals().length-1)
  &&(!course().gate||courseProps.gateOpen)
  &&(goal.guard===undefined||enemies[goal.guard]?.hp===0)
  &&(!goal.ink||bombObjectives.has(course().puzzles.length-1));
}
const jumpPadCue=el('jump-pad-cue');
const jumpPadTitle=el('jump-pad-title');
const jumpPadInstruction=el('jump-pad-instruction');

function jumpPadControl(){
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
 const show=active&&!launch&&!p.dead&&exitReady()&&(!offscreen||checkpoint>=course().puzzles.length-1);
 jumpPadCue.hidden=!show;
 if(!show)return;
 const charging=launchCharge>0;
 const onPad=onLaunchPad(goal);
 jumpPadCue.dataset.offscreen=String(offscreen);
 jumpPadCue.dataset.charging=String(charging);
 jumpPadCue.style.left=`clamp(var(--cue-inset), ${x*100}%, calc(100% - var(--cue-inset)))`;
 jumpPadCue.style.top=`clamp(18%, ${y*100}%, 81%)`;
 jumpPadCue.style.setProperty('--pad-charge',String(launchCharge/launchChargeTime));
 jumpPadCue.style.setProperty('--pad-direction',`${Math.atan2(y-.5,x-.5)}rad`);
 const title=nextCampaignCourse(courses,courseIndex)<0?'SUPER JUMP TO FINISH':'SUPER JUMP TO NEXT LEVEL';
 const control=jumpPadControl();
 const instruction=charging
  ?`Keep holding ${control} · ${(Math.ceil((launchChargeTime-launchCharge)*10)/10).toFixed(1)}s`
  :onPad?`Hold ${control} to launch`
   :offscreen?'Follow the arrow to the jump pad':`Stand on the pad and hold ${control}`;
 if(jumpPadTitle.textContent!==title)jumpPadTitle.textContent=title;
 if(jumpPadInstruction.textContent!==instruction)jumpPadInstruction.textContent=instruction;
}
function startLaunch(){
 const goal=exitGoal();
 launch={x:goal.x,y:goal.y,time:0,arriving:false};
 burst(goal.x,goal.y+.18);
 checkpoint=course().puzzles.length;
 clearInput();
 clearProjectiles();
 toast(square?'LAB CLEARED':nextCampaignCourse(courses,courseIndex)<0?'CAMPAIGN CLEARED':'COURSE CLEARED — SQUID JUMP!');
}
function updateLaunch(dt:number){
 if(!launch)return;
 launch.time+=dt;
 const offset=launchOffset(launch.time,launch.arriving);
 p.x=launch.x+offset.x;
 p.y=launch.y+offset.y;
 p.vx=offset.vx;
 p.vy=offset.vy;
 p.fluid=true;
 p.facing=1;
 p.ground=null;
 p.wall=null;
 const seam=launch.arriving?1-launch.time/.18:(launch.time-launchLegTime+.18)/.18;
 el('launch-veil').style.opacity=String(.92*T.MathUtils.smoothstep(seam,0,1));
 if(launch.time<launchLegTime)return;
 const next=nextCampaignCourse(courses,courseIndex);
 if(!launch.arriving&&next>=0){
  courseIndex=next;
  const {x,y}=course().start;
  launch={x,y,time:0,arriving:true};
  checkpoint=0;deaths=0;elapsed=0;launchCharge=0;
  rebuild();
  p=player(x-3.4,y+7.6);
  p.fluid=true;
  cameraX=p.x+.55;cameraY=p.y-.7;
  return;
 }
 if(launch.arriving){
  p.fluid=false;
  p.vx=p.vy=0;
  if(launch.time<launchLegTime+landingSettleTime)return;
  launch=null;
  invuln=.6;
  clearInput();
  toast(course().name);
  return;
 }
 launch=null;
 el('launch-veil').style.opacity='0';
 launchPad?.showTrail(0,0,0,0);
 complete=true;
 active=false;
 el('overlay').hidden=false;delete el('overlay').dataset.paused;
 el('overlay').querySelector('h1')!.innerHTML=square?'LAB <span>CLEARED</span>':'CAMPAIGN <span>CLEARED</span>';
 el('overlay').querySelector('p')!.textContent=course().name+' · '+elapsed.toFixed(1)+' seconds · '+deaths+' reconstitutions';
 el('start').textContent='PLAY AGAIN';
}
function respawn(atSpawner=false){
 launchCharge=0;
 const cp=atSpawner||checkpoint===0?(square?.start??course().start):goals()[checkpoint-1];
 if(square){squareTurn=0;square.moveTo(goalDepth(cp));rebuild(true);}
 deathEffect.stop();
 p=player(cp.x,cp.y+.02);lastHostileOwner=0;leftSpawn=false;damageVeil.reset();centerAimDirection=null;waitForStickNeutral=false;pointerAiming=false;invuln=1.2;cooldown=0;muzzleFlash=0;
 for(const e of enemies){e.attention=enemyAttention();e.timer=.7;e.warning.visible=false;e.attackTime=0;e.rise=e.exposed=e.stun=e.shieldHits=0;}
 for(const d of drains)d.calm();turnedDrains=false;
 clearProjectiles();clearInput();cameraX=cp.x+6;cameraY=cp.y+3.5;
}
function reset(){if(!characterReady)return;launch=null;el('launch-veil').style.opacity='0';checkpoint=0;deaths=0;elapsed=0;complete=false;rebuild();respawn();active=true;el('overlay').hidden=true;toast(course().name);}
function nextCourse(){
 if(!square){const next=nextCampaignCourse(courses,courseIndex);courseIndex=next<0?courses.findIndex(course=>!course.square):next;}
 reset();
}
mapSelect.addEventListener('change',()=>{courseIndex=Number(mapSelect.value);reset();mapSelect.blur();});
function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;renderer.setSize(w,h,false);damageVeil.resize(w,h);viewH=closeView?(liveStyle?8.8:7.6):square&&squareView!=='side'?(17+(liveStyle?8.8:7.6))/2:10.8;viewW=viewH*w/h;sideCamera.left=-viewW/2;sideCamera.right=viewW/2;sideCamera.top=viewH/2;sideCamera.bottom=-viewH/2;sideCamera.updateProjectionMatrix();}
window.addEventListener('resize',resize);resize();rebuild();respawn();
function updateAim(){
 const directional=directionalInput();
 const rollAim=isSquidRolling(p)?p.rollDirection:null;
 if(rollAim===null&&directional){
  if(!directional.aiming){waitForStickNeutral=false;centerAimDirection=null;}
  else if(!waitForStickNeutral)centerAimDirection=null;
 }
 if(rollAim!==null||centerAimDirection!==null||(!directional&&!pointerAiming)){
  const direction=rollAim??centerAimDirection??p.facing;
  if(direction!==null){
   aim.set(direction,0);
   target.set(p.x+direction*3.2,p.y+.73,0);return;
  }
 }
 if(directional){
  if(bombInput.held&&directional.aiming){
   bombAimDirection??=new T.Vector2();
   bombAimDirection.set(directional.aimX,directional.aimY).normalize();
  }
  if(bombInput.held&&bombAimDirection)aim.copy(bombAimDirection);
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
function protectedBySpawn(){return !p.dead&&(!square||Math.abs(playDepth()-square.start.z)<1.25)&&spawnShield.contains(p.x,p.y+.55);}
function playerMuzzle(facing:number,preparing=false){
 const offset=actors.muzzle(facing,preparing,Math.abs(p.vx)>.3);
 // Bring the outlet under the grip for vertical fire so the 2D shot can hit
 // enemies beneath the Inkling's center, including at low jump heights.
 const down=T.MathUtils.smoothstep(-aim.y,.87,.994);
 return {x:p.x+offset.x*(1-down),y:p.y+Math.max(offset.y,.31*down)};
}
function playerShotDirection(origin:{x:number;y:number}){
 if(directionalInput()||isSquidRolling(p)||centerAimDirection!==null||!pointerAiming)return aim;
 const direction=new T.Vector2(target.x-origin.x,target.y-origin.y);
 return direction.lengthSq()>.0001?direction.normalize():aim;
}
function updateSquareContacts(withProps=true){
 if(!square)return;
 const props=withProps?courseProps.bodies(square.z):[];
 bs=[...square.blocks(true,p),...props];
 squareShotCandidates=p.ground?[...square.blocks(true,p,false),...props]:bs;
 squareShotTargets.clear();
}
function shotBlocks(z=playDepth()){
 if(!square)return bs;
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
 if(square){
  const radius=droplet?INK_DRIP_RADIUS:enemy?.65:1.05;
  square.splat(hit.b,hit.face,hit.at,z,radius,radius*.86,enemy?2:1);
 }else{
  const radius=enemy?.65:droplet?INK_DRIP_RADIUS:1.05;
  if(paint(hit.b,hit.face,hit.at,radius,enemy?2:1,bs))drawInk(hit.b);
 }
 if(!droplet){
  burst(hit.x,hit.y,enemy,friendlyPalette,square?.faceDepth(hit.b,z)??z);
  const point=facePoint(hit.b,hit.face,hit.at);
  const rim=square?.visibleRim(hit.b,point.x-point.nx*.035,point.y-point.ny*.035);
  if(!square||rim!==undefined)runoff.splash(hit.b,hit.face,hit.at,enemy?2:1,rim===undefined?undefined:rim+.09);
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
function burst(x:number,y:number,enemy=false,palette=friendlyPalette,z=playDepth()){for(let i=0;i<8;i++){const sz=.13+rand(i)*.22;const m=inkEffect(enemy,i===0?'hit':'drop',sz,sz,palette);m.position.set(x,y,z+(square?.12:2.3));m.rotation.z=rand(i+10)*6.28;scene.add(m);particles.push({mesh:m,vx:(rand(i+2)-.5)*5,vy:rand(i+30)*4,life:.3+rand(i+1)*.23});}}
function damage(amount=25,palette:InkPalette=HOSTILE_INK){
 if(protectedBySpawn()){spawnShield.flash(p.x,p.y+.55);return false;}
 if(p.rollArmor>0||p.surgeArmor>0){burst(p.x,p.y+.35);return false;}
 if(invuln>0)return false;
 p.health=Math.max(0,p.health-amount);
 damageVeil.hit(palette);
 invuln=.85;
 burst(p.x,p.y+.5,false,palette);
 if(p.health<=0)p.dead=true;
 return true;
}
function enemyFlash(x:number,y:number,size=.65){
 const flash=inkEffect(true,'hit',size,size*.75);flash.position.set(x,y,2.45);scene.add(flash);
 particles.push({mesh:flash,vx:0,vy:.7,life:.16});
}
function destroyBossGun(e:Enemy,slot:number){
 const stats=enemyStats.boss,offset=enemyMuzzle('boss',stats.width,stats.height,e.direction,slot);
 const x=e.x+offset.x*.82,y=e.mesh.position.y+offset.y;
 enemyFlash(x,y,2.2);burst(x,y,true);
 for(let i=0;i<14;i++){
  const size=.12+rand(i+slot*20)*.21,material=basic(i%3===0?0x302833:i%3===1?0xffb545:0xe56b2e);
  const chunk=mesh(new T.PlaneGeometry(size,size*.58),material,x,y,2.5);
  chunk.rotation.z=rand(i+2)*6.28;scene.add(chunk);
  particles.push({mesh:chunk,vx:(rand(i+8)-.5)*9+e.direction*2,vy:2+rand(i+13)*5,life:.4+rand(i+22)*.45});
 }
 toast(slot===0?'UPPER CANNON DESTROYED':'LOWER CANNON DESTROYED');
}
function hurtEnemy(e:Enemy,amount:number){
 // The opening encounter starts when the player leaves the bubble, even if
 // a longer-range weapon can reach the far end of the runway.
 if(e.hp<=0||((e.kind==='smallfry'||e.kind==='goldie')&&!leftSpawn))return;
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
  const clearedExit=e===enemies[exitGoal()?.guard??-1]&&exitReady();
  toast(clearedExit?'GUARDIAN DOWN — LAUNCH PAD READY':enemyStats[e.kind].name.toUpperCase()+' DISABLED');
 }
}
function aimedBomb(){
 const direction=playerShotDirection(playerMuzzle(combatPose(p.facing,aim.x,aim.y,true).facing));
 return launchBomb(p.x,p.y+(p.fluid?.6:1),direction.x,direction.y,physicsConsole.settings,p.vx);
}
function directBombHit(b:Bomb){
 return enemies.some(e=>e.hp>0&&(e.kind==='maws'?mawsCanCatchBomb(e,b.x,b.y):
  Math.abs(b.x-e.x)<enemyStats[e.kind].width*.42&&b.y>=e.y-.1&&b.y<e.y+enemyStats[e.kind].height));
}
function throwBomb(){
 const previewed=bombPreview.takeLaunch();
 bombAimDirection=null;
 if(p.ink<BOMB_COST){toast('NOT ENOUGH INK');return;}
 const b=previewed??aimedBomb();p.ink-=BOMB_COST;bombThrown=true;
 const model=new SplatBombModel(friendlyPalette,modelLook);
 const mesh=model.group;
 model.update(b.x,b.y,b.roll,b.landed,b.fuse,b.onSurface);
 mesh.position.z=drawDepth();
 scene.add(mesh);
 bombs.push({...b,z:playDepth(),mesh,model});
}
function explode(x:number,y:number,hostile=false,z=playDepth()){
 const radius=hostile?2.2:BLAST_RADIUS,owner=hostile?2:1;
 if(square)squareBlast(x,y,radius,owner,z);
 else for(const block of paintBlast(bs,x,y,radius,owner)){
  drawInk(block);
  const top=T.MathUtils.clamp(x-block.x,0,block.w);
  const side=T.MathUtils.clamp(y-block.y,0,block.h);
  if(Math.hypot(x-block.x-top,y-block.y-block.h)<radius)runoff.splash(block,'top',top,owner);
  if(Math.hypot(x-block.x,y-block.y-side)<radius)runoff.splash(block,'left',side,owner);
  if(Math.hypot(x-block.x-block.w,y-block.y-side)<radius)runoff.splash(block,'right',side,owner);
 }
 const flash=inkEffect(hostile,'hit',hostile?3.8:6,hostile?3.8:6,friendlyPalette);
 flash.position.set(x,y+.35,z+2.5);scene.add(flash);particles.push({mesh:flash,vx:0,vy:1,life:.27});
 for(let i=0;i<9;i++){
  const angle=i*Math.PI/4,drop=inkEffect(hostile,'drop',.38+rand(i)*.45,.26+rand(i+7)*.24,friendlyPalette);
  drop.position.set(x,y+.3,z+2.4);drop.rotation.z=angle;scene.add(drop);
  particles.push({mesh:drop,vx:Math.cos(angle)*5,vy:Math.sin(angle)*4+2,life:.32+rand(i)*.16});
 }
 if(hostile){if(Math.hypot(p.x-x,p.y+.4-y)<2.2)damage();return;}
 courseProps.blast(bs,x,y,BLAST_RADIUS,z);
 goals().forEach((goal,i)=>{
  if(!goal.ink)return;
  const mark=square?.puzzles[i].mark;
  if(mark&&square!.view%2&&Math.abs(mark.z-z)>BLAST_RADIUS)return;
const b=square?square.surfaces[goal.ink.block].block:bs[goal.ink.block];
  if(blastReachesDeckMark(b,mark?.at??goal.ink.at,x,y,BLAST_RADIUS,bs))unlockBombMarker(i);
 });
 for(const e of enemies)if(e.hp>0){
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
  const b=bombs[i],expired=advanceBomb(b,square?shotBlocks(b.z):bs,dt);
  if(b.model)b.model.update(b.x,b.y,b.roll,b.landed,b.fuse,b.onSurface);
  else{
   b.mesh.position.set(b.x,b.y+(b.onSurface?bombSupport(b.roll).height:BOMB_REST_HEIGHT),2.3);
   b.mesh.rotation.z=b.roll;
  }
  b.mesh.position.z=square&&squareView!=='side'?b.z:drawDepth();
  const trap=enemies.find(e=>e.kind==='maws'&&e.hp>0&&mawsCanCatchBomb(e,b.x,b.y));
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
 for(const e of enemies){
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
    if(square)squareBlast(strikeX,e.y+.07,spec.reach*.78,SALMON_INK_OWNER,e.z);
    else paintBlast(bs,strikeX,e.y+.07,spec.reach*.78,SALMON_INK_OWNER).forEach(drawInk);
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
   const wave=Math.sin(elapsed*(e.kind==='boss'?.65:1.3)+e.origin);
   e.x=e.origin+wave*(wave<0?e.patrol.left:e.patrol.right);
   e.mesh.position.x=e.x;
  }
  e.speed=dt>0?(e.x-oldX)/dt:0;
  e.moving=Math.abs(e.speed)>.12;
  e.mesh.position.y=e.y+(e.kind==='drone'||e.kind==='lobber'?Math.sin(elapsed*3+e.x)*.12:0);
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
 for(const d of drains)d.draw(elapsed,flatSide()?square!.foregroundDepth-.1:d.z);
 for(const e of enemies){
  // Seen flat, monsters draw in front of the scenery, as everything collides in 2D.
  e.mesh.position.z=square?(flatSide()?square.foregroundDepth:e.z):0;
  if(e.hp<=0){e.deathTime=Math.max(0,e.deathTime-dt);if(e.deathTime<=0){e.mesh.visible=false;continue;}}
  e.visual.update({speed:e.moving&&e.speed!==undefined?e.speed*e.direction:undefined,cameraYaw:cameraOrbit,rise:e.rise,stunned:e.stun>0,time:elapsed+e.origin*.13,moving:e.moving,aim:e.aimAngle,direction:e.direction,attackTime:e.attackTime,attackSlot:e.attackSlot,hitTime:e.hitTime,hp:e.hp,deathTime:e.deathTime});
 }
}
const pressed=(...names:string[])=>names.some(n=>keys.has(n));
const surgeReadyCue=new Audio('/surge-ready.wav');
surgeReadyCue.preload='auto';
surgeReadyCue.volume=.55;
function sim(dt:number){
 elapsed+=dt;invuln=Math.max(0,invuln-dt);cooldown-=dt;muzzleFlash=Math.max(0,muzzleFlash-dt);
 const keyboard=keyboardMovement(keys);
 const bomb=bombInput.consume();
 const jump=jumpInput.consume(),shift=shiftJumpInput.consume();
 const mobile=inputMode==='touch';
 const fluidHeld=pressed('ShiftLeft')||pad.fluid||(mobile&&touchControls.fluid&&!touchControls.fire);
 const wallControl=fluidHeld&&p.wall&&friendlyWallContact(p);
 const horizontal=keyboard.move||pad.move||(mobile?touchControls.move:0);
 const forward=Number(keyboard.up)-Number(keyboard.down)||pad.forward;
 const {move,trackMove}=square?{move:horizontal,trackMove:0}:travelCamera.movement(horizontal,wallControl?0:forward,physicsConsole.settings);
 const input={move,up:keyboard.up||pad.up,down:keyboard.down||pad.down||(mobile&&touchControls.down&&!!p.wall),fluid:fluidHeld&&!bomb.jump&&!bomb.jumpReleased,...jump,jump:jump.jump||shift.jump,jumpPressed:jump.jumpPressed||shift.jumpPressed,surgeHeld:jump.jump,surgeReleased:jump.jumpReleased,
  steadyWall:p.wall&&square?.isProjectedLedge(p.wall.b)?p.wall.b:undefined};
 if(square){square.syncInk();updateSquareContacts();}
 p.spawnInk=protectedBySpawn();
 const beforeMoveX=p.x;
 const previousCharge=p.charge,previousRollDirection=p.rollDirection,wasRolling=isSquidRolling(p),previousFacing=p.facing,hadSurgeArmor=p.surgeArmor>0;step(p,input,bs,dt,physicsConsole.settings);
 if(square){
  square.followSupport(p);
  square.syncInk();
 }
 travelCamera.track(dt,trackMove,(p.x-beforeMoveX)/dt,physicsConsole.settings);
 if(previousCharge<1&&p.charge===1){
  surgeReadyCue.currentTime=0;
  void surgeReadyCue.play().catch(()=>{});
  surgeFlash=1;
 }
 const wallNeighbors=square&&p.wall?square.physicalNeighbors(p.wall.b):bs;
 const newWallInk=input.up&&!input.down?advanceWallCoat(p,wallNeighbors):null;
 if(newWallInk){
  if(square&&p.coatWall){
   const at=Math.floor((p.y+.47-newWallInk.y)/CELL)*CELL+CELL/2;
   square.splat(newWallInk,p.coatWall.face,at,playDepth(),.24,.26,1,true);
  }
  if(!square)drawInk(newWallInk);
  burst(p.x,p.y+.32);
 }
 const shielded=protectedBySpawn();
 p.spawnInk=shielded;
 if(!shielded)leftSpawn=true;
 const hostileOwner=shielded?0:hostileInkOwner(p);
 const surfaceInk=hostileOwner===SALMON_INK_OWNER?SALMON_INK:HOSTILE_INK;
 const inkDamaged=!shielded&&damageInHostileInk(p,dt);
 if(hostileOwner&&p.health<100&&(inkDamaged||hostileOwner!==lastHostileOwner)){
  damageVeil.setPalette(surfaceInk);
  if(inkDamaged&&hostileOwner!==lastHostileOwner){
   damageVeil.hit(surfaceInk);
   burst(p.x,p.y+.1,false,surfaceInk);
  }
 }
 lastHostileOwner=hostileOwner;
 if(!hostileOwner)healInFriendlyInk(p,dt);
 const rolling=isSquidRolling(p);
 if(!wasRolling&&rolling){
  centerAimDirection=p.rollDirection;waitForStickNeutral=directionalInput()?.aiming??false;
  if(p.rollDirection!==previousRollDirection){burst(p.x,p.y+.12);toast(p.surgeFlight>0?'SQUID SURGE!':'SQUID ROLL!');}
 }else if(wasRolling&&!rolling){
  centerAimDirection=pointerAiming&&!directionalInput()?null:p.facing;waitForStickNeutral=directionalInput()?.aiming??false;
 }else if(!rolling&&previousFacing!==p.facing&&(!directionalInput()?.aiming)&&!(inputMode==='keyboard'&&pointerAiming)){
  // A turn restores the forward aim when the right stick is neutral.
  // An intentional right-stick deflection continues to control the weapon.
  centerAimDirection=p.facing;
  waitForStickNeutral=false;
 }
 if(!hadSurgeArmor&&p.surgeArmor>0){burst(p.x,p.y+.35);toast('SURGE ARMOR!');}
 if(input.jumpReleased&&previousCharge>0&&p.vy>9){burst(p.x,p.y+.3);surgeFlash=1;toast('SQUID SURGE!');}
 updateAim();
 const weapon=cuttleWeapons[gameWeapon];
 if(firing()&&!bomb.jumpReleased&&!p.fluid&&cooldown<=0&&p.ink>=weapon.inkCost){
  p.ink-=weapon.inkCost;cooldown=weapon.interval;muzzleFlash=.07;firePlayer(weapon);
 }
 if(bomb.jumpReleased)throwBomb();
 updateBombs(dt);
 updateDrains(dt);updateEnemies(dt);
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
 if(!kill){if(s.enemy&&!s.deflected&&enemyBulletHits(p,nx,ny)){if(s.blast)explode(nx,ny,true,s.z);else damage();kill=true;}else if(!s.enemy&&!s.droplet){for(const e of enemies){if(e.hp<=0||Math.abs(nx-e.x)>=enemyStats[e.kind].width*.45||ny<e.y||ny>=e.y+enemyStats[e.kind].height)continue;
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
 for(let i=particles.length-1;i>=0;i--){const s=particles[i];s.life-=dt;s.vy-=11*dt;s.mesh.position.x+=s.vx*dt;s.mesh.position.y+=s.vy*dt;s.mesh.rotation.z+=dt*3;s.mesh.scale.multiplyScalar(.985);if(s.life<=0){scene.remove(s.mesh);s.mesh.geometry.dispose();(s.mesh.material as T.Material).dispose();particles.splice(i,1);}}
 if(p.dead){
  deaths++;
  clearInput();
  p.vx=p.vy=0;
  muzzleFlash=surgeFlash=0;
  // Keep the burst visible even when the player falls below the arena.
  deathEffect.play(p.x,Math.max(p.y,cameraY-viewH/2+.25));
  return;
 }
 courseProps.stepDebris(bs,dt);
 const event=courseProps.update(bs,p.x,p.y,elapsed,playDepth());
 if(event==='key'){
  toast(course().gate?'KEY FOUND — RETURN TO THE DOOR':'KEY FOUND');
 }else if(event==='gate')toast(exitReady()?'DOOR OPEN — EXIT PAD READY':'DOOR OPEN');
 const exit=exitGoal();
 const onExit=exitReady()&&onLaunchPad(exit);
 launchCharge=onExit&&input.fluid?Math.min(launchChargeTime,launchCharge+dt):0;
 if(launchCharge>=launchChargeTime-1e-6){startLaunch();return;}
 const goal=goals()[checkpoint];
 // The lockbox course places a checkpoint directly on the key crate. Custom
 // doors elsewhere don't change the order of existing checkpoints.
 const spot=course().puzzles[checkpoint];
 const needsKey=course().gate&&goal&&!courseProps.hasKey&&course().crates?.some(c=>c.key&&Math.abs(c.x-spot.x)<.01&&Math.abs(c.y-spot.y)<.01);
 if(goal&&goal!==exit&&!needsKey&&p.ground&&goalInPlane(goal)&&Math.abs(p.x-goal.x)<1.55&&Math.abs(p.y-goal.y)<.15&&
    (goal.guard===undefined||enemies[goal.guard]?.hp===0)&&
    (!goal.stealth||submerged(p))&&(!goal.ink||bombObjectives.has(checkpoint))){
  checkpoint++;
  toast('CHECKPOINT '+checkpoint+' SAVED');
 }

}
const connectButton=el('padstatus') as HTMLButtonElement;
let connectingController=false,controllerReadyUntil=0;
const setupButton=el('usb-start') as HTMLButtonElement;
function controllerHelp(text:string){
 el('pad-info').textContent=text;
 el('pad-help').hidden=false;
}
el('pad-dismiss').onclick=()=>{el('pad-help').hidden=true;};
async function setupController(){
 if(connectingController)return;
 const usb=(navigator as Navigator&{usb?:Switch2Usb}).usb;
 if(!usb){
  controllerHelp('Switch 2 USB setup needs Chrome or Edge on HTTPS. For Bluetooth or an original Switch Pro, pair in macOS and press a button.');
  return;
 }
 connectingController=true;
 connectButton.disabled=setupButton.disabled=true;
 clearInput();
 controllerReadyUntil=0;
 controllerHelp('Choose the Switch 2 Pro Controller in the USB prompt, then click Connect.');
 try{
  await connectSwitch2(usb);
  controllerReadyUntil=performance.now()+15000;
  controllerHelp('USB setup complete. Press B with this tab focused so the browser can detect input.');
 }catch(error){
  const name=error instanceof Error?error.name:'';
  if(name==='NotFoundError')controllerHelp('No Switch 2 Pro selected. Use a USB data cable directly to the Mac, approve the accessory if prompted, then try again.');
  else if(name==='SecurityError'||name==='NotAllowedError')controllerHelp('Chrome blocked USB access. Allow USB devices in this site’s permissions and try again.');
  else if(name==='NetworkError'||name==='InvalidStateError')controllerHelp('Could not open the controller. Close other tabs or apps using it, unplug the USB cable, then reconnect and retry.');
  else controllerHelp('USB setup failed. '+(error instanceof Error?error.message:'Reconnect and try again.'));
 }finally{
  connectingController=false;
  connectButton.disabled=setupButton.disabled=false;
  connectButton.blur();setupButton.blur();
 }
}
connectButton.onclick=setupButton.onclick=setupController;
connectButton.disabled=setupButton.disabled=false;
connectButton.textContent='CONNECT CONTROLLER';
setupButton.textContent='CONNECT SWITCH 2 PRO · USB';
const instructions=Array.from(el('overlay').querySelectorAll('.instructions span'));
const touchInstructions=[
 'Drag the left thumb to move. Tilt down to swim through your ink.',
 'Tap the right thumb to jump. Hold and drag to aim and shoot.',
 'Hold the right thumb still on an inked wall, then release to surge. Hold the bomb button to aim.'
];
const keyboardInstructions=[
 'Move with WASD or the arrow keys. Aim with the mouse. Hold Enter or left-click to fire.',
 'Jump with Space or right Shift. Reverse direction + jump at swim speed to squid roll.',
 'Swim up painted walls. Hold and release Space to surge. Hold E or ’ to aim a bomb, release to throw.'
];
const gamepadInstructions=[
 'Hold ZL and accelerate through your ink.',
 'Jump with B. Reverse direction + B at swim speed to squid roll.',
 'Hold and release B on painted walls to surge. Hold R to aim a bomb, release to throw.'
];
let lastHelpMode='';
const controls=createControlsHud(el('controls-dock'),el('controls-chart'),()=>{if(active)toggle();});
function controlsHud(){
 const ready=performance.now()<controllerReadyUntil;
 if(controllerReadyUntil&&!ready){
  controllerReadyUntil=0;
  if(!padConnected&&!el('pad-help').hidden)controllerHelp('USB initialized, but no gamepad input arrived. Press B with the game focused, or reconnect directly using a USB data cable.');
 }
 setupButton.hidden=padConnected||inputMode==='touch';
 setupButton.textContent=connectingController?'INITIALIZING USB…':ready?'USB READY · PRESS B':'CONNECT SWITCH 2 PRO · USB';
 connectButton.textContent=connectingController?'INITIALIZING USB…':padConnected?(padMapping==='standard'?'CONTROLLER CONNECTED':'CONTROLLER • CHECK MAPPING'):ready?'USB READY • PRESS B':'CONNECT CONTROLLER';
 connectButton.dataset.connected=String(padConnected);
 connectButton.title=(padConnected?padId+' · ':'')+'Click to initialize or reconnect a Switch 2 Pro Controller via USB.';
 const gp=inputMode==='gamepad',mobile=inputMode==='touch';
 controls.update({mode:inputMode,square:!!square,liveStyle,turnLocked:!!viewLock,bombReady:p.ink>=BOMB_COST,
  active:{move:gp?pad.move!==0||pad.up||pad.down:pressed('KeyA','KeyD','KeyW','KeyS','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'),
   swim:p.fluid,jump:gp?pad.jump:pressed('Space','ShiftRight')||mouseChord.jump,fire:active&&firing(),bomb:bombInput.held,turn:squareTurn>0},
  pad:{ZL:pad.fluid,ZR:pad.fire,R:pad.bomb,B:pad.jump,X:pad.swapWeapon,Y:pad.cameraReset,A:pad.faceRight,'+':pad.pause,'−':pad.checkpoint,
   LS:pad.move!==0||pad.up||pad.down,RS:pad.aiming,L3:pad.cycleLook,R3:pad.cycleInk,D:pad.cameraToggle||pad.directionalToggle||pad.cameraLeft||pad.cameraRight}});
 el('game').dataset.input=inputMode;touchControls.setVisible(active&&mobile);
 if(lastHelpMode!==inputMode){const help=mobile?touchInstructions:gp?gamepadInstructions:keyboardInstructions;instructions.forEach((item,i)=>item.textContent=help[i]);lastHelpMode=inputMode;}
 const subtitle=el('controls-note');subtitle.textContent=mobile?'Left thumb moves / down swims · Right tap jumps, hold fires':padConnected?'Controller connected • Press + or B to begin':'Keyboard + mouse or gamepad • Click Connect Controller for Switch 2 USB';
}
function hud(){controlsHud();const stage=goals()[Math.min(checkpoint,goals().length-1)]??{name:"Free play",tip:"Paint and explore the room."};el('stage').textContent=course().name+' · '+stage.name;el('tip').textContent=launch?'Squid jump in progress':exitReady()&&(stage===exitGoal()||exitGoal().guard!==undefined||exitGoal().ink!==undefined||course().gate!==undefined)?`Exit unlocked · Stand on the glowing jump pad and hold ${jumpPadControl()} to launch.`:stage.tip;el('ink').style.width=p.ink+'%';el('inknum').textContent=Math.round(p.ink)+'%';el('hp').style.width=p.health+'%';el('hpnum').textContent=Math.round(p.health)+'%';el('speed').textContent=Math.hypot(p.vx,p.vy).toFixed(1)+' m/s';el('speedbar').style.width=Math.min(100,Math.abs(p.vx)*100/physicsConsole.settings.swimSpeed)+'%';el('progress').querySelector('i')!.style.width=(checkpoint/Math.max(1,goals().length)*100)+'%';const shielded=protectedBySpawn();el('state').dataset.hostile=String(!shielded&&hostileInkContact(p));el('state').textContent=shielded?'SPAWN SHIELD':p.surgeArmor>0?'SURGE ARMOR':p.rollArmor>0?'ROLL ARMOR':p.rollTime>0?'SQUID ROLL':hostileInkContact(p)?'ENEMY INK':p.charge>0?'CHARGING':p.fluid&&p.wall?'WALL SWIM':p.fluid?(submerged(p)?'SUBMERGED':'FLUID FORM'):'RUNNER';const boss=enemies.find(e=>e.kind==='boss'&&e.hp>0&&Math.hypot(e.x-p.x,e.y-p.y)<12);el('bossbox').hidden=!boss;if(boss)el('bosshealth').style.width=(boss.hp/enemyStats.boss.hp*100)+'%';el('chargebox').hidden=p.charge<=0;el('charge').style.width=p.charge*100+'%';}
function pollController(){
 let device:Gamepad|null=null;
 try{device=preferredGamepad(navigator.getGamepads?.()??[]);}catch{}
 const next=padTracker.update(device,performance.now(),!square);
 padConnected=next.connected;padId=device?.id||'';padMapping=isSwitch2ProRaw(device)?'standard':device?.mapping||'';
 if(next.changed&&!next.connected){bombInput.cancel('pad');if(!bombInput.held){bombPreview.cancel();bombAimDirection=null;}if(inputMode==='gamepad'){inputMode='keyboard';p.charge=0;jumpInput.cancel('pad');}}
 if(next.activity){if(!connectingController){controllerReadyUntil=0;el('pad-help').hidden=true;}if(inputMode==='touch'){touchControls.clear();jumpInput.cancel('touch');bombInput.cancel('touch');bombPreview.cancel();}inputMode='gamepad';}
 pad=next;
 if(document.hidden||(!document.hasFocus()&&inputMode!=='touch')){pad={...EMPTY_PAD};clearInput();return;}
 if(launch)return;
 if(next.pausePressed){toggle();return;}
 if(!characterReady)return;
 if(!active){if(next.jumpPressed){if(complete)nextCourse();else{active=true;el('overlay').hidden=true;}}return;}
 if(!square&&next.swapWeaponPressed&&liveStyle){
  setWeapon(gameWeapon==='blaster'?'rifle':'blaster');
  toast(cuttleWeapons[gameWeapon].name);
 }
 if(square){
  if(next.swapWeaponPressed)setSquareView(squareView==='side'?'top':squareView==='top'?'angle':'side');
  const leftTurn=next.cameraResetPressed;
  const rightTurn=next.faceRightPressed;
  if(leftTurn!==rightTurn)rotateSquare(leftTurn?-1:1);
 }else{
  if(next.directionalTogglePressed){
   physicsConsole.toggleCamera('directionalCamera');
   toast(physicsConsole.settings.directionalCamera?'DIRECTIONAL CAMERA ON':'DIRECTIONAL CAMERA OFF');
  }
  if(next.cameraResetPressed){
   physicsConsole.setCameraView(DEFAULT_PHYSICS.cameraOrbit,DEFAULT_PHYSICS.cameraTilt);
  }else if(next.cameraTogglePressed){
   physicsConsole.toggleCamera('shoulderCamera');
   toast(physicsConsole.settings.shoulderCamera?'OVER-THE-SHOULDER VIEW':'SIDE VIEW');
  }else if(next.cameraLeftPressed!==next.cameraRightPressed){
   physicsConsole.setCameraView(travelCamera.stepOrbit(next.cameraLeftPressed?-45:45,physicsConsole.settings));
  }
 }
 if(next.cycleLookPressed)cycleRenderLook();
 if(next.cycleInkPressed)cycleInkFinish();
 if(next.connected)bombInput.set('pad',next.bomb);
 if(next.checkpointPressed&&!p.dead){respawn();toast('CHECKPOINT RELOADED');}
 if(next.connected)jumpInput.set('pad',next.jump);else if(next.changed)jumpInput.cancel('pad');
}
function toggle(){if(launch||!characterReady)return;if(complete){nextCourse();return}active=!active;el('overlay').hidden=active;if(!active){el('overlay').dataset.paused='true';el('overlay').querySelector('h1')!.innerHTML='LAB <span>PAUSED</span>';el('overlay').querySelector('p')!.textContent='Take a breath. Your progress is preserved.';el('start').textContent='RESUME LAB';}clearInput();}
startButton.addEventListener('click',()=>{
 if(!characterReady){
  startButton.disabled=true;
  startButton.textContent='Loading Inkling Girl…';
  loadCharacter();
  return;
 }
 if(complete){nextCourse();return}active=true;el('overlay').hidden=true;});el('pause').onclick=toggle;el('reset').onclick=reset;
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
window.addEventListener('keydown',e=>{
 if(square&&active&&!e.repeat&&(e.code==='KeyQ'||e.code==='KeyF')&&
    !(e.target instanceof HTMLElement&&e.target.closest('input,select,textarea,[contenteditable]'))){
  e.preventDefault();rotateSquare(e.code==='KeyQ'?-1:1);
 }
 if(e.target instanceof HTMLElement&&e.target.closest('input,select,textarea,[contenteditable]')&&(e.code.startsWith('Arrow')||e.code==='KeyE'||e.code==='Quote'))return;if((e.code==='Enter'||e.code==='NumpadEnter')&&e.target instanceof HTMLElement&&e.target.closest('button,input,select,textarea'))return;if(e.code==='KeyT'&&!e.repeat){physicsConsole.toggle();return;}if(e.code==='Escape'&&physicsConsole.isOpen()){physicsConsole.close();return;}if(e.target instanceof HTMLElement&&el('physics-console').contains(e.target)&&['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown'].includes(e.code))return;if(inputMode==='touch'){touchControls.clear();jumpInput.cancel('touch');bombInput.cancel('touch');bombPreview.cancel();}inputMode='keyboard';if(['Space','Enter','NumpadEnter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.code==='Escape'&&!e.repeat){toggle();return;}if(e.code==='KeyF'&&e.shiftKey&&!e.repeat&&!e.metaKey&&!e.ctrlKey&&!e.altKey){toggleFriendAlias();return;}if(e.code==='KeyV'&&!e.repeat){cycleRenderLook();return;}if(e.code==='KeyC'&&!e.repeat){closeView=!closeView;resize();toast(closeView?'CLOSE CAMERA':'STANDARD CAMERA');return;}if(e.code==='KeyR'&&!e.repeat&&active&&!launch&&!p.dead){respawn();toast('CHECKPOINT RELOADED');return}if((e.code==='KeyE'||e.code==='Quote')&&active)bombInput.set(e.code,true);if(e.code==='Space'&&active)jumpInput.set('space',true);if(e.code==='ShiftRight'&&active)shiftJumpInput.set('rightShift',true);keys.add(e.code);});
window.addEventListener('keyup',e=>{if(e.code==='Space')jumpInput.set('space',false);if(e.code==='ShiftRight')shiftJumpInput.set('rightShift',false);if(e.code==='KeyE'||e.code==='Quote')bombInput.set(e.code,false);keys.delete(e.code);});window.addEventListener('blur',()=>{clearInput();});
function mousePosition(e:MouseEvent,deliberate=false){
 if(inputMode!=='keyboard'&&!deliberate)return;
 const switching=inputMode==='gamepad';
 inputMode='keyboard';
 const r=canvas.getBoundingClientRect();
 const x=(e.clientX-r.left)/r.width*2-1,y=-(e.clientY-r.top)/r.height*2+1;
 if(!isSquidRolling(p)&&(deliberate||switching||Math.abs(x-pointer.x)>.0001||Math.abs(y-pointer.y)>.0001)){
  centerAimDirection=null;
  pointerAiming=true;
 }
 pointer.set(x,y);
}
function mouseButtons(e:MouseEvent){mouseChord.update(e.buttons,performance.now());jumpInput.set('mouse',mouseChord.jump);}
canvas.addEventListener('mousemove',e=>{mousePosition(e);});
canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')e.preventDefault();});
canvas.addEventListener('mousedown',e=>{if((e as MouseEvent&{sourceCapabilities?:{firesTouchEvents:boolean}}).sourceCapabilities?.firesTouchEvents)return;if(e.button===0||e.button===2){e.preventDefault();mousePosition(e,true);if(active)mouseButtons(e);}});
window.addEventListener('mouseup',e=>{if(active)mouseButtons(e);else mouseChord.clear();});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointercancel',()=>{mouseChord.clear();jumpInput.cancel('mouse');p.charge=0;});
const reticle=new T.Group();const retMat=new T.MeshBasicMaterial({color:FRIENDLY_INK.light,transparent:true,opacity:.75,depthTest:false});reticle.add(mesh(new T.RingGeometry(.12,.155,24),retMat),cube(retMat,0,0,0,.045,.045,.01));reticle.position.z=2;scene.add(reticle);
const wake=new T.Group();scene.add(wake);
const wakeMats=[new T.MeshBasicMaterial({color:FRIENDLY_INK.dark,transparent:true,opacity:.85,depthWrite:false,side:T.DoubleSide}),new T.MeshBasicMaterial({color:FRIENDLY_INK.light,transparent:true,opacity:.8,depthWrite:false,side:T.DoubleSide})];
tintPlayerInk();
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
let surgeFlash=0;
const speedFX=new T.Group();scene.add(speedFX);
const streaks=Array.from({length:7},(_,i)=>{const m=inkEffect(false,'speed',.9,.13);speedFX.add(m);return m;});
const rollShield=protectionBubble(modelLook);
scene.add(rollShield.mesh);
function kineticFX(dt:number,now:number){
 const velocity=Math.hypot(p.vx,p.vy);surgeFlash=Math.max(0,surgeFlash-dt*2.5);
 speedFX.visible=active&&(velocity>7||p.charge>.15||surgeFlash>0);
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
 rollShield.flicker.value=surgeFlash*.32;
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
 if(!square)return;
 const depthView=squareView==='side'&&squareTurn===0;
 for(const {block,z,depth,layer} of square.surfaces){
  const entry=squarePanels.get(block);
  if(!entry)continue;
  if(layer){
   // Separate scenery only in the flat view. Keep its authored position
   // during the turn and in the overhead views.
   const offset=depthView?(layer==='background'?roomBounds.min.z-depth/2-1:roomBounds.max.z+depth/2+1)-z:0;
   entry.slab.position.z=z+offset;
   entry.edges.position.z=offset;
   entry.edges.visible=depthView&&layer==='background';
   for(const material of entry.materials){
    const translucent=!depthView||layer==='foreground';
    if(material.transparent!==translucent){
     material.transparent=translucent;
     material.needsUpdate=true;
    }
    material.depthWrite=!translucent;
    material.stencilWrite=false;
    material.opacity=translucent?.35:1;
   }
  }
  const offLane=depthView&&!layer&&!bs.includes(block)&&(levelPivot()?block.passThroughFaces?.length===4:Math.abs(z-square.z)>depth/2+HALF);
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
function frame(now:number){const dt=Math.min(.15,(now-last)/1000);last=now;pollController();if(inputMode==='touch'&&active)touchControls.update(now);if(launch){acc=0;updateLaunch(dt);}else if(squareTurn>0){acc=0;squareTurn=Math.max(0,squareTurn-dt);}else if(active&&!p.dead){acc+=dt;while(acc>=1/120&&active&&!launch&&!p.dead){sim(1/120);acc-=1/120;}}else acc=0;

 runoff.update(active?dt:0);
 spawnShield.update(dt,active&&protectedBySpawn());
 const inFlight=!!launch&&launch.time<launchLegTime;
 const centering=centerFrom?T.MathUtils.smoothstep(squareTurn,squareTurnSeconds,squareTurnSeconds+centerSeconds):0;
 const renderX=T.MathUtils.lerp(p.x,centerFrom?.x??p.x,centering);
 const renderZ=T.MathUtils.lerp(playerDepth(),centerFrom?.z??playDepth(),centering);
 const cx=launch?p.x+.55:square&&!followToggle.checked?p.x:p.x+p.facing*Math.min(3.1,viewW*.15),cy=launch?p.y-.7:p.y+2.25;cameraX+=(cx-cameraX)*Math.min(1,dt*5);cameraY+=(cy-cameraY)*Math.min(1,dt*5);
 if(inFlight){cameraX=cx;cameraY=cy;}
 else if(square&&!followToggle.checked)cameraX=p.x;
 const roomSide=!!square&&squareView==='side'&&levelPivot()&&!launch;
 const settings=physicsConsole.settings;
 const orbit=travelCamera.update(dt,settings);
 const tilt=T.MathUtils.degToRad(settings.cameraTilt);
 if(!square&&settings.shoulderCamera&&!launch){
  camera=shoulderCamera.place(dt,p.x,p.y,travelCamera.direction,viewW/viewH,settings.cameraEaseTime,bs);
  cameraOrbit=Math.atan2(camera.position.x-p.x,camera.position.z);
 }else{
  shoulderCamera.disable();
  camera=sideCamera;
  if(square){
   const turn=T.MathUtils.smoothstep(squareTurn,0,squareTurnSeconds);
   // A refused turn starts the right way, then rattles back into place.
   const strain=refusedTurn/refusedTurnSeconds;
   const spin=-turn*squareTurnDir*Math.PI/2+refusedTurnDir*.075*strain*Math.sin((1-strain)*Math.PI*5);
   if(squareView==='side'){
    cameraOrbit=spin;
    if(roomSide){
     camera=overviewCamera;
     frameSquareOverview(cameraOrbit,0,{x:renderX,y:p.y,z:renderZ});
    }else placeOrbitCamera(sideCamera,cameraX+renderX-p.x,cameraY,34,cameraOrbit,0,renderZ);
   }else{
    camera=overviewCamera;
    cameraOrbit=spin+(squareView==='angle'?Math.PI/5:0);
    const tilt=squareView==='top'?Math.PI/2:Math.PI*.31;
    frameSquareOverview(cameraOrbit,tilt);
   }
  }else{
   cameraOrbit=orbit;
   placeOrbitCamera(sideCamera,cameraX,cameraY,26,orbit,tilt);
  }
 }
 updateTurnLock(dt);
 shapeFacingInk();
 inkUniforms.inkTime.value=now/1000;
 camera.getWorldDirection(cameraForward);
 chamber.root.visible=!square||(squareView==='side'&&Math.abs(cameraOrbit)<.68);
 surveyWater.visible=!!square&&lookAlike()<0;
 hazard.visible=floorHaz.visible=!square||(lookAlike()>=0&&chamber.root.visible);
 // A borrowed backdrop lines up with its original: rooms count x from their centre.
 const backdropShift=square&&roomSource(courseIndex)?.shift||0;
 hazard.position.x=-backdropShift;
 chamber.update((roomSide?roomFraming.x:cameraX)+backdropShift,roomSide?roomFraming.y:cameraY);
 chamber.root.position.x=-backdropShift;
 updateAim();
 const aiming=liveStyle&&(!!directionalInput()?.aiming||(inputMode==='keyboard'&&pointerAiming&&centerAimDirection===null));
 const weaponPose=firing()||muzzleFlash>0;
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
 const weaponDirection=playerShotDirection(playerMuzzle(combat.facing));actors.group.position.set(p.x,p.y,0);actors.group.visible=!p.dead&&(!!launch||invuln<=0||Math.floor(now/80)%2===0);actors.runner.visible=!p.fluid;actors.fluid.visible=p.fluid;actors.animate({dt,overhang,wallNormal,wallPeek:!!p.charge||surgingWall,wallStruggle:struggling,vx:p.vx,vy:p.vy,grounded:!!p.ground||!!onWall,stride:p.stride,charge:p.charge,hostileFooting:isHostileInk(groundInkOwner(p)),facing:combat.facing,aimX:weaponDirection.x,aimY:weaponDirection.y,aiming,ink:p.ink,recoil:muzzleFlash/.07,launching:inFlight,landingDistance:distanceToLanding(),shooting:weaponPose,bombHeld:bombInput.held,bombThrown,visible:!p.fluid,rollProgress:inFlight?.82:p.rollTime>0?1-p.rollTime/p.rollDuration:null,rollHeading:Math.atan2(p.vy,p.vx||p.facing)});actors.fluid.scale.x=wallPose?1:p.facing;actors.fluid.rotation.z=onWall&&!wallPose?(p.wall!.face==='left'?Math.PI/2:-Math.PI/2):0;if(launch||p.rollTime>0){
  // Axial roll frames are oriented along the flight arc.
  actors.fluid.scale.x=1;actors.fluid.rotation.z=0;
 }
 bombThrown=false;actors.fluid.scale.y=1;actors.fluid.position.set(0,0,0);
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
 silhouette.update(squareView==='side'&&squareTurn===0?square:undefined,p,actors.group);
 if(!p.fluid&&(directionalInput()||centerAimDirection!==null)){
  const barrel=playerMuzzle(combat.facing);
  target.set(barrel.x+aim.x*3.2,barrel.y+aim.y*3.2,0);
 }
 if(camera instanceof T.PerspectiveCamera&&inputMode==='keyboard'&&pointerAiming&&centerAimDirection===null){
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
 reticle.visible=active&&!launch&&!p.dead&&!p.fluid&&squareTurn===0&&(!square||squareView==='side');
 launchPad?.update(exitReady(),now,friendlyPalette,launchCharge/launchChargeTime);
 updateJumpPadCue();
 spawnPad?.update(true,now,friendlyPalette);
 const heading=Math.atan2(p.vy,p.vx);
 launchPad?.showTrail(p.x,p.y,heading,inFlight&&!launch?.arriving?Math.min(1,launch!.time*9):0);
 spawnPad?.showTrail(p.x,p.y,heading,inFlight&&launch?.arriving?1:0);
 if(launchPad)launchPad.trail.position.z=0;
 if(spawnPad)spawnPad.trail.position.z=0;
 bombPreview.group.position.z=drawDepth()-3.3;
 if(active&&!launch&&!p.dead&&bombInput.held)bombPreview.show(aimedBomb(),bs,p.ink>=BOMB_COST,directBombHit,friendlyPalette);else bombPreview.hide();
 updateWake(now,overhang>0||struggling);kineticFX(dt,now);animateEnemies(active?dt:0);for(const [index,mark] of bombMarkers){mark.ring.scale.setScalar(bombObjectives.has(index)?1:1+.09*Math.sin(elapsed*6));}const origin=playerMuzzle(combat.facing);
 const direction=playerShotDirection(origin);
 const muzzle=!p.dead&&!p.fluid&&muzzleFlash>0?{...origin,dx:direction.x,dy:direction.y,amount:muzzleFlash/.07}:null;
 updateSquareLaneTint();
 squareInk.rims.visible=!!square&&squareView==='side'&&Math.abs(cameraOrbit)<.45;
 squareInk.update(square,owner=>inkUniforms.inkFinish.value<0?inkMats[owner]!:activeInkMaterial(coatings[owner]!));
 inkStream.update(shots.filter(s=>!s.enemy&&!s.droplet&&(!square||Math.abs(s.z-playDepth())<.12)),roomSide?roomFraming.x:cameraX,roomSide?roomFraming.y:cameraY,roomSide?overviewCamera.right-overviewCamera.left:viewW,roomSide?overviewCamera.top-overviewCamera.bottom:viewH,muzzle);inkStream.mesh.position.z=drawDepth();if(now-hudTick>75){hud();hudTick=now;}if(liveStyle)gameLookPass.render(renderer,scene,camera,gameLook);else renderer.render(scene,camera);deathEffect.update(active?dt:0,cameraX,cameraY,viewH);damageVeil.update(p.health,dt);
 if(p.dead&&!deathEffect.playing){
  respawn(true);
  toast('RESPAWNED AT SPAWNER');
 }
 requestAnimationFrame(frame);
}
loadCharacter();
requestAnimationFrame(frame);
