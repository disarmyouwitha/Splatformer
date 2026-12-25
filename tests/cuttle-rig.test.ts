import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {Color,Group,Mesh,Vector3} from 'three';
import {MToonMaterial} from '@pixiv/three-vrm-materials-mtoon';
import {CUTTLE_INK,FRIENDLY_INK} from '../src/ink-palette.ts';
import {loadWorkshopClip} from '../src/inkling-workshop.ts';
import {loadSplatBomb} from '../src/splat-bomb-model.ts';
import {loadLiveCuttle} from '../src/cuttle-live.ts';
import {runFoot,solveKnee} from '../src/cuttle-gait.ts';

test('the run cycle loads and pushes off before lifting the swing foot',()=>{
 const contact=runFoot(0,8),toeOff=runFoot(.42,8),swing=runFoot(.69,8);
 assert.ok(contact.grounded&&contact.forward>0);
 assert.ok(toeOff.grounded&&toeOff.forward<0&&toeOff.pitch>0);
 assert.ok(!swing.grounded&&swing.lift>.16);
 const hip=new Vector3(0,.63,0);
 const pose=solveKnee(hip,new Vector3(0,.11,.08),.284,.315);
 assert.ok(pose.knee.z>pose.ankle.z);
 assert.ok(Math.abs(pose.knee.distanceTo(hip)-.284)<1e-6);
 assert.ok(Math.abs(pose.ankle.distanceTo(pose.knee)-.315)<1e-6);
});

test('the shipped rig bends its knees, lifts its accessories in a fall, and trails both squid tentacles',async ()=>{
 // GLTFLoader needs a browser image decoder. The animation and skinning data
 // under test are read from the real GLB, with textures represented by stubs.
 Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:8,height:8,close(){}})});
 const model=await readFile(new URL('../public/characters/cuttle/cuttle.glb',import.meta.url));
 const bytes=model.buffer.slice(model.byteOffset,model.byteOffset+model.byteLength);
 const bomb=await readFile(new URL('../public/characters/inkling/Splat-Bomb.glb',import.meta.url));
 await loadSplatBomb(bomb.buffer.slice(bomb.byteOffset,bomb.byteOffset+bomb.byteLength));
 const rig=await loadLiveCuttle(bytes);
 const movement={dt:1/120,vx:8,vy:0,grounded:true,facing:1};
 const joint=(name:string)=>rig.group.getObjectByName(name)!.getWorldPosition(new Vector3());
 const part=(name:string)=>rig.group.getObjectByName(name)!;
 assert.ok(part('cap').visible&&part('hair').visible);
 assert.equal(part('InkHair_Tentacles').visible,false);
 assert.equal(part('InkSport_Shorts').visible,false);
 const launch={...movement,vx:0};
 for(let i=0;i<24;i++)rig.show({row:'idle',index:0},launch);
 const tank=rig.group.getObjectByName('Rose ink tank')!;
 assert.equal(tank.parent?.name,'Chest');
 const fill=tank.getObjectByName('Tank ink level')!;
 rig.setInk(40);
 assert.ok(Math.abs(fill.scale.y-.082)<.001);
 const idleArmature=rig.group.getObjectByName('Armature')!;
 const idlePoint=(name:string)=>idleArmature.worldToLocal(joint(name));
 const stagger=Math.abs(idlePoint('footL').z-idlePoint('footR').z);
 assert.ok(stagger>.25);
 let minShift=Infinity,maxShift=-Infinity;
 const sole=joint('footL').y;
 for(let i=0;i<180;i++){
  rig.show({row:'idle',index:0},launch);
  minShift=Math.min(minShift,idlePoint('Hips').x);
  maxShift=Math.max(maxShift,idlePoint('Hips').x);
  assert.ok(Math.abs(joint('footL').y-sole)<.045);
 }
 assert.ok(maxShift-minShift>.06,'the idle visibly transfers weight');
 let headAtLaunch=0,headExtended=0,footExtended=0,windupHair=0;
 for(let i=0;i<55;i++){
  rig.show({row:'jump',index:0},{...launch,grounded:false,vy:10.1-i*22/120});
  if(i===0){headAtLaunch=joint('Head').y;windupHair=joint('tentacleL003').z;}
  if(i===7){headExtended=joint('Head').y;footExtended=joint('footL').y;}
  if(i===38){
   assert.ok(joint('footL').y>footExtended+.13);
   assert.ok(joint('footL').y-joint('footR').y>.10);
   assert.ok(Math.abs(joint('tentacleL003').z-windupHair)>.025);
  }
  assert.ok(joint('handL').distanceTo(joint('SupportWrist'))<.022);
  assert.ok(joint('handR').distanceTo(joint('TriggerWrist'))<.022);
 }
 assert.ok(headExtended>headAtLaunch+.10);
 let min=180,max=0;
 for(let i=0;i<84;i++){
  rig.show({row:'walk',index:0},movement);
  const knee=joint('lower_legL');
  const bend=180-joint('upper_legL').sub(knee).angleTo(joint('footL').sub(knee))*180/Math.PI;
  if(i>16){min=Math.min(min,bend);max=Math.max(max,bend);}
 }
 assert.ok(min>8&&min<65&&max>85&&max-min>35);
 for(const row of ['shoot','walk','walkshoot'] as const){
  let tested=0;
  for(let i=0;i<120;i++){
   rig.show({row,index:0},{...movement,vx:row==='shoot'?0:7.4,recoil:row==='walk'?0:Math.max(0,1-(i%12)/8)});
   for(const side of ['L','R']){
    const hip=idlePoint('upper_leg'+side),knee=idlePoint('lower_leg'+side);
    if(knee.z-hip.z<.18)continue;
    const hem=idlePoint('skirtfront'+side+'002_end');
    assert.ok(hem.z-knee.z>.045, row+' front hem clears the forward knee');
    if(knee.y>hip.y-.08)assert.ok(hem.y-knee.y>.06,row+' hem lifts above the high knee');
    tested++;
   }
  }
  assert.ok(tested>0);
 }
 const falling={...movement,vx:0,vy:-10,grounded:false};
 for(let i=0;i<18;i++)rig.show({row:'fall',index:0},{...falling,vy:0});
 const tips=['tentacleL003','tentacleR003','ribbonhipL003','skirtbackL001'];
 const before=tips.map(name=>joint(name).y);
 for(let i=0;i<30;i++)rig.show({row:'fall',index:0},falling);
 tips.forEach((name,index)=>assert.ok(joint(name).y>before[index]+(index<2?.22:.016),name+' lifts in a fall'));
 const settled=tips.map(name=>joint(name));
 for(let i=0;i<120;i++)rig.show({row:'fall',index:0},falling);
 tips.forEach((name,index)=>assert.ok(joint(name).distanceTo(settled[index])<.17,name+' stays bounded'));

 const fallingFoot=joint('footL').y;
 for(let i=0;i<30;i++)rig.show({row:'fall',index:0},{...falling,landingDistance:.02});
 assert.ok(joint('footL').y<fallingFoot-.08,'reaches for the floor before impact');
 const bracedHip=joint('Hips').y;
 const contact={...falling,vy:0,grounded:true};
 rig.show({row:'land',index:0},contact);
 assert.ok(Math.abs(joint('Hips').y-bracedHip)<.045,'blends into the landing');
 for(let i=0;i<6;i++)rig.show({row:'land',index:0},contact);
 assert.ok(joint('Hips').y<bracedHip-.057,'compresses on impact');
 const plantedFoot=joint('footL').y;
 for(let i=0;i<24;i++)rig.show({row:'land',index:2},contact);
 assert.ok(joint('Hips').y>bracedHip+.05,'rises out of the landing');
 assert.ok(Math.abs(joint('footL').y-plantedFoot)<.02,'keeps the foot planted');

 const shoot={...movement,vx:0,aimX:1};
 const heldPose={row:'shoot',index:2} as const;
 for(let i=0;i<60;i++)rig.show(heldPose,{...shoot,aimY:-1});
 const lowered=rig.muzzle(1)!;
 for(let i=0;i<60;i++)rig.show(heldPose,{...shoot,aimY:1});
 const raised=rig.muzzle(1)!;
 assert.ok(raised.y>lowered.y+.23&&raised.x>.23);
 assert.ok(joint('handL').distanceTo(joint('SupportWrist'))<.022);
 assert.ok(joint('handR').distanceTo(joint('TriggerWrist'))<.022);
 const settle=rig.muzzle(1)!;
 for(let i=0;i<120;i++)rig.show(heldPose,{...shoot,dt:0,aimY:1});
 assert.ok(Math.abs(rig.muzzle(1)!.y-settle.y)<.001,'pose offsets do not accumulate');
 const unbraced=joint('Hips').y;
 rig.show(heldPose,{...shoot,dt:0,aimY:1,recoil:1});
 const recoilDrop=unbraced-joint('Hips').y;
 assert.ok(recoilDrop>.015&&recoilDrop<.035,'recoil loads the knees and hips without a deep dip');
 assert.ok(joint('handR').distanceTo(joint('TriggerWrist'))<.025,'hand follows the recoil');
 assert.equal(rig.muzzle(-1)!.x,-rig.muzzle(1)!.x);

 rig.setWeapon('rifle');
 rig.show(heldPose,{...shoot,dt:0,aiming:true,aimX:1,aimY:0});
 const rifleMuzzle=rig.muzzle(1)!;
 assert.ok(rifleMuzzle.x>raised.x+.10);
 for(const pitch of [-1.45,1.45]){
  rig.show(heldPose,{...shoot,dt:0,aiming:true,aimX:Math.cos(pitch),aimY:Math.sin(pitch)});
  assert.ok(joint('handL').distanceTo(joint('RifleSupportWrist'))<.025);
  assert.ok(joint('handR').distanceTo(joint('RifleTriggerWrist'))<.025);
  assert.ok((rig.muzzle(1)!.y-rifleMuzzle.y)*Math.sign(pitch)>.27);
 }
 rig.setWeapon('blaster');

 assert.equal(rig.showSquid(movement,null,0),true);
 assert.ok(rig.fluidGroup.getObjectByName('Roll_Squid_Rig'));
 const mantle=rig.fluidGroup.getObjectByName('Pointed_roll_mantle');
 assert.ok(mantle instanceof Mesh&&mantle.material instanceof MToonMaterial);
 assert.ok(mantle.material.color.equals(new Color(CUTTLE_INK.top)));
 for(const side of ['L','R']){
  const root=rig.fluidGroup.getObjectByName('rollarm_'+side+'0')!;
  const tip=rig.fluidGroup.getObjectByName('rollarm_'+side+'3')!;
  assert.ok(tip.getWorldPosition(new Vector3()).x<root.getWorldPosition(new Vector3()).x-.17);
 }
 assert.ok(rig.showSquid(movement,.4,.5));
 for(const entering of [true,false]){
  assert.ok(rig.showMorph(movement,.5,entering));
  assert.ok(rig.group.visible&&rig.fluidGroup.visible&&rig.morphGroup.visible);
  assert.ok(rig.group.scale.y<.82&&rig.fluidGroup.scale.y<.75);
  const ink=rig.morphGroup.children.find(child=>child instanceof Mesh);
  assert.ok(ink instanceof Mesh&&ink.material.color.equals(new Color(CUTTLE_INK.top)));
 }
 const armature=rig.group.getObjectByName('Armature')!;
 for(const entering of [true,false]){
  for(const step of [1,2,3,4,5]){
   const amount=entering?step*.095:(6-step)*.095;
   rig.showMorph(movement,amount,entering);
   for(const side of ['L','R']){
    const hip=armature.worldToLocal(joint('upper_leg'+side));
    const knee=armature.worldToLocal(joint('lower_leg'+side));
    const foot=armature.worldToLocal(joint('foot'+side));
    const axis=foot.sub(hip).normalize();
    const forward=new Vector3(0,0,1).addScaledVector(axis,-axis.z).normalize();
    assert.ok(knee.sub(hip).dot(forward)>.025,'the knee folds forward during the morph');
   }
  }
 }
 rig.show({row:'idle',index:0},movement);
 rig.showSquid(movement,null,0);
 assert.equal(rig.group.scale.y,1);
 assert.equal(rig.fluidGroup.scale.y,1);
 const heldBomb=rig.group.getObjectByName('Held_bomb')!;
 const reservoir=heldBomb.getObjectByName('Wsb_Bomb_Throw__M_VinylOut');
 assert.ok(reservoir instanceof Mesh&&heldBomb.getObjectByName('Wsb_Bomb_Throw__M_Body'));
 const blasterMaterial=(name:string)=>{
  let color:Color|undefined;
  rig.weaponPreview().traverse(part=>{
   if(part instanceof Mesh&&part.material.name===name)color=part.material.color;
  });
  assert.ok(color,name);
  return color;
 };
 const originalPaint=blasterMaterial('Sprayer rose reservoir').clone();
 for(const orange of [true,false]){
  rig.setCharacter(orange);
  const expected=orange?FRIENDLY_INK:CUTTLE_INK;
  assert.ok(mantle.material.color.equals(new Color(expected.top)));
  assert.ok(fill instanceof Mesh&&fill.material.color.equals(new Color(expected.top)));
  assert.ok(reservoir.material.color.equals(new Color(expected.top)));
  const paint=blasterMaterial('Sprayer rose reservoir');
  assert.ok(paint.equals(orange?new Color('#ff922e'):originalPaint));
 }
 rig.show({row:'bomb',index:1},movement);
 assert.ok(heldBomb.visible);
 rig.show({row:'bomb',index:4},movement);
 assert.equal(heldBomb.visible,false);
 rig.dispose();
});

test('Inkling Girl follows the live poses and switches to her own articulated squid',async()=>{
 Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:8,height:8,close(){}})});
 const read=async(path:string)=>readFile(new URL('../public/characters/'+path,import.meta.url));
 const model=await read('cuttle/cuttle.glb');
 const sprayer=await read('inkling/Tentatek.glb');
 const {GLTFLoader}=await import('three/examples/jsm/loaders/GLTFLoader.js');
 const gunAsset=await new GLTFLoader().parseAsync(sprayer.buffer.slice(sprayer.byteOffset,sprayer.byteOffset+sprayer.byteLength),'');
 const bomb=await read('inkling/Splat-Bomb.glb');
 await loadSplatBomb(bomb.buffer.slice(bomb.byteOffset,bomb.byteOffset+bomb.byteLength));
 const rig=await loadLiveCuttle(model.buffer.slice(model.byteOffset,model.byteOffset+model.byteLength),gunAsset.scene);
 const fetchAsset=globalThis.fetch;
 let damageWalk;
 try{
  globalThis.fetch=async path=>String(path).startsWith('/characters/')
   ?new Response(await read(String(path).replace('/characters/','')))
   :fetchAsset(path);
  await rig.loadInkling(true);
  damageWalk=await loadWorkshopClip('walkdamage');
 }finally{globalThis.fetch=fetchAsset;}
 rig.setCharacter(true);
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
 // Re-entering squid form during the wet reveal must clear the shared shader.
 const squidBody=rig.fluidGroup.getObjectByName('Squid__M_Body')!;
 assert.ok(squidBody instanceof Mesh&&squidBody.material instanceof MToonMaterial);
 rig.showMorph(input,.45,false);
 assert.ok(squidBody.material.uniforms.inkCoat.value>0);
 rig.showSquid(input,null,0);
 assert.equal(squidBody.material.uniforms.inkCoat.value,0);
 const blob=rig.morphGroup.getObjectByName('polySurface4__M_Ink')!;
 rig.showMorph(input,.9,false,null,0,true);
 assert.ok(blob.parent?.visible);
 rig.showMorph(input,.9,false);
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
 assert.equal(rig.fluidGroup.getObjectByName('Roll_Squid_Rig')!.visible,false);
 rig.setCharacter(false);
 assert.equal(rig.fluidGroup.getObjectByName('Roll_Squid_Rig')!.visible,true);
 rig.dispose();
});
