/**
 * The state of play. Everything in this folder is the game's rules: plain data and what happens to it.
 * It runs without the page and without Three.js. The files in `src/game` read this state and draw it.
 */
import type {Bomb} from '../bomb.ts';
import type {CuttleWeapon} from '../cuttle-weapons.ts';
import type {EnemyAttention} from '../enemy.ts';
import type {InkFlight} from '../ink-flight.ts';
import {playerInk,type InkPalette} from '../ink-palette.ts';
import {InklingMotion,motionFrame} from '../inkling-motion.ts';
import type {EnemyKind,PatrolLimits} from '../maps.ts';
import {player,type Block,type Face,type State} from '../physics.ts';
import {DEFAULT_PHYSICS} from '../physics-tuning.ts';
import type {Faced,Placed} from '../placed.ts';
import type {RoomSpot} from '../room-spots.ts';
import {heldWeapon} from '../weapon-pose.ts';
import type {Drain} from './drain.ts';

/** Tune's settings. The page loads and changes them. */
export const tuning={...DEFAULT_PHYSICS};

export let p:State=player();
/** The player is replaced, not reset, at every respawn. */
export function setPlayer(next:State){p=next;}

export type Enemy=Faced<Placed<{x:number;z:number}>>&{y:number;kind:EnemyKind;
 /** The block it stands on, where its patrol starts, and how far that goes in the first view. */
 deck:number;home:Placed<RoomSpot>;range:PatrolLimits;
 hp:number;timer:number;attention:EnemyAttention;/** A sniper's sight line, from the monster. */warning?:{fromX:number;fromY:number;x:number;y:number};
 aimAngle:number;attackTime:number;attackSlot:number;attackCount:number;hitTime:number;deathTime:number;moving:boolean;
 speed?:number;rise:number;exposed:number;stun:number;shieldHits:number;fall?:number;
 /** The lane it left to get in front of a wall, and the view it did that in. */aside?:{z:number;view:number}};
export type Shot=InkFlight&{z:number;life:number;damage:number;enemy:boolean;droplet:boolean;gravity?:number;blast?:boolean;
 deflected?:boolean;stayInLane?:boolean;distance:number;nextDrip:number;
 /** The view it was fired in. `vx` runs across that one. */view:number};
export type Thrown=Bomb&{/** The view it was thrown in. */view:number};

export const game={
 // view
 /** Seconds until a turn has settled. Play waits. */
 viewTurn:0,
 // monsters
 enemies:[] as Enemy[],
 drains:[] as Drain[],
 turnedDrains:false,
 // session
 courseIndex:0,
 elapsed:0,
 active:false,
 complete:false,
 checkpoint:0,
 deaths:0,
 /** Seconds until she is back at the spawner. */
 respawnIn:0,
 lastHostileOwner:0,
 leftSpawn:false,
 // launch
 launch:null as {x:number;y:number;time:number;arriving:boolean}|null,
 launchCharge:0,
 // weapons
 weapon:'blaster' as CuttleWeapon,
 held:heldWeapon(),
 /** FriendAlias is a flat picture, so her weapon is wherever her current frame has it. */
 sprite:{motion:new InklingMotion(),frame:motionFrame('idle',0)},
 shots:[] as Shot[],
 bombs:[] as Thrown[],
 /** The throw being aimed. Letting go commits it, even if the aim changes as the button comes up. */
 bombPlan:null as Bomb|null,
 invuln:0,
 cooldown:0,
 muzzleFlash:0,
 // aim
 /** Where the mouse points in the room, and how much of the room the player sees. The page fills these in. */
 pointed:{x:0,y:0},
 sight:{width:19.2,height:10.8},
 bombAimDirection:null as {x:number;y:number}|null,
 centerAimDirection:null as -1|1|null,
 waitForStickNeutral:false,
 pointerAiming:false
};

/** Something the player should see or hear. Nothing in the rules depends on whether anyone listens. */
export type News=
 |{type:'toast';text:string}
 |{type:'burst';x:number;y:number;z:number;enemy:boolean;palette:InkPalette}
 |{type:'flash';x:number;y:number;size:number}
 |{type:'blast';x:number;y:number;z:number;hostile:boolean}
 |{type:'splash';block:Block;face:Face;at:number;owner:number;z:number}
 |{type:'hurt';palette:InkPalette;hit:boolean}
 |{type:'shield';x:number;y:number}
 |{type:'cannon';x:number;y:number;direction:number;slot:number}
 |{type:'crate';body:Block;hp:number;x:number;y:number;explosive:boolean}
 |{type:'secured';index:number}
 |{type:'surge ready'|'surge'|'throw'|'died'|'respawned'}
 /** The super jump: off the pad, a new level open, coming down into it, and on her feet. */
 |{type:'launch'|'opened'|'arriving'|'landed'|'finished'};
let listener:((news:News)=>void)|undefined;
export function onNews(tell:(news:News)=>void){listener=tell;}
export const announce=(news:News)=>listener?.(news);
export const toast=(text:string)=>announce({type:'toast',text});
export const burst=(x:number,y:number,enemy=false,palette:InkPalette=playerInk,z=p.z)=>announce({type:'burst',x,y,z,enemy,palette});
export const flash=(x:number,y:number,size=.65)=>announce({type:'flash',x,y,size});

/** The same scatter every time. */
export const rand=(i:number)=>{const x=Math.sin(i*437.37+14.7)*43758.5453;return x-Math.floor(x);};
