/** Particles, the swimming wake, speed streaks and the armor bubble. */
import {protectionBubble} from '../spawn-shield';
import {inkEffect} from '../chamber-art';
import {submerged} from '../enemy';
import * as T from 'three';
import {HALF,ROLL_ARMOR,SURGE_ARMOR} from '../physics';
import {FRIENDLY_INK} from '../ink-palette';
import {scene,actors,modelLook} from './stage';
import {basic} from '../art';
import {mesh} from '../actors';
import {friendlyPalette} from './paint';
import {drawDepth} from './camera';
import {game,p,rand,type News} from '../sim/state';
import {bs} from '../sim/contacts';
import {display} from './display';

type Of<Type extends News['type']>=Extract<News,{type:Type}>;
export function burstFX({x,y,z,enemy,palette}:Of<'burst'>){
 for(let i=0;i<8;i++){
  const sz=.13+rand(i)*.22;
  const m=inkEffect(enemy,i===0?'hit':'drop',sz,sz,palette);
  m.position.set(x,y,z+.12);
  m.rotation.z=rand(i+10)*6.28;
  scene.add(m);
  display.particles.push({mesh:m,vx:(rand(i+2)-.5)*5,vy:rand(i+30)*4,life:.3+rand(i+1)*.23});
 }
}
export function flashFX({x,y,size}:Of<'flash'>){
 const flash=inkEffect(true,'hit',size,size*.75);flash.position.set(x,y,2.45);scene.add(flash);
 display.particles.push({mesh:flash,vx:0,vy:.7,life:.16});
}
export function blastFX({x,y,z,hostile}:Of<'blast'>){
 const flash=inkEffect(hostile,'hit',hostile?3.8:6,hostile?3.8:6,friendlyPalette);
 flash.position.set(x,y+.35,z+2.5);scene.add(flash);display.particles.push({mesh:flash,vx:0,vy:1,life:.27});
 for(let i=0;i<9;i++){
  const angle=i*Math.PI/4,drop=inkEffect(hostile,'drop',.38+rand(i)*.45,.26+rand(i+7)*.24,friendlyPalette);
  drop.position.set(x,y+.3,z+2.4);drop.rotation.z=angle;scene.add(drop);
  display.particles.push({mesh:drop,vx:Math.cos(angle)*5,vy:Math.sin(angle)*4+2,life:.32+rand(i)*.16});
 }
}
/** A boss loses one of its guns. */
export function cannonFX({x,y,direction,slot}:Of<'cannon'>){
 for(let i=0;i<14;i++){
  const size=.12+rand(i+slot*20)*.21,material=basic(i%3===0?0x302833:i%3===1?0xffb545:0xe56b2e);
  const chunk=mesh(new T.PlaneGeometry(size,size*.58),material,x,y,2.5);
  chunk.rotation.z=rand(i+2)*6.28;scene.add(chunk);
  display.particles.push({mesh:chunk,vx:(rand(i+8)-.5)*9+direction*2,vy:2+rand(i+13)*5,life:.4+rand(i+22)*.45});
 }
}
export function clearParticles(){
 for(const {mesh} of display.particles)scene.remove(mesh);
 display.particles=[];
}
export function updateParticles(dt:number){
 for(let i=display.particles.length-1;i>=0;i--){
  const s=display.particles[i];
  s.life-=dt;
  s.vy-=11*dt;
  s.mesh.position.x+=s.vx*dt;
  s.mesh.position.y+=s.vy*dt;
  s.mesh.rotation.z+=dt*3;
  s.mesh.scale.multiplyScalar(.985**(dt*120));
  if(s.life<=0){scene.remove(s.mesh);s.mesh.geometry.dispose();(s.mesh.material as T.Material).dispose();display.particles.splice(i,1);}
 }
}
const wake=new T.Group();
scene.add(wake);
export const wakeMats=[new T.MeshBasicMaterial({color:FRIENDLY_INK.dark,transparent:true,opacity:.85,depthWrite:false,side:T.DoubleSide}),
 new T.MeshBasicMaterial({color:FRIENDLY_INK.light,transparent:true,opacity:.8,depthWrite:false,side:T.DoubleSide})];
for(let i=0;i<4;i++){
 const ring=new T.Mesh(new T.RingGeometry(.26,.32,36),wakeMats[i%2]);
 ring.position.x=-(i*.29);
 ring.scale.set(1+i*.25,.27,1);
 wake.add(ring);
}

export function updateWake(now:number,peeking:boolean){
 const sub=!peeking&&!p.dead&&!p.charge&&p.surgeCrest===null&&submerged(p);wake.visible=sub;
 if(!sub)return;
 actors.fluid.visible=false;
 const w=p.wall&&!p.ground?p.wall:null;const d=p.facing;
 wake.position.set(p.x,p.y+.07,drawDepth());wake.rotation.z=w?(w.face==='left'?Math.PI/2:-Math.PI/2):0;
 if(w){wake.position.x=w.face==='left'?w.b.x-.12:w.b.x+w.b.w+.12;wake.position.y=p.y+.35;}
 wake.scale.x=w?1:d;
 for(let i=0;i<wake.children.length;i++){
  const m=wake.children[i];
  const pulse=(now*.0025+i*.25)%1;
  m.scale.set(.6+pulse*.75,.15+pulse*.13,1);
  m.position.x=-i*.22-pulse*.12;
 }
}
const speedFX=new T.Group();
scene.add(speedFX);
const streaks=Array.from({length:7},(_,i)=>{const m=inkEffect(false,'speed',.9,.13);speedFX.add(m);return m;});
const rollShield=protectionBubble(modelLook);
scene.add(rollShield.mesh);
export function kineticFX(dt:number,now:number){
 const velocity=Math.hypot(p.vx,p.vy);display.surgeFlash=Math.max(0,display.surgeFlash-dt*2.5);
 speedFX.visible=game.active&&(velocity>7||p.charge>.15||display.surgeFlash>0);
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
 rollShield.flicker.value=display.surgeFlash*.32;
}
export function distanceToLanding(){
 if(p.ground||p.vy>=0)return undefined;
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
