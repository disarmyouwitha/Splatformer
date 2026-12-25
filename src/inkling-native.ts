import * as T from 'three';
import {fetchCharacterAsset} from './character-assets.ts';
import type {RigMotionInput} from './inkling-rig.ts';
import type {CuttleFrame} from './cuttle-live.ts';

type Pose=number[];
type Cycle=Pose[][];
type NativeData={names:string[];frames:Pose[];idle:Cycle;fire:Cycle;legacy:Cycle[]};

export async function loadNativePoses():Promise<NativeData>{
 const response=await fetchCharacterAsset('/characters/inkling/Inkling-Native.clip');
 if(!response.ok||!response.body)throw new Error('Inkling poses unavailable');
 return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
}

// Local joint samples are baked before the hand solve, air pose and hair
// simulation. Those layers still respond to the player's input every frame.
export class NativeInklingMotion{
 private readonly data:NativeData;
 private readonly root:T.Group;
 private readonly joints:{node:T.Object3D;previous:T.Vector3;rotation:T.Quaternion}[];
 private readonly next=new T.Quaternion();
 private readonly delta=new T.Quaternion();
 private readonly vector=new T.Vector3();
 private readonly nextRotation=new T.Quaternion();
 private readonly startWrist=new T.Vector3();
 private age=0;
 private phase=0;
 constructor(root:T.Group,data:NativeData){
  this.data=data;
  this.root=root;
  this.joints=data.names.map(name=>{
   const node=root.getObjectByName(name);
   if(!node)throw new Error('Missing native pose target '+name);
   return {node,previous:node.position.clone(),rotation:node.quaternion.clone()};
  });
 }
 advance(input:RigMotionInput,running:boolean){
  const dt=T.MathUtils.clamp(input.dt,0,.06);
  this.age+=dt;
  if(running){
   const stride=dt*T.MathUtils.lerp(1.65,3.7,T.MathUtils.clamp(Math.abs(input.vx)/9,0,1));
   this.phase=T.MathUtils.euclideanModulo(this.phase+(input.vx*input.facing<0?-stride:stride),1);
  }
  return this.phase;
 }
 apply(row:CuttleFrame['row'],index:number,input:RigMotionInput,blend:number,begin:boolean,workshop:boolean){
  const {idle,fire,legacy,frames}=this.data;
  const cycle=input.grounded&&row==='idle'?idle:input.grounded&&row==='shoot'?
   (input.legacyFire?legacy[Math.floor(index)-18]:fire):undefined;
  const sample=cycle?this.age*3.1*cycle.length/(2*Math.PI):index;
  const first=Math.floor(sample);
  const mix=sample-first;
  const a=cycle?cycle[first%cycle.length]:[frames[first]];
  const b=cycle?cycle[(first+1)%cycle.length]:[frames[Math.min(first+1,frames.length-1)]];
  const recoil=T.MathUtils.clamp(input.recoil??0,0,1);
  const kick=recoil**1.6;
  const follow=(.5*Math.sin((1-recoil)*Math.PI*2)*recoil)/.375;
  for(const [i,{node,previous,rotation}] of this.joints.entries()){
   // A workshop clip owns the entire body, including its held poses.
   if(workshop&&node instanceof T.Bone)continue;
   const offset=i*7;
   if(begin&&node.name==='Wrist_R'&&row==='bomb'){
    node.getWorldPosition(this.startWrist);
    this.root.worldToLocal(this.startWrist);
   }
   if(begin&&node instanceof T.Bone){
    previous.copy(node.position);
    rotation.copy(node.quaternion);
   }
   const position=node.position.fromArray(a[0],offset).lerp(this.vector.fromArray(b[0],offset),mix);
   const q=node.quaternion.fromArray(a[0],offset+3).slerp(this.next.fromArray(b[0],offset+3),mix);
   if(a.length>1&&recoil>0){
    // The second sample is full recoil. The third isolates the follow-through
    // at 75% recoil, after subtracting the kick at that intensity.
    const weight=kick-follow*.75**1.6;
    for(let k=0;k<3;k++){
     const n=offset+k;
     const delta=(j:number)=>T.MathUtils.lerp(a[j][n]-a[0][n],b[j][n]-b[0][n],mix);
     position.setComponent(k,position.getComponent(k)+delta(1)*weight+delta(2)*follow);
    }
    const base=this.delta.copy(q);
    const apply=(j:number,w:number)=>{
     this.next.fromArray(a[j],offset+3).slerp(this.nextRotation.fromArray(b[j],offset+3),mix);
     if(base.dot(this.next)<0) this.next.set(-this.next.x,-this.next.y,-this.next.z,-this.next.w);
     q.set(q.x+(this.next.x-base.x)*w,q.y+(this.next.y-base.y)*w,q.z+(this.next.z-base.z)*w,q.w+(this.next.w-base.w)*w);
    };
    apply(1,weight);
    apply(2,follow);
    q.normalize();
   }
   if(row==='bomb'&&node.name==='Held_bomb'&&blend<1){
    // During the windup, keep the bomb with the hand as it leaves the grip.
    position.lerp(this.startWrist,1-blend);
   }
   if((row==='walk'||row==='walkshoot')&&node.name==='Ink_sprayer'){
     const sprint=T.MathUtils.smoothstep(Math.abs(input.vx),3.2,5.8);
     position.x+=Math.sin(this.phase*2*Math.PI)*(.016+.023*sprint);
     position.y+=Math.cos(this.phase*4*Math.PI)*.034*sprint;
     if(row==='walkshoot')position.z-=.065*recoil;
   }
   if(blend<1&&node instanceof T.Bone){
    // Settle the feet at contact while the upper body absorbs the impact.
    const leg=row==='land'&&(node.name.startsWith('Leg_')||node.name.startsWith('Ankle_'));
    const weight=leg?1-(1-blend)**2:blend;
    position.lerp(previous,1-weight);
    q.slerp(rotation,1-weight);
   }
  }
 }
}
