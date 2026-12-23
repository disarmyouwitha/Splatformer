import {ChamberBackdrop,chamberPanel,paintedFace,inkEffect,droneArt} from './chamber-art';
import {enemyAttention,enemyTarget,enemyBulletHits,submerged,type EnemyAttention} from './enemy';
import {InkStream} from './ink-stream';
import {advanceInk,INK_SPEED,INK_LIFETIME,INK_DRIP_SPACING,INK_DRIP_RADIUS,type InkFlight} from './ink-flight';
/// <reference types="vite/client" />
import * as T from 'three';
import {avatar,mesh,cube} from './actors';
import {level,player,step,paint,hitBlock,CELL,ROLL_DURATION,ROLL_ARMOR,SURGE_ARMOR,type Block,type Face,type State} from './physics';
import './style.css';
import {PadTracker,isSwitch2ProRaw,EMPTY_PAD,type PadInput} from './gamepad';
import {JumpInput,MouseChord,combatPose} from './input';
import {basic} from './art';
const el=(id:string)=>document.getElementById(id)!;
const canvas=el('view') as HTMLCanvasElement;
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
const gameStyles=['inkling','sprite'] as const;
type GameStyle=typeof gameStyles[number];
const styleNames:Record<GameStyle,string>={inkling:'FriendAlias 2D',sprite:'Anime 2D'};
let gameStyle:GameStyle='inkling';
const scene=new T.Scene();scene.background=new T.Color(0x293d50);
const camera=new T.OrthographicCamera(-14,14,8,-8,.1,140);let viewW=28,viewH=16,closeView=false;
const ambient=new T.HemisphereLight(0xd7ecff,0x405074,2.3);scene.add(ambient);const key=new T.DirectionalLight(0xffe4bd,3.2);key.position.set(-9,15,12);scene.add(key);const rim=new T.DirectionalLight(0x70ebff,2.3);rim.position.set(5,6,-9);scene.add(rim);
const world=new T.Group();scene.add(world);const bg=new T.Group();scene.add(bg);
function batch(g:T.Group){
 const sets=new Map<string,T.Mesh[]>();for(const child of [...g.children]){if(!(child instanceof T.Mesh)||Array.isArray(child.material))continue;const k=child.geometry.uuid+child.material.uuid;const a=sets.get(k)||[];a.push(child);sets.set(k,a);}
 for(const a of sets.values()){if(a.length<2)continue;const inst=new T.InstancedMesh(a[0].geometry,a[0].material,a.length);a.forEach((m,i)=>{m.updateMatrix();inst.setMatrixAt(i,m.matrix);g.remove(m);});inst.computeBoundingSphere();g.add(inst);}
}
const teal=basic(0x17d8b9),orange=basic(0xf88e44),steel=basic(0x182e3c),trim=basic(0x2e253e),side=basic(0x464052),dark=basic(0x30263c),stripe=basic(0xf4d05a);const inkMats=[null,teal,orange];
const rand=(i:number)=>{const x=Math.sin(i*437.37+14.7)*43758.5453;return x-Math.floor(x)};
const chamber=new ChamberBackdrop();bg.add(chamber.root);
const floorHaz=basic(0x142837);scene.add(cube(floorHaz,48,-5.3,-1,130,.4,10));
const hazard=new T.Group();scene.add(hazard);
for(let i=0;i<48;i++){const x=i*2.7-12;const s=cube(stripe,x,-5.04,3,.95,.025,.36);s.rotation.y=.45;hazard.add(s);}batch(hazard);
let bs:Block[]=[],p:State=player(),paintGroups=new Map<Block,T.Group>(),actors=avatar();
let group=new T.Group();scene.add(group);scene.add(actors.group);
type Enemy={x:number,y:number,hp:number,mesh:T.Group,timer:number,attention:EnemyAttention};
type Shot=InkFlight&{life:number;enemy:boolean;droplet:boolean;distance:number;nextDrip:number;mesh:T.Mesh|null};
let enemies:Enemy[]=[];let shots:Shot[]=[];
const inkStream=new InkStream();scene.add(inkStream.mesh);
let particles:{mesh:T.Mesh,vx:number,vy:number,life:number}[]=[];
let elapsed=0,active=false,complete=false,invuln=0,cooldown=0,checkpoint=0,deaths=0,keys=new Set<string>();
const jumpInput=new JumpInput(),mouseChord=new MouseChord();
const firing=()=>mouseChord.firing(performance.now())||pad.fire;
function clearInput(){keys.clear();mouseChord.clear();jumpInput.cancel();p.charge=0;p.rollInput.reverseTime=0;p.rollInput.wallJumpTime=0;}
const padTracker=new PadTracker();let pad:PadInput={...EMPTY_PAD},inputMode:'keyboard'|'gamepad'='keyboard',padConnected=false,padId='',padMapping='',padAim=new T.Vector2(1,0),padHasAim=false;
let centerAimDirection:-1|1|null=null,waitForStickNeutral=false;
let pointer=new T.Vector2(.65,0),aim=new T.Vector2(1,0),target=new T.Vector3(),cameraX=8,cameraY=3;
const checkpoints=[{x:1,y:0},{x:35,y:7},{x:69,y:12}];
const stages=[{x:0,name:'01 / ACCELERATION',tip:'Swim with Shift. Reverse + Space to roll. Swim briefly after landing before rolling again.'},{x:15,name:'02 / WALL TRAVERSAL',tip:'Paint and swim up the wall. Flick away + Space to wall roll.'},{x:34,name:'03 / MOMENTUM GAP',tip:'Checkpoint saved. Ink the deck, swim and jump.'},{x:52,name:'04 / SURGE TRIAL',tip:'Swim up the wall. Hold Space to charge, then release to surge.'},{x:68,name:'05 / SECURITY DRONE',tip:'Hide in friendly ink to duck bullets and lose the drone. Release Shift to fire.'},{x:83,name:'06 / EXTRACTION',tip:'Clear the last gap and reach the beacon.'}];
function textSprite(text:string,color='#fff7df',size=1.25){const c=document.createElement('canvas');c.width=768;c.height=128;const ctx=c.getContext('2d')!;ctx.font='italic 1000 53px Arial';ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeStyle='#38263f';ctx.lineWidth=9;ctx.strokeText(text,384,64);ctx.fillText(text,384,64);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;const spr=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));spr.scale.set(size*6,size,1);return spr;}
function sign(label:string,x:number,y:number){
 const c=document.createElement('canvas');c.width=640;c.height=160;const g=c.getContext('2d')!;
 g.fillStyle='#142b38';g.beginPath();g.moveTo(10,10);g.lineTo(630,10);g.lineTo(600,150);g.lineTo(10,150);g.closePath();g.fill();g.strokeStyle='#e9bd65';g.lineWidth=6;g.stroke();
 g.fillStyle='#35d8ba';g.fillRect(22,28,12,104);g.fillStyle='#f4e6c5';g.font='900 44px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText(label,320,80,540);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;const m=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false});const sign=mesh(new T.PlaneGeometry(4.6,1.15),m,x,y,-1.45);group.add(sign);
}
function drawInk(b:Block){const g=paintGroups.get(b)!;for(const obj of g.children){if(obj instanceof T.Mesh&&obj.userData.inkFront){const m=obj.material as T.MeshBasicMaterial;m.map?.dispose();m.dispose();obj.geometry.dispose();}}g.clear();
 const faces:Face[]=['top','bottom','left','right'];
 for(const f of faces){const a=b.ink[f];let i=0;while(i<a.length){if(!a[i]){i++;continue}let j=i+1;while(j<a.length&&a[j]===a[i])j++;const mat=inkMats[a[i]]!,start=i*CELL,len=Math.min((j-i)*CELL,(f==='top'||f==='bottom'?b.w:b.h)-start),mid=start+len/2;
 if(f==='top'||f==='bottom'){const y=f==='top'?b.y+b.h+.045:b.y-.045;g.add(cube(mat,b.x+mid,y,0,len,.10,2.9));}
 else {const x=f==='left'?b.x-.045:b.x+b.w+.045;g.add(cube(mat,x,b.y+mid,0,.10,len,2.9));}
 i=j;}}batch(g);
 const front=new T.Mesh(new T.PlaneGeometry(b.w,b.h),paintedFace(b,CELL));front.position.set(b.x+b.w/2,b.y+b.h/2,1.61);front.userData.inkFront=true;g.add(front);
}
function makeBlock(b:Block){
 const ix=bs.indexOf(b);group.add(cube(steel,b.x+b.w/2,b.y+b.h/2,0,b.w,b.h,2.9));
 const face=new T.Mesh(new T.PlaneGeometry(b.w-.05,b.h-.04),chamberPanel(ix,b.w,b.h));face.position.set(b.x+b.w/2,b.y+b.h/2,1.48);group.add(face);
 group.add(cube(trim,b.x+b.w/2,b.y+b.h-.035,1.48,b.w,.075,.16),cube(trim,b.x+b.w/2,b.y+.035,1.48,b.w,.075,.16));
 const g=new T.Group();paintGroups.set(b,g);group.add(g);drawInk(b);}
const droneMat=droneArt();
function makeEnemy(x:number,y:number):Enemy{const e=new T.Group();e.add(mesh(new T.PlaneGeometry(1.42,1.14),droneMat,0,.56,1.55));e.position.set(x,y,0);group.add(e);return{x,y,hp:5,mesh:e,timer:.7,attention:enemyAttention()};}
function beacon(x:number,y:number){group.add(cube(trim,x,y+.08,0,1.4,.16,1.4),cube(teal,x,y+1,0,.13,2,.13));const ring=mesh(new T.TorusGeometry(.5,.055,10,32),teal,x,y+1.65,0);group.add(ring);}
function rebuild(){group.clear();paintGroups.clear();bs=level();bs.forEach(makeBlock);sign('ACCELERATION',6,2.5);sign('SURGE PRACTICE',-1,4.4);sign('PAINT + CLIMB',25,3.1);sign('CHECKPOINT 01',39,9.1);sign('SURGE TRIAL',59,9.3);sign('CHECKPOINT 02',72,14.6);sign('EXTRACTION',99,15);beacon(35,7);beacon(69,12);beacon(101,12);enemies=[makeEnemy(44,7),makeEnemy(78,12),makeEnemy(94,12)];batch(group);for(const s of shots)if(s.mesh)scene.remove(s.mesh);shots=[];for(const s of particles)scene.remove(s.mesh);particles=[];}
function toast(s:string){el('toast').textContent=s;el('toast').style.opacity='1';clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>el('toast').style.opacity='0',1900);}let toastTimer=0;
const styleSelect=el('gameStyle') as HTMLSelectElement;
function setStyle(style:GameStyle){gameStyle=style;styleSelect.value=style;el('game').dataset.style=style;actors.setInkling(style==='inkling');el('sprite-credit').hidden=style!=='inkling';toast(styleNames[style]);}
styleSelect.addEventListener('change',()=>{setStyle(styleSelect.value as GameStyle);styleSelect.blur();});
setStyle('inkling');

function respawn(){const cp=checkpoints[checkpoint];p=player(cp.x,cp.y+.02);centerAimDirection=null;padHasAim=false;waitForStickNeutral=false;invuln=1.2;cooldown=0;for(const e of enemies){e.attention=enemyAttention();e.timer=.7;}for(const s of shots)if(s.mesh)scene.remove(s.mesh);shots=[];clearInput();cameraX=cp.x+6;cameraY=cp.y+3.5;}
function reset(){checkpoint=0;deaths=0;elapsed=0;complete=false;rebuild();respawn();active=true;el('overlay').hidden=true;toast('LAB RESET');}
function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;renderer.setSize(w,h,false);viewH=closeView?7.6:10.8;viewW=viewH*w/h;camera.left=-viewW/2;camera.right=viewW/2;camera.top=viewH/2;camera.bottom=-viewH/2;camera.updateProjectionMatrix();}
window.addEventListener('resize',resize);resize();rebuild();respawn();
function updateAim(){
 if(p.rollDirection!==null||centerAimDirection!==null){
  if(p.rollDirection===null&&inputMode==='gamepad'){
   if(!pad.aiming)waitForStickNeutral=false;
   else if(!waitForStickNeutral)centerAimDirection=null;
  }
  const direction=p.rollDirection??centerAimDirection;
  if(direction!==null){
   aim.set(direction,0);padAim.copy(aim);padHasAim=true;
   target.set(p.x+direction*3.2,p.y+.73,0);return;
  }
 }
 if(inputMode==='gamepad'){if(pad.aiming){padAim.set(pad.aimX,pad.aimY).normalize();padHasAim=true;}if(!padHasAim)padAim.set(p.facing,0);aim.copy(padAim);target.set(p.x+aim.x*3.2,p.y+.73+aim.y*3.2,0);return;}
 const v=new T.Vector3(pointer.x,pointer.y,0);v.unproject(camera);const dir=camera.getWorldDirection(new T.Vector3());v.addScaledVector(dir,-v.z/dir.z);target.copy(v);aim.set(v.x-p.x,v.y-p.y-.73).normalize();}
function spawnShot(x:number,y:number,vx:number,vy:number,enemy:boolean,droplet=false){
 const m=enemy?inkEffect(true,'drop',.43,.25):null;
 if(m){m.position.set(x,y,2.1);m.rotation.z=Math.atan2(vy,vx);scene.add(m);}
 shots.push({x,y,vx,vy,age:0,life:enemy?3:INK_LIFETIME,enemy,droplet,distance:0,nextDrip:.3,mesh:m});
}
function playerMuzzle(facing:number,preparing=false){
 const offset=actors.muzzle(facing,preparing,Math.abs(p.vx)>.3);
 return {x:p.x+offset.x,y:p.y+offset.y};
}
function playerShotDirection(origin:{x:number;y:number}){
 if(inputMode==='gamepad'||p.rollDirection!==null||centerAimDirection!==null)return aim;
 const direction=new T.Vector2(target.x-origin.x,target.y-origin.y);
 return direction.lengthSq()>.0001?direction.normalize():aim;
}
function paintImpact(hit:NonNullable<ReturnType<typeof hitBlock>>,enemy:boolean,droplet:boolean){
 const before=hit.b.ink[hit.face].join('');
 paint(hit.b,hit.face,hit.at,enemy?.65:droplet?INK_DRIP_RADIUS:1.05,enemy?2:1);
 if(before!==hit.b.ink[hit.face].join(''))drawInk(hit.b);
 if(!droplet)burst(hit.x,hit.y,enemy);
}
function firePlayer(){
 const facing=combatPose(p.facing,aim.x,aim.y,true).facing;
 const origin=playerMuzzle(facing,true),direction=playerShotDirection(origin);
 const blocked=hitBlock(bs,p.x,p.y+.73,origin.x,origin.y);
 if(blocked)paintImpact(blocked,false,false);
 else fire(origin.x,origin.y,direction.x,direction.y);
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
  spawnShot(s.x+(nx-s.x)*t,s.y+(ny-s.y)*t,s.vx*.035,Math.min(0,s.vy*.15),false,true);
  s.nextDrip+=INK_DRIP_SPACING;
 }
 s.distance=end;
}
function burst(x:number,y:number,enemy=false){for(let i=0;i<8;i++){const sz=.13+rand(i)*.22;const m=inkEffect(enemy,i===0?'hit':'drop',sz,sz);m.position.set(x,y,2.3);m.rotation.z=rand(i+10)*6.28;scene.add(m);particles.push({mesh:m,vx:(rand(i+2)-.5)*5,vy:rand(i+30)*4,life:.3+rand(i+1)*.23});}}
function damage(){if(p.rollArmor>0||p.surgeArmor>0){burst(p.x,p.y+.35);return;}if(invuln>0)return;p.health-=25;invuln=.85;burst(p.x,p.y+.5,true);if(p.health<=0)p.dead=true;}
const pressed=(...names:string[])=>names.some(n=>keys.has(n));
function sim(dt:number){
 elapsed+=dt;invuln=Math.max(0,invuln-dt);cooldown-=dt;
 const keyboardMove=Number(pressed('KeyD','ArrowRight'))-Number(pressed('KeyA','ArrowLeft'));
 const input={move:keyboardMove||pad.move,up:pressed('KeyW','ArrowUp')||pad.up,down:pressed('KeyS','ArrowDown')||pad.down,fluid:pressed('ShiftLeft','ShiftRight','KeyE')||pad.fluid,...jumpInput.consume()};
 const previousCharge=p.charge,previousRoll=p.rollDirection,previousFacing=p.facing,hadSurgeArmor=p.surgeArmor>0;step(p,input,bs,dt);
 if(previousRoll===null&&p.rollDirection!==null){
  centerAimDirection=p.rollDirection;waitForStickNeutral=pad.aiming;
  burst(p.x,p.y+.12);toast('SQUID ROLL!');
 }else if(previousRoll!==null&&p.rollDirection===null){
  centerAimDirection=p.facing;waitForStickNeutral=pad.aiming;
 }else if(previousRoll===null&&p.rollDirection===null&&previousFacing!==p.facing&&(inputMode!=='gamepad'||!pad.aiming)){
  // A turn restores the forward aim when the right stick is neutral.
  // An intentional right-stick deflection continues to control the weapon.
  centerAimDirection=p.facing;
  waitForStickNeutral=false;
 }
 if(!hadSurgeArmor&&p.surgeArmor>0){burst(p.x,p.y+.35);toast('SURGE ARMOR!');}
 if(input.jumpReleased&&previousCharge>0&&p.vy>9){burst(p.x,p.y+.3);surgeFlash=1;toast('SQUID SURGE!');}if(p.ground&&p.ground.ink.top[Math.floor((p.x-p.ground.x)/CELL)]===2){p.vx*=.96;}
 updateAim();
 if(firing()&&!p.fluid&&cooldown<=0&&p.ink>=3.2){p.ink-=3.2;cooldown=.105;firePlayer();}
 for(const e of enemies){
  if(e.hp<=0)continue;
  const target=enemyTarget(e.attention,e.x,e.y,p,dt);
  e.timer-=dt;
  e.mesh.position.y=e.y+Math.sin(elapsed*3+e.x)*.09;
  if(target&&e.timer<0){
   const dx=target.x-e.x,dy=target.y-e.y-.55,d=Math.hypot(dx,dy)||1;
   fire(e.x+Math.sign(dx)*.7,e.y+.55,dx/d,dy/d,true);e.timer=1.45;
  }
 }
 for(let i=shots.length-1;i>=0;i--){
 const s=shots[i];
 const next=s.enemy?{x:s.x+s.vx*dt,y:s.y+s.vy*dt}:advanceInk(s,dt,s.droplet);
 const nx=next.x,ny=next.y;
 s.life-=dt;
 if(s.enemy)s.vy-=dt*.7;
 let kill=s.life<=0;const hit=hitBlock(bs,s.x,s.y,nx,ny);
 if(hit){paintImpact(hit,s.enemy,s.droplet);kill=true;}
 if(!kill){if(s.enemy&&enemyBulletHits(p,nx,ny)){damage();kill=true;}else if(!s.enemy&&!s.droplet){for(const e of enemies){if(e.hp>0&&Math.abs(nx-e.x)<.65&&Math.abs(ny-e.y-.5)<.65){e.hp--;burst(nx,ny);if(e.hp===0){e.mesh.visible=false;toast('SECURITY DRONE DISABLED');}kill=true;break;}}}}
 if(kill){if(s.mesh){scene.remove(s.mesh);s.mesh.geometry.dispose();(s.mesh.material as T.Material).dispose();}shots.splice(i,1);}
 else{if(!s.enemy&&!s.droplet)shedInk(s,nx,ny);s.x=nx;s.y=ny;if(s.mesh){s.mesh.position.set(nx,ny,2.1);s.mesh.rotation.z=Math.atan2(s.vy,s.vx);}}}
 for(let i=particles.length-1;i>=0;i--){const s=particles[i];s.life-=dt;s.vy-=11*dt;s.mesh.position.x+=s.vx*dt;s.mesh.position.y+=s.vy*dt;s.mesh.rotation.z+=dt*3;s.mesh.scale.multiplyScalar(.985);if(s.life<=0){scene.remove(s.mesh);s.mesh.geometry.dispose();(s.mesh.material as T.Material).dispose();particles.splice(i,1);}}
 if(p.dead){deaths++;respawn();toast('RECONSTITUTED AT CHECKPOINT');}
 if(checkpoint===0&&p.x>34.5&&p.y>=6.9){checkpoint=1;toast('CHECKPOINT 01 SAVED');}
 if(checkpoint===1&&p.x>68.5&&p.y>=11.9){checkpoint=2;toast('CHECKPOINT 02 SAVED');}
 if(p.x>100&&p.y>=11.8){complete=true;active=false;el('overlay').hidden=false;el('overlay').querySelector('h1')!.innerHTML='LAB <span>CLEARED</span>';el('overlay').querySelector('p')!.textContent='Run complete · '+elapsed.toFixed(1)+' seconds · '+deaths+' reconstitutions · '+enemies.filter(e=>e.hp===0).length+'/3 drones disabled';el('start').textContent='RUN AGAIN';}
}
function controlsHud(){
 const connected=el('padstatus');connected.textContent=padConnected?(padMapping==='standard'?'CONTROLLER CONNECTED':'CONTROLLER • CHECK MAPPING'):'CONTROLLER NOT CONNECTED';
 connected.dataset.connected=String(padConnected);connected.title=padConnected?padId:'Connect a controller, then press any button.';
 const gp=inputMode==='gamepad';el('keyboardkeys').hidden=gp;el('gamepadkeys').hidden=!gp;
 const subtitle=el('controls-note');subtitle.textContent=padConnected?'Controller connected • Press + or B to begin':'Keyboard + mouse or gamepad • Press a controller button to connect';
}
const gamepadTips=['Hold ZL and swim fast. Flick back + B. Swim briefly after landing before rolling again.','Paint and swim up the wall. Flick away + B to wall roll.','Checkpoint saved. Ink the deck, swim and jump.','Swim up the wall. Hold B to charge, then release to surge.','Hide in friendly ink to duck bullets and lose the drone. Release ZL to fire with ZR.','Clear the last gap and reach the beacon.'];
function hud(){controlsHud();const stage=[...stages].reverse().find(s=>p.x>=s.x)||stages[0];el('stage').textContent=p.x<-.5?'SURGE PRACTICE':stage.name;el('tip').textContent=p.x<-.5?(inputMode==='gamepad'?'Swim up the wall. Hold B to charge a surge; flick away + B to roll.':'Swim up the wall. Hold Space to charge; flick away + Space to roll.'):(inputMode==='gamepad'?gamepadTips[stages.indexOf(stage)]:stage.tip);el('ink').style.width=p.ink+'%';el('inknum').textContent=Math.round(p.ink)+'%';el('hp').style.width=p.health+'%';el('hpnum').textContent=p.health+'%';el('speed').textContent=Math.hypot(p.vx,p.vy).toFixed(1)+' m/s';el('speedbar').style.width=Math.min(100,Math.abs(p.vx)*100/13)+'%';el('progress').querySelector('i')!.style.width=Math.max(0,Math.min(100,p.x))+'%';el('state').textContent=p.surgeArmor>0?'SURGE ARMOR':p.rollArmor>0?'ROLL ARMOR':p.rollTime>0?'SQUID ROLL':p.rollRecovery>0&&p.fluid&&p.ground?'ROLL RECOVERY':p.charge>0?'CHARGING':p.fluid&&p.wall?'WALL SWIM':p.fluid?(submerged(p)?'SUBMERGED':'FLUID FORM'):'RUNNER';el('chargebox').hidden=p.charge<=0;el('charge').style.width=p.charge*100+'%';}
function pollController(){
 let device:Gamepad|null=null;
 try{device=Array.from(navigator.getGamepads?.()||[]).find(g=>g?.connected)??null;}catch{}
 const next=padTracker.update(device);
 padConnected=next.connected;padId=device?.id||'';padMapping=isSwitch2ProRaw(device)?'standard':device?.mapping||'';
 if(next.changed&&!next.connected){if(inputMode==='gamepad'){inputMode='keyboard';p.charge=0;jumpInput.cancel('pad');}padHasAim=false;}
 if(next.activity){if(inputMode==='keyboard'){padHasAim=false;}inputMode='gamepad';}
 pad=next;
 if(!document.hasFocus()){pad={...EMPTY_PAD};clearInput();return;}
 if(next.pausePressed){toggle();return;}
 if(!active){if(next.jumpPressed){if(complete)reset();else{active=true;el('overlay').hidden=true;}}return;}
 if(next.checkpointPressed){respawn();toast('CHECKPOINT RELOADED');}
 if(next.connected)jumpInput.set('pad',next.jump);else if(next.changed)jumpInput.cancel('pad');
}
function toggle(){if(complete){reset();return}active=!active;el('overlay').hidden=active;if(!active){el('overlay').querySelector('h1')!.innerHTML='LAB <span>PAUSED</span>';el('overlay').querySelector('p')!.textContent='Take a breath. Your progress is preserved.';el('start').textContent='RESUME LAB';}clearInput();}
el('start').addEventListener('click',()=>{if(complete){reset();return}active=true;el('overlay').hidden=true;});el('pause').onclick=toggle;el('reset').onclick=reset;
window.addEventListener('keydown',e=>{inputMode='keyboard';if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.code==='Escape'&&!e.repeat){toggle();return;}if(e.code==='KeyV'&&!e.repeat){setStyle(gameStyles[(gameStyles.indexOf(gameStyle)+1)%gameStyles.length]);return;}if(e.code==='KeyC'&&!e.repeat){closeView=!closeView;resize();toast(closeView?'CLOSE CAMERA':'STANDARD CAMERA');return;}if(e.code==='KeyR'&&!e.repeat&&active){respawn();toast('CHECKPOINT RELOADED');return}if(e.code==='Space'&&active)jumpInput.set('space',true);keys.add(e.code);});
window.addEventListener('keyup',e=>{if(e.code==='Space')jumpInput.set('space',false);keys.delete(e.code);});window.addEventListener('blur',()=>{clearInput();});
function mousePosition(e:MouseEvent){
 inputMode='keyboard';
 const r=canvas.getBoundingClientRect();
 const x=(e.clientX-r.left)/r.width*2-1,y=-(e.clientY-r.top)/r.height*2+1;
 if(p.rollDirection===null&&(Math.abs(x-pointer.x)>.0001||Math.abs(y-pointer.y)>.0001))centerAimDirection=null;
 pointer.set(x,y);
}
function mouseButtons(e:MouseEvent){mouseChord.update(e.buttons,performance.now());jumpInput.set('mouse',mouseChord.jump);}
canvas.addEventListener('mousemove',e=>{mousePosition(e);});
canvas.addEventListener('mousedown',e=>{if(e.button===0||e.button===2){e.preventDefault();mousePosition(e);if(active)mouseButtons(e);}});
window.addEventListener('mouseup',e=>{if(active)mouseButtons(e);else mouseChord.clear();});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointercancel',()=>{mouseChord.clear();jumpInput.cancel('mouse');p.charge=0;});
const reticle=new T.Group();const retMat=new T.MeshBasicMaterial({color:0xe0fff7,transparent:true,opacity:.75,depthTest:false});reticle.add(mesh(new T.RingGeometry(.12,.155,24),retMat),cube(retMat,0,0,0,.045,.045,.01));reticle.position.z=2;scene.add(reticle);
const wake=new T.Group();scene.add(wake);
const wakeMats=[new T.MeshBasicMaterial({color:0x087b78,transparent:true,opacity:.85,depthWrite:false,side:T.DoubleSide}),new T.MeshBasicMaterial({color:0xb5ffdc,transparent:true,opacity:.8,depthWrite:false,side:T.DoubleSide})];
for(let i=0;i<4;i++){const ring=new T.Mesh(new T.RingGeometry(.26,.32,36),wakeMats[i%2]);ring.position.x=-(i*.29);ring.scale.set(1+i*.25,.27,1);wake.add(ring);}

function updateWake(now:number){
 const sub=submerged(p);wake.visible=sub;
 if(!sub)return;
 actors.fluid.visible=false;
 const w=p.wall&&!p.ground?p.wall:null;const d=p.facing;
 wake.position.set(p.x,p.y+.07,1.65);wake.rotation.z=w?(w.face==='left'?Math.PI/2:-Math.PI/2):0;
 if(w){wake.position.x=w.face==='left'?w.b.x-.06:w.b.x+w.b.w+.06;wake.position.y=p.y+.35;}
 wake.scale.x=w?1:d;
 for(let i=0;i<wake.children.length;i++){const m=wake.children[i];const pulse=(now*.0025+i*.25)%1;m.scale.set(.6+pulse*.75,.15+pulse*.13,1);m.position.x=-i*.22-pulse*.12;}
}
let surgeFlash=0;
const speedFX=new T.Group();scene.add(speedFX);
const streaks=Array.from({length:7},(_,i)=>{const m=inkEffect(false,'speed',.9,.13);speedFX.add(m);return m;});
const surgeRing=new T.Mesh(new T.RingGeometry(.32,.40,32),new T.MeshBasicMaterial({color:0xbafbe0,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false,toneMapped:false}));scene.add(surgeRing);
const rollShield=new T.Mesh(new T.RingGeometry(.44,.49,40),new T.MeshBasicMaterial({color:0xffe4a3,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false,toneMapped:false}));
scene.add(rollShield);
function kineticFX(dt:number,now:number){
 const velocity=Math.hypot(p.vx,p.vy);surgeFlash=Math.max(0,surgeFlash-dt*2.5);
 speedFX.visible=active&&(velocity>7||p.charge>.15||surgeFlash>0);
 speedFX.position.set(p.x,p.y+(p.fluid?.27:.65),2.12);
 speedFX.rotation.z=Math.atan2(p.vy,p.vx||p.facing);
 for(let i=0;i<streaks.length;i++){
  const m=streaks[i],t=(now*.0017+i*.161)%1;
  if(p.rollTime>0){
   const phase=Math.min(1,(1-p.rollTime/ROLL_DURATION)/.8)*Math.PI*2-i*.95;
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
 surgeRing.visible=p.charge>0||surgeFlash>0;surgeRing.position.set(p.x,p.y+.3,2.2);
 const r=p.charge>0?.8+p.charge*.65:1+(1-surgeFlash)*3;surgeRing.scale.setScalar(r);(surgeRing.material as T.MeshBasicMaterial).opacity=p.charge>0?.2+p.charge*.65:surgeFlash;
 rollShield.visible=p.rollArmor>0||p.surgeArmor>0;
 rollShield.position.set(p.x,p.y+.34,2.4);
 const protection=Math.max(p.rollArmor/ROLL_ARMOR,p.surgeArmor/SURGE_ARMOR);
 (rollShield.material as T.MeshBasicMaterial).color.setHex(p.surgeArmor>0?0xbafbe0:0xffe4a3);
 rollShield.scale.setScalar(1+(1-protection)*.35);
 (rollShield.material as T.MeshBasicMaterial).opacity=.25+.7*protection;
}
let last=performance.now(),acc=0,hudTick=0;
function frame(now:number){const dt=Math.min(.15,(now-last)/1000);last=now;pollController();if(active){acc+=dt;while(acc>=1/120){sim(1/120);acc-=1/120;}}else acc=0;
 const cx=p.x+Math.min(4.1,viewW*.20),cy=p.y+2.25;cameraX+=(cx-cameraX)*Math.min(1,dt*5);cameraY+=(cy-cameraY)*Math.min(1,dt*5);
 camera.position.set(cameraX,cameraY,26);camera.lookAt(cameraX,cameraY,0);chamber.update(cameraX,cameraY);camera.updateMatrixWorld();updateAim();reticle.position.set(target.x,target.y,3);reticle.visible=active&&!p.fluid;
 const combat=combatPose(p.facing,aim.x,aim.y,firing()&&!p.fluid);actors.group.position.set(p.x,p.y,.35);actors.group.visible=invuln<=0||Math.floor(now/80)%2===0;actors.runner.visible=!p.fluid;actors.fluid.visible=p.fluid;actors.animate({dt,time:elapsed,vx:p.vx,vy:p.vy,grounded:!!p.ground,facing:combat.facing,shooting:firing(),aimX:combat.aimX,aimY:combat.aimY,visible:!p.fluid,rollProgress:p.rollTime>0?1-p.rollTime/ROLL_DURATION:null,rollHeading:Math.atan2(p.vy,p.vx||p.facing)},p.charge>0);actors.fluid.scale.x=p.facing;actors.fluid.rotation.z=p.wall&&(pressed('KeyW','ArrowUp','KeyS','ArrowDown')||pad.up||pad.down||(p.wall.face==='left'?(pressed('KeyD','ArrowRight')||pad.move>.08):(pressed('KeyA','ArrowLeft')||pad.move<-.08)))?(p.wall.face==='left'?Math.PI/2:-Math.PI/2):Math.max(-.4,Math.min(.4,p.vy*.03));if(p.rollTime>0){
  // FriendAlias's new axial frames turn independently and aim down the arc.
  // The anime fluid sprite follows the same arc.
  if(gameStyle==='inkling'){actors.fluid.scale.x=1;actors.fluid.rotation.z=0;}
  else actors.fluid.rotation.z=Math.atan2(p.vy,Math.abs(p.vx)||1)*(p.facing>0?1:-1);
 }
 actors.fluid.scale.y=1;
 if(!p.fluid&&(inputMode==='gamepad'||centerAimDirection!==null||p.rollDirection!==null)){
  const barrel=playerMuzzle(combat.facing);
  target.set(barrel.x+aim.x*3.2,barrel.y+aim.y*3.2,0);
  reticle.position.set(target.x,target.y,3);
 }
 updateWake(now);kineticFX(dt,now);const origin=playerMuzzle(combat.facing);
 const direction=playerShotDirection(origin);
 const muzzle=!p.fluid&&cooldown>.035?{...origin,dx:direction.x,dy:direction.y,amount:(cooldown-.035)/.07}:null;
 inkStream.update(shots.filter(s=>!s.enemy&&!s.droplet),cameraX,cameraY,viewW,viewH,muzzle);if(now-hudTick>75){hud();hudTick=now;}renderer.render(scene,camera);requestAnimationFrame(frame);}
requestAnimationFrame(frame);
