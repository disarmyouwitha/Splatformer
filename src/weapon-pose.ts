/** Where she holds her weapon. The game owns this: shots leave from here, and the character is posed to match.
    Positions are measured from her feet, as if she faced right. */
import type {CuttleWeapon} from './cuttle-weapons.ts';
import {groundInkOwner,isHostileInk,type State} from './physics.ts';

export type HeldWeapon={
 facing:-1|1;
 /** Up and down, in radians. Zero points straight ahead. */
 pitch:number;
 /** The stance she is in, and how far through its loop, from 0 to 1. */
 gait:Gait;stride:number;
 /** How far the stance moves her hands. It eases from one stance to the next. */
 shiftX:number;shiftY:number;
 /** Whether she points it. Otherwise the character carries it as she likes. */
 raised:boolean;
};
type Gait='still'|'run'|'wade'|'mire'|'air';
export const heldWeapon=():HeldWeapon=>({facing:1,pitch:0,gait:'still',stride:0,shiftX:0,shiftY:0,raised:false});

/** Seconds in one loop of the running and wading animations. The character plays them in step with `stride`. */
export const RUN_LOOP=1.3333,WADE_LOOP=2,MIRE_LOOP=1.55;
/** How far she runs in one second of the running animation. */
const RUN_PACE=3.7;

/** From her grip to the muzzle: along the barrel, and above it. */
const barrels:Record<CuttleWeapon,readonly [along:number,above:number]>={blaster:[.655,.177],rifle:[.609,.058]};
/** The muzzle in the air for every 30 degrees from straight down to straight up. */
const muzzles:Record<CuttleWeapon,readonly (readonly [number,number])[]>={
 blaster:[[.337,.190],[.568,.373],[.704,.642],[.701,.933],[.611,1.209],[.403,1.377],[.078,1.471]],
 rifle:[[.242,.147],[.496,.265],[.676,.499],[.722,.788],[.698,1.084],[.519,1.298],[.220,1.390]]
};
const STEP=Math.PI/6;
const barrel=(weapon:CuttleWeapon,pitch:number)=>{
 const [along,above]=barrels[weapon],c=Math.cos(pitch),s=Math.sin(pitch);
 return {x:along*c-above*s,y:along*s+above*c};
};
/** Her hands move smoothly between those angles, and the barrel turns about them. */
const grips=Object.fromEntries(Object.entries(muzzles).map(([weapon,points])=>[weapon,points.map(([x,y],i)=>{
 const tip=barrel(weapon as CuttleWeapon,(i-3)*STEP);
 return {x:x-tip.x,y:y-tip.y};
})])) as Record<CuttleWeapon,{x:number;y:number}[]>;

/** How each stance carries the weapon, compared with rising in a jump. */
const stances={still:[.122,.045],run:[.185,.068],mire:[.205,-.128],wade:[.120,-.061],
 rise:[0,0],leap:[.165,-.058],fall:[.050,.068],dive:[.184,.030]} as const;
/** The bob through each loop, away from that. */
const bobs:Partial<Record<Gait,readonly (readonly [number,number])[]>>={
 run:[[.006,-.038],[.008,.024],[.014,.069],[.020,.072],[.017,.016],[.015,-.040],[.014,-.062],[.006,-.066],[.002,-.023],[0,.042],
  [-.010,.091],[-.021,.093],[-.027,.030],[-.021,-.034],[-.010,-.067],[-.003,-.080]],
 wade:[[.083,-.058],[.067,-.045],[.032,-.016],[-.031,.026],[-.070,.069],[-.089,.062],[-.064,-.033],[-.031,-.039],[-.007,-.045],
  [.025,-.028],[.026,-.009],[.009,.032],[-.018,.073],[-.031,.089],[.018,-.051],[.071,-.057]],
 mire:[[-.077,.024],[-.071,.022],[-.055,.020],[-.029,.014],[.001,.004],[.028,-.009],[.052,-.024],[.067,-.035],[.072,-.038],
  [.068,-.033],[.054,-.020],[.031,-.003],[.004,.012],[-.027,.024],[-.055,.031],[-.071,.033]]
};
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
const smooth=(n:number,lo:number,hi:number)=>{const t=clamp((n-lo)/(hi-lo),0,1);return t*t*(3-2*t);};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;

function stance(p:State):Gait{
 if(!p.ground)return 'air';
 const moving=p.stride||Math.abs(p.vx)>.3;
 if(isHostileInk(groundInkOwner(p)))return Math.abs(p.vx)<.08?'mire':'wade';
 return moving?'run':'still';
}
/** Where the stance wants her hands, and how she carries the weapon when she is not pointing it. */
function posture(p:State,gait:Gait){
 if(gait!=='air')return {at:stances[gait],rest:gait==='run'?-.18:0};
 const lean=p.stride?1:smooth(Math.abs(p.vx),.5,5.5),falling=smooth(-p.vy,-6,7);
 const from=stances.rise,at=[0,1].map(i=>mix(mix(from[i],stances.leap[i],lean),mix(stances.fall[i],stances.dive[i],lean),falling));
 return {at,rest:mix(-.4,.26,falling)};
}
export type Pointing={facing:number;aimX:number;aimY:number;raised:boolean};
/** One step of the game. */
export function stepWeapon(w:HeldWeapon,p:State,{facing,aimX,aimY,raised}:Pointing,dt:number){
 const gait=stance(p),{at,rest}=posture(p,gait),ease=1-Math.exp(-20*dt);
 if(gait!==w.gait)w.stride=0;
 w.gait=gait;w.facing=facing<0?-1:1;w.raised=raised;
 const pace=gait==='run'?p.vx*w.facing/RUN_PACE/RUN_LOOP:gait==='wade'?1/WADE_LOOP:gait==='mire'?1/MIRE_LOOP:0;
 w.stride=((w.stride+pace*dt)%1+1)%1;
 w.shiftX+=(at[0]-w.shiftX)*ease;w.shiftY+=(at[1]-w.shiftY)*ease;
 const wanted=raised?Math.atan2(aimY,Math.max(.001,Math.abs(aimX))):rest;
 w.pitch+=(clamp(wanted,-1.55,1.55)-w.pitch)*(1-Math.exp(-29*dt));
}
/** Where ink leaves the barrel. `under` is how far she has brought it beneath her, from 0 to 1. */
export function weaponMuzzle(w:HeldWeapon,weapon:CuttleWeapon){
 const at=clamp(w.pitch/STEP+3,0,6),i=Math.min(5,Math.floor(at)),t=at-i,[a,b]=[grips[weapon][i],grips[weapon][i+1]];
 const tip=barrel(weapon,w.pitch),bob=bobs[w.gait];
 let bobX=0,bobY=0;
 if(bob){
  const k=w.stride*bob.length,from=bob[Math.floor(k)%bob.length],to=bob[(Math.floor(k)+1)%bob.length];
  bobX=mix(from[0],to[0],k%1);bobY=mix(from[1],to[1],k%1);
 }
 const x=mix(a.x,b.x,t)+tip.x+w.shiftX+bobX,y=mix(a.y,b.y,t)+tip.y+w.shiftY+bobY;
 // Firing straight down brings the barrel under her, so the shot can hit what is right beneath her.
 const down=smooth(-Math.sin(w.pitch),.87,.994);
 return {x:x*(1-down),y:Math.max(y,.31*down),under:down};
}
