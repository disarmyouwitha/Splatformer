const previousRollHeight=6.8**2/(2*22);
export const DEFAULT_PHYSICS={
 upJumpAssist:0,
 /** 0 is OURS, 1 is FEZ, 2 is FINAL. The game itself starts on FINAL, see `createPhysicsConsole`. */
 fezDepth:0,
 lockRoom:0,
 depthDebug:0,
 shoulderCamera:0,
 friendAlias:0,
 turnTime:.7,
 turnSoftness:2.6,
 turnZoomOut:25,
 turnLift:0,
 cameraFlipDelay:.18,
 cameraEaseTime:.48,
 characterAngle:90,
 squidTilt:22,
 jumpHeight:1.4,
 swimJumpHeight:1.4,
 swimMomentumLift:.2,
 gravity:22,
 runSpeed:6.4,
 swimSpeed:13,
 runAcceleration:38,
 swimAcceleration:25,
 airAcceleration:15,
 wallSwimSpeed:6.7,
 climbThreshold:35,
 rollJumpHeight:1.35,
 wallRollJumpHeight:1.45,
 rollMinSpeed:5.5,
 rollVelocity:12.48,
 wallRollVelocity:6.6,
 surgeSpeed:21,
 bombThrowSpeed:7,
 bombFuse:1.1
};
export type PhysicsTuning=typeof DEFAULT_PHYSICS;
/** Checkboxes, saved as 0 or 1 with the rest. */
const tuningSwitches=['shoulderCamera','friendAlias','upJumpAssist','lockRoom','depthDebug'] as const;
export type TuningSwitch=typeof tuningSwitches[number];
type Control={key:keyof PhysicsTuning;label:string;unit:string;min:number;max:number;step:number};
export const physicsSections:{name:string;controls:Control[]}[]=[
 {name:'Room turn',controls:[
  {key:'turnTime',label:'Turn time (the game waits)',unit:'s',min:.1,max:2,step:.05},
  {key:'turnSoftness',label:'Easing (1 = steady speed)',unit:'',min:1,max:5,step:.1},
  {key:'turnZoomOut',label:'Zoom out mid-turn',unit:'%',min:0,max:60,step:1},
  {key:'turnLift',label:'Camera lift mid-turn',unit:'°',min:0,max:40,step:1}
 ]},
 {name:'Over-the-shoulder view',controls:[
  {key:'cameraFlipDelay',label:'Turn-around delay',unit:'s',min:0,max:1.5,step:.01},
  {key:'cameraEaseTime',label:'Easing time',unit:'s',min:0,max:2,step:.01}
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
  {key:'climbThreshold',label:'Wall climb · stick up',unit:'%',min:25,max:90,step:1},
  {key:'wallSwimSpeed',label:'Wall swim speed',unit:'m/s',min:2,max:13,step:.1}
 ]},
 {name:'Ink',controls:[]},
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
/** The rules in the order of the menu. */
export const depthNames:readonly {value:number;name:string}[]=[{value:1,name:'FEZ'},{value:0,name:'OURS'},{value:2,name:'FINAL'}];
export const FINAL_DEPTH=2;
export const depthName=(setting:number)=>depthNames.find(({value})=>value===setting)?.name??'OURS';
export function validatePhysics(value:unknown):PhysicsTuning{
 const result={...DEFAULT_PHYSICS};
 if(!value||typeof value!=='object')return result;
 const stored=value as Partial<PhysicsTuning>;
 for(const {controls} of physicsSections)for(const {key,min,max} of controls){
  const n=stored[key];
  if(typeof n==='number'&&Number.isFinite(n))result[key]=Math.min(max,Math.max(min,n));
 }
 for(const key of tuningSwitches){
  const on=stored[key];
  if(typeof on==='number')result[key]=Number(on>=.5);
 }
 if(depthNames.some(({value})=>value===stored.fezDepth))result.fezDepth=stored.fezDepth!;
 return result;
}
/** Settings saved up to v5 that still hold a default from then move to the new one. Anything the player picked stays. */
export function migrateV5Defaults(tuning:PhysicsTuning):PhysicsTuning{
 const {swimMomentumLift,wallRollJumpHeight}=DEFAULT_PHYSICS,result={...tuning};
 if(tuning.swimMomentumLift===.05)result.swimMomentumLift=swimMomentumLift;
 if(tuning.wallRollJumpHeight===8**2/(2*22))result.wallRollJumpHeight=wallRollJumpHeight;
 return result;
}
/** Settings saved up to v6 that still hold the mid-turn lift or zoom from then move to the new one. */
export function migrateV6Defaults(tuning:PhysicsTuning):PhysicsTuning{
 const {turnLift,turnZoomOut}=DEFAULT_PHYSICS,result={...tuning};
 if(tuning.turnLift===10)result.turnLift=turnLift;
 if(tuning.turnZoomOut===12)result.turnZoomOut=turnZoomOut;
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
 const oldDefaults={bombThrowSpeed:11,airAcceleration:9,swimMomentumLift:.24,jumpHeight:10.1**2/(2*22),swimJumpHeight:9.8**2/(2*22),
  wallRollVelocity:10};
 for(const key of Object.keys(oldDefaults) as (keyof typeof oldDefaults)[]){
  if(legacy[key]===oldDefaults[key])result[key]=DEFAULT_PHYSICS[key];
 }
 return result;
}
