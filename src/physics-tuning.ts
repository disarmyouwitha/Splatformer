const previousRollHeight=6.8**2/(2*22);
export const DEFAULT_PHYSICS={
 cameraOrbit:0,
 cameraTilt:0,
 shoulderCamera:0,
 directionalCamera:1,
 cameraFlipDelay:.18,
 cameraEaseTime:.48,
 characterAngle:90,
 squidTilt:22,
 jumpHeight:1.4,
 swimJumpHeight:1.4,
 swimMomentumLift:.05,
 gravity:22,
 runSpeed:6.4,
 swimSpeed:13,
 runAcceleration:38,
 swimAcceleration:25,
 airAcceleration:15,
 wallSwimSpeed:6.7,
 rollJumpHeight:1.35,
 wallRollJumpHeight:8**2/(2*22),
 rollMinSpeed:5.5,
 rollVelocity:13*.96,
 wallRollVelocity:6.6,
 surgeSpeed:21,
 bombThrowSpeed:7,
 bombFuse:1.1
};
export type PhysicsTuning=typeof DEFAULT_PHYSICS;
type Control={key:keyof PhysicsTuning;label:string;unit:string;min:number;max:number;step:number;toggle?:boolean};
export const physicsSections:{name:string;controls:Control[]}[]=[
 {name:'Camera',controls:[
  {key:'shoulderCamera',label:'Over-the-shoulder view',unit:'',min:0,max:1,step:1,toggle:true},
  {key:'cameraOrbit',label:'Orbit (0° = side view)',unit:'°',min:-180,max:180,step:1},
  {key:'cameraTilt',label:'Tilt (0° = level)',unit:'°',min:-180,max:180,step:1},
  {key:'directionalCamera',label:'Directional camera',unit:'',min:0,max:1,step:1,toggle:true},
  {key:'cameraFlipDelay',label:'Direction change delay',unit:'s',min:0,max:1.5,step:.01},
  {key:'cameraEaseTime',label:'Orbit easing time',unit:'s',min:0,max:2,step:.01}
 ]},
 {name:'Character view',controls:[
  {key:'characterAngle',label:'Inkling angle (90° = side view)',unit:'°',min:30,max:90,step:1},
  {key:'squidTilt',label:'Squid tilt (0° = flat, 90° = camera)',unit:'°',min:0,max:90,step:1}
 ]},
 {name:'Jumps',controls:[
  {key:'jumpHeight',label:'Normal jump height',unit:'m',min:.7,max:5,step:.01},
  {key:'swimJumpHeight',label:'Swim jump height (at rest)',unit:'m',min:.7,max:6,step:.01},
  {key:'swimMomentumLift',label:'Swim momentum lift',unit:'',min:0,max:.5,step:.01},
  {key:'gravity',label:'Gravity',unit:'m/s²',min:10,max:38,step:.5}
 ]},
 {name:'Movement',controls:[
  {key:'runSpeed',label:'Run speed',unit:'m/s',min:3,max:12,step:.1},
  {key:'swimSpeed',label:'Swim speed',unit:'m/s',min:5,max:21,step:.1},
  {key:'runAcceleration',label:'Ground acceleration',unit:'m/s²',min:10,max:75,step:1},
  {key:'swimAcceleration',label:'Swim acceleration',unit:'m/s²',min:8,max:65,step:1},
  {key:'airAcceleration',label:'Air steering',unit:'m/s²',min:2,max:30,step:.5},
  {key:'wallSwimSpeed',label:'Wall swim speed',unit:'m/s',min:2,max:13,step:.1}
 ]},
 {name:'Squid techniques',controls:[
  {key:'rollJumpHeight',label:'Squid roll height',unit:'m',min:.3,max:3.5,step:.01},
  {key:'wallRollJumpHeight',label:'Wall roll height',unit:'m',min:.4,max:4,step:.01},
  {key:'rollMinSpeed',label:'Roll minimum speed',unit:'m/s',min:1,max:12,step:.1},
  {key:'rollVelocity',label:'Squid roll velocity',unit:'m/s',min:4,max:25,step:.01},
  {key:'wallRollVelocity',label:'Wall roll velocity',unit:'m/s',min:4,max:23,step:.1},
  {key:'surgeSpeed',label:'Full-charge surge speed',unit:'m/s',min:12,max:30,step:.1}
 ]},
 {name:'Bombs',controls:[
  {key:'bombThrowSpeed',label:'Bomb throw velocity',unit:'m/s',min:3,max:24,step:.1},
  {key:'bombFuse',label:'Bomb fuse after landing',unit:'s',min:0,max:4,step:.05}
 ]}
];
export function validatePhysics(value:unknown):PhysicsTuning{
 const result={...DEFAULT_PHYSICS};
 if(!value||typeof value!=='object')return result;
 const stored=value as Partial<PhysicsTuning>;
 for(const {controls} of physicsSections)for(const {key,min,max,toggle} of controls){
  const n=stored[key];
  if(typeof n==='number'&&Number.isFinite(n))result[key]=toggle?Number(n>=.5):Math.min(max,Math.max(min,n));
 }
 return result;
}
export function jumpVelocity(height:number,gravity:number){
 return Math.sqrt(2*gravity*height);
}

export function migrateRollHeight(value:unknown):PhysicsTuning{
 const tuning=validatePhysics(value);
 if(tuning.rollJumpHeight===previousRollHeight)tuning.rollJumpHeight=DEFAULT_PHYSICS.rollJumpHeight;
 return tuning;
}

/** Update values that were left at the old defaults while retaining custom tuning. */
export function migratePhysicsDefaults(value:unknown):PhysicsTuning{
 const result=migrateRollHeight(value);
 if(!value||typeof value!=='object')return result;
 const legacy=value as Partial<PhysicsTuning>;
 const oldDefaults={bombThrowSpeed:11,airAcceleration:9,swimMomentumLift:.24,jumpHeight:10.1**2/(2*22),swimJumpHeight:9.8**2/(2*22),wallRollVelocity:10};
 for(const key of Object.keys(oldDefaults) as (keyof typeof oldDefaults)[]){
  if(legacy[key]===oldDefaults[key])result[key]=DEFAULT_PHYSICS[key];
 }
 return result;
}
