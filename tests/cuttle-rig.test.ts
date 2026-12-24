import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {Vector3} from 'three';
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
 const rig=await loadLiveCuttle(bytes);
 const movement={dt:1/120,vx:8,vy:0,grounded:true,facing:1};
 const joint=(name:string)=>rig.group.getObjectByName(name)!.getWorldPosition(new Vector3());
 let min=180,max=0;
 for(let i=0;i<84;i++){
  rig.show({row:'walk',index:0},movement);
  const knee=joint('lower_legL');
  const bend=180-joint('upper_legL').sub(knee).angleTo(joint('footL').sub(knee))*180/Math.PI;
  if(i>16){min=Math.min(min,bend);max=Math.max(max,bend);}
 }
 assert.ok(min>8&&min<65&&max>85&&max-min>35);
 const falling={...movement,vx:0,vy:-10,grounded:false};
 rig.show({row:'fall',index:0},{...falling,vy:0,dt:0});
 const tips=['tentacleL003','ribbonhipL003','skirtfrontL001'];
 const before=tips.map(name=>joint(name).y);
 for(let i=0;i<30;i++)rig.show({row:'fall',index:0},falling);
 tips.forEach((name,index)=>assert.ok(joint(name).y>before[index]+.016,name+' lifts in a fall'));
 const settled=tips.map(name=>joint(name));
 for(let i=0;i<120;i++)rig.show({row:'fall',index:0},falling);
 tips.forEach((name,index)=>assert.ok(joint(name).distanceTo(settled[index])<.08,name+' stays bounded'));

 const shoot={...movement,vx:0,aimX:1};
 const heldPose={row:'shoot',index:2} as const;
 for(let i=0;i<60;i++)rig.show(heldPose,{...shoot,aimY:-1});
 const lowered=rig.muzzle(1)!;
 for(let i=0;i<60;i++)rig.show(heldPose,{...shoot,aimY:1});
 const raised=rig.muzzle(1)!;
 assert.ok(raised.y>lowered.y+.23&&raised.x>.23);
 assert.ok(joint('handL').distanceTo(joint('SupportWrist'))<.022);
 assert.ok(joint('handR').distanceTo(joint('TriggerWrist'))<.022);
 for(let i=0;i<120;i++)rig.show(heldPose,{...shoot,aimY:1});
 assert.ok(Math.abs(rig.muzzle(1)!.y-raised.y)<.001);
 assert.equal(rig.muzzle(-1)!.x,-rig.muzzle(1)!.x);

 assert.equal(rig.showSquid(movement,null,0),true);
 assert.ok(rig.fluidGroup.getObjectByName('Roll_Squid_Rig'));
 for(const side of ['L','R']){
  const root=rig.fluidGroup.getObjectByName('rollarm_'+side+'0')!;
  const tip=rig.fluidGroup.getObjectByName('rollarm_'+side+'3')!;
  assert.ok(tip.getWorldPosition(new Vector3()).x<root.getWorldPosition(new Vector3()).x-.17);
 }
 assert.ok(rig.showSquid(movement,.4,.5));
 rig.dispose();
});
