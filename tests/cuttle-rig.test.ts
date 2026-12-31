import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {Color,Group,Mesh,Vector3} from 'three';
import {MToonMaterial} from '@pixiv/three-vrm-materials-mtoon';
import {FRIENDLY_INK} from '../src/ink-palette.ts';
import {loadWorkshopClip} from '../src/inkling-workshop.ts';
import {fetchLiveCuttle} from '../src/cuttle-live.ts';
import {solveLimb} from '../src/cuttle-gait.ts';
import {block,player} from '../src/physics.ts';
import {heldWeapon,stepWeapon,weaponMuzzle} from '../src/weapon-pose.ts';

test('a bent knee points forward and keeps both bone lengths',()=>{
 const hip=new Vector3(0,.63,0);
 const pose=solveLimb(hip,new Vector3(0,.11,.08),.284,.315,new Vector3(0,0,1));
 assert.ok(pose.knee.z>pose.ankle.z);
 assert.ok(Math.abs(pose.knee.distanceTo(hip)-.284)<1e-6);
 assert.ok(Math.abs(pose.ankle.distanceTo(pose.knee)-.315)<1e-6);
});

test('Inkling Girl follows the live poses and switches to her own articulated squid',async()=>{
 Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:8,height:8,close(){}})});
 const read=async(path:string)=>readFile(new URL('../public/characters/'+path,import.meta.url));
 let rig:Awaited<ReturnType<typeof fetchLiveCuttle>>;
 const fetchAsset=globalThis.fetch;
 let damageWalk,runClip;
 try{
  globalThis.fetch=async path=>String(path).startsWith('/characters/')
   ?new Response(await read(String(path).replace('/characters/','')))
   :fetchAsset(path);
  rig=await fetchLiveCuttle();
  await rig.loadInkling();
  damageWalk=await loadWorkshopClip('walkdamage');
  runClip=await loadWorkshopClip('runhold_shtr');
 }finally{globalThis.fetch=fetchAsset;}
 const tankInk=rig.group.getObjectByName('Ink_Back_low__M_Ink');
 assert.ok(tankInk instanceof Mesh&&tankInk.morphTargetInfluences);
 rig.setInk(40);
 assert.equal(tankInk.morphTargetInfluences[0],.6);
 rig.setInk(0);
 assert.equal(tankInk.visible,false);
 rig.setInk(100);
 assert.equal(tankInk.visible,true);
 const input={dt:1/120,vx:0,vy:0,grounded:true,facing:1};
 const joint=(name:string)=>rig.model.worldToLocal(rig.group.getObjectByName(name)!.getWorldPosition(new Vector3()));
 const skull=rig.group.getObjectByName('Spine_1')!.getObjectByName('Head')!;
 const head=()=>rig.model.worldToLocal(skull.getWorldPosition(new Vector3()));
 const stance={...input,hostileFooting:true};
 rig.previewWorkshop(damageWalk,0);
 const spread=()=>joint('Ankle_L').sub(joint('Ankle_R')).setY(0).length();
 const originalSpread=spread();
 rig.show({row:'idle',index:0},stance);
 assert.ok(Math.abs(spread()/originalSpread-.82)<.001);
 const feet=['Ankle_L','Ankle_R'].map(name=>({name,start:joint(name)}));
 const lifted=head();
 for(let i=1;i<=186;i++){
  rig.show({row:'idle',index:0},stance);
  for(const {name,start} of feet)assert.ok(joint(name).distanceTo(start)<1e-5);
  if(i===93)assert.ok(head().distanceTo(lifted)>.15);
 }
 assert.ok(head().distanceTo(lifted)<.001);
 // Sample each authored track directly, including the long planted opening.
 // No custom stride or arm solver should modify the moving pose.
 const inklingRoot=rig.group.getObjectByName('Skl_Root')!.parent!;
 const authored=damageWalk.tracks.map(track=>{
  const [name,property]=track.name.split('.');
  const bone=inklingRoot.getObjectByName(name)!;
  const value=property==='position'?bone.position:bone.quaternion;
  return {name,value,sampler:track.createInterpolant()};
 });
 for(const facing of [1,-1]){
  for(const {name,start} of feet)assert.ok(joint(name).distanceTo(start)<1e-5);
  for(let i=1;i<=240;i++){
   rig.show({row:'walk',index:0},{...stance,vx:facing*1.92,facing});
   if(i%11!==1)continue;
   for(const {name,value,sampler} of authored){
    const expected=sampler.evaluate(damageWalk.duration*i/240);
    const error=value.toArray().reduce((sum,v,j)=>sum+Math.abs(v-expected[j]),0);
    assert.ok(error<.0001,name+' diverged from walkdamage at sample '+i);
   }
  }
  for(let i=0;i<30;i++)rig.show({row:'idle',index:0},stance);
 }
 const shots=[],hairMotion=[];
 const tip=rig.group.getObjectByName('Hair_4_L')!;
 const point=()=>tip.getWorldPosition(new Vector3());
 for(let i=0;i<120;i++){
  rig.show({row:'shoot',index:i%5},{...input,shooting:true,aimX:1,aimY:0,recoil:1-(i%12)/12});
  if(i>=60){
   shots.push(head().z);
   hairMotion.push(skull.worldToLocal(point()).z);
  }
 }
 assert.ok(Math.max(...shots)-Math.min(...shots)<.03);
 // Consecutive shots should barely disturb the settled tips relative to
 // the head. The old per-shot pulse displaced them by over .04 each shot.
 assert.ok(Math.max(...hairMotion)-Math.min(...hairMotion)<.025);
 const original=[];
 for(let i=0;i<120;i++){
  rig.show({row:'shoot',index:Math.floor(i/8)%5},{...input,legacyFire:true,shooting:true,aimX:1,aimY:0,recoil:1-(i%12)/12});
  if(i>=60)original.push(head().z);
 }
 assert.ok(Math.max(...original)-Math.min(...original)>.06);
 for(let i=0;i<50;i++)rig.show({row:'idle',index:0},input);
 const idle=point();
 for(let i=0;i<65;i++)rig.show({row:'walk',index:0},{...input,vx:8});
 assert.ok(point().distanceTo(idle)>.15);
 const run=point();
 for(let i=0;i<38;i++)rig.show({row:'jump',index:0},{...input,grounded:false,vy:6});
 assert.ok(point().distanceTo(run)>.05);
 const runner=new Group();
 runner.add(rig.group);
 rig.show({row:'idle',index:0},input);
 assert.ok(joint('Spine_1').x-joint('Wrist_R').x>.14,'idle trigger hand stays toward the camera');
 for(const facing of [1,-1]){
  runner.scale.x=facing;
  const motion={...input,vx:facing*6.4,facing,aimX:facing,aimY:0,aiming:true};
  let previous:Vector3|undefined;
  for(let i=0;i<180;i++){
   rig.show({row:'walk',index:0},motion);
   const arm=joint('Arm_2_R').sub(joint('Arm_1_R'));
   if(previous)assert.ok(arm.distanceTo(previous)<.01,'elbow stays steady during the run');
   previous=arm;
  }
 }
 runner.scale.x=1;
 const gun=rig.group.getObjectByName('GunMuzzle')!;
 const fingertip=(side:string)=>gun.worldToLocal(rig.group.getObjectByName('Finger_C_3_'+side)!.getWorldPosition(new Vector3()));
 for(const facing of [1,-1]){
  runner.scale.x=facing;
  rig.show({row:'walk',index:0},{...input,vx:facing*6,facing});
  const grip=['L','R'].map(side=>({side,point:fingertip(side)}));
  for(let i=0;i<72;i++){
   rig.show({row:'walk',index:0},{...input,vx:facing*6,facing});
   assert.ok(joint('Spine_1').x-joint('Wrist_R').x>.13,'running grip stays toward the camera');
   for(const {side,point} of grip)assert.ok(fingertip(side).distanceTo(point)<.01,'running grip stays attached');
  }
 }
 for(const weapon of ['blaster','rifle'] as const){
  rig.setWeapon(weapon);
  for(const aimY of [-2,2]){
   for(let i=0;i<36;i++)rig.show({row:'walk',index:0},{...input,aimX:1,aimY,aiming:true,vx:6});
   assert.ok(joint('Wrist_R').distanceTo(joint('Arm_1_R'))<.4);
  }
 }
 rig.setWeapon('blaster');
 for(const row of ['idle','walk','shoot','jump','fall'] as const){
  const motion={...input,vx:row==='walk'?8:0,grounded:row!=='jump'&&row!=='fall',
   vy:row==='jump'?6:row==='fall'?-8:0,shooting:row==='shoot',aimX:1,aimY:.35};
  for(const facing of [1,-1]){
   runner.scale.x=facing;
   for(let i=0;i<20;i++)rig.show({row,index:0},{...motion,facing,aimX:facing});
   const head=rig.group.getObjectByName('Head')!.getWorldPosition(new Vector3());
   for(const side of ['L','R']){
    const ankle=rig.group.getObjectByName('Ankle_'+side)!.getWorldPosition(new Vector3());
    assert.ok(head.y>ankle.y+.35,row+' stays upright while facing '+facing);
   }
  }
 }
 // Retreating uses the same authored foot poses at a decreasing phase.
 const track=runClip.tracks.find(track=>track.name==='Leg_1_L.quaternion')!;
 const sample=track.createInterpolant();
 const thigh=rig.group.getObjectByName('Leg_1_L')!;
 for(const facing of [1,-1]){
  rig.show({row:'idle',index:0},input);
  for(let i=1;i<=24;i++){
   const vx=-facing*6.4;
   rig.show({row:'walkshoot',index:0},{...input,vx,facing,shooting:true,aimX:facing});
   const time=(runClip.duration-(i*input.dt*6.4/3.7)%runClip.duration)%runClip.duration;
   const expected=sample.evaluate(time);
   const q=thigh.quaternion.toArray();
   assert.ok(Math.abs(q.reduce((dot,value,index)=>dot+value*expected[index],0))>.9999);
  }
 }
 // Changing the throw phase must never restart or override the running legs.
 for(const facing of [1,-1]){
  const motion={...input,facing,vx:facing*6.4,aimX:facing};
  rig.show({row:'idle',index:0},input);
  for(let i=1;i<=80;i++){
   const throwing=i>12&&i<=64;
   const phase=i<=40?Math.min(2,(i-13)*13*input.dt):Math.min(5,3+2*(i-41)*input.dt/.24);
   rig.show(throwing?{row:'bomb',index:phase}:{row:'walk',index:0},motion);
   const expected=sample.evaluate((i*input.dt*6.4/3.7)%runClip.duration);
   assert.ok(Math.abs(thigh.quaternion.toArray().reduce((dot,value,index)=>dot+value*expected[index],0))>.9999);
  }
 }
 // On the first visible frame of a moving transformation, the legs
 // already follow the authored run instead of the stationary reveal.
 rig.show({row:'idle',index:0},input);
 for(let i=1;i<=12;i++){
  const moving={...input,vx:6.6};
  if(i<=6)rig.showMorph(moving,.35,false);
  else rig.show({row:'land',index:0},moving);
  const expected=sample.evaluate((i*input.dt*6.6/3.7)%runClip.duration);
  assert.ok(Math.abs(thigh.quaternion.toArray().reduce((dot,value,index)=>dot+value*expected[index],0))>.9999);
 }
 // Re-entering squid form during the wet reveal must clear the shared shader.
 const squidBody=rig.fluidGroup.getObjectByName('Squid__M_Body')!;
 assert.ok(squidBody instanceof Mesh&&squidBody.material instanceof MToonMaterial);
 rig.showMorph(input,.45,false);
 assert.ok(squidBody.material.uniforms.inkCoat.value>0);
 rig.showSquid(input,null,0);
 assert.equal(squidBody.material.uniforms.inkCoat.value,0);
 const blob=rig.morphGroup.getObjectByName('polySurface4__M_Ink')!;
 rig.showMorph(input,.9,false);
 assert.ok(blob.parent?.visible);
 rig.showMorph(input,.9,false,null,0,false);
 assert.equal(blob.parent?.visible,false);
 for(const progress of [null,.4]){
  rig.showSquid(input,progress,0);
  const form=rig.fluidGroup.getObjectByName('Sqd_arm3_L')!;
  let root=form;
  while(root.parent!==rig.fluidGroup)root=root.parent!;
  assert.ok(Math.abs(root.scale.y-(progress===null?1.87:1.61)*.52)<1e-5);
 }
 const arm=rig.fluidGroup.getObjectByName('Sqd_arm3_L')!;
 rig.showSquid(input,null,0);
 const rest=arm.getWorldPosition(new Vector3());
 for(let i=0;i<24;i++)rig.showSquid({...input,grounded:false,vy:7},null,0);
 assert.ok(arm.getWorldPosition(new Vector3()).distanceTo(rest)>.05);
 assert.ok(rig.fluidGroup.getObjectByName('Squid__M_Body'));
 assert.equal(rig.fluidGroup.getObjectByName('Roll_Squid_Rig'),undefined);
 rig.dispose();
});

test('Inkling lands and throws from both sides using only her own joints',async()=>{
 Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:8,height:8,close(){}})});
 const fetchAsset=globalThis.fetch;
 const files:string[]=[];
 globalThis.fetch=async path=>{
  files.push(String(path));
  return new Response(await readFile(new URL('../public'+String(path),import.meta.url)));
 };
 try{
  const rig=await fetchLiveCuttle();
  await rig.loadInkling();
  assert.ok(files.some(path=>path.endsWith('Inkling-Native.clip')));
  assert.ok(!files.some(path=>path.endsWith('Inkling-Poses.glb')));
  assert.equal(rig.group.getObjectByName('Hips'),undefined);
  const runner=new Group();
  runner.add(rig.group);
  const point=(name:string)=>rig.group.getObjectByName(name)!.getWorldPosition(new Vector3());
  const bomb=rig.group.getObjectByName('Held_bomb')!;
  for(const facing of [1,-1]){
   runner.scale.x=facing;
   const input={dt:1/120,vx:0,vy:0,grounded:true,facing,aimX:facing,aimY:0,aiming:true};
   for(let i=0;i<30;i++)rig.show({row:'idle',index:0},input);
   for(let i=0;i<40;i++)rig.show({row:'fall',index:0},{...input,grounded:false,vy:-8,landingDistance:(40-i)*.02});
   const before=point('Ankle_L');
   rig.show({row:'land',index:0},input);
   assert.ok(Math.abs(point('Ankle_L').y-before.y)<.04);
   const heights=[];
   for(let i=0;i<28;i++){
    rig.show({row:'land',index:0},input);
    heights.push(point('Head').y);
    assert.ok(point('Ankle_L').y>.07&&point('Ankle_R').y>.07);
   }
   assert.ok(heights[5]<heights[0]&&heights[27]>heights[5]+.12);
   for(let i=0;i<30;i++)rig.show({row:'idle',index:0},input);
   for(let i=0;i<30;i++){
    rig.show({row:'bomb',index:Math.min(2,i*13/120)},input);
    assert.ok(bomb.visible);
    assert.ok(point('Wrist_R').distanceTo(point('Held_bomb'))<.12);
   }
   const gun=rig.group.getObjectByName('Ink_sprayer')!;
   assert.ok(gun.parent!.worldToLocal(point('GunMuzzle')).z<gun.position.z);
   const wrist=rig.group.getObjectByName('Wrist_R')!;
   const wristOrientation=()=>{
    const q=wrist.quaternion.clone();
    for(let node=wrist.parent;node&&node!==rig.group;node=node.parent)q.premultiply(node.quaternion);
    return q;
   };
   const previous=wristOrientation();
   rig.show({row:'bomb',index:3},input);
   assert.ok(wristOrientation().angleTo(previous)<.2,'release starts from the raised hand');
   assert.equal(bomb.visible,false);
   for(let i=1;i<29;i++){
    previous.copy(wristOrientation());
    rig.show({row:'bomb',index:Math.min(5,3+2*i/120/.24)},input);
    assert.ok(wristOrientation().angleTo(previous)<.5,`wrist turns smoothly, sample ${i}, angle ${wristOrientation().angleTo(previous)}`);
   }
   // Shots leave from where the game holds the weapon. The character has to hold it there, whatever she is doing.
   for(const {vx=0,vy=0,air=false,owner=0} of [{},{vx:6.4},{vx:6.4,vy:6,air:true},{vy:-7,air:true},{owner:2},{vx:1.9,owner:2}])
    for(const weapon of ['blaster','rifle'] as const)for(const angle of [-1.5,-.8,0,.8,1.5]){
     const p=player(),deck=block(-50,-1,100,1),held=heldWeapon(),aimX=Math.cos(angle)*facing,aimY=Math.sin(angle);
     deck.ink.top.fill(owner);
     p.vx=vx*facing;p.vy=vy;p.stride=vx>0;p.ground=air?null:deck;
     rig.setWeapon(weapon);
     for(let i=0;i<25;i++){
      stepWeapon(held,p,{facing,aimX,aimY,raised:true},1/60);
      rig.show({row:air?(vy>0?'jump':'fall'):'shoot',index:0},{...input,dt:1/60,vx:p.vx,vy,grounded:!air,stride:p.stride,
       hostileFooting:owner===2,aimX,aimY,shooting:true,weapon:{...weaponMuzzle(held,weapon),...held}});
     }
     const at=weaponMuzzle(held,weapon),tip=point(weapon==='rifle'?'RifleGunMuzzle':'GunMuzzle');
     assert.ok(Math.hypot(tip.x-at.x*facing,tip.y-at.y)<.001,`${weapon} at ${angle}, speed ${vx} ${vy}, ink ${owner}`);
    }
   rig.setWeapon('blaster');
  }
  rig.dispose();
 }finally{globalThis.fetch=fetchAsset;}
});
