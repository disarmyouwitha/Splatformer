/**
 * What the parts of the game share.
 *
 * `game` holds the values that more than one part changes. A value that only one part
 * changes lives in that part, which exports it for the others to read.
 */
import {type RoomSpot,type TurnLock} from '../room-spots';
import {SewerDrain} from '../sewer-drain';
import {type EnemyAttention} from '../enemy';
import {type InkFlight} from '../ink-flight';
import * as T from 'three';
import {player,type State} from '../physics';
import {type EnemyKind,type PatrolLimits} from '../maps';
import {createEnemyVisual} from '../enemy-visual';
import {selectedMap,courses} from './campaign';

export let p:State=player();
/** The player is replaced, not reset, at every respawn. */
export function setPlayer(next:State){p=next;}
export type CameraView='side'|'top'|'angle';
export type Enemy={z:number;deck:number;home:RoomSpot;range:PatrolLimits;kind:EnemyKind;x:number;y:number;origin:number;patrol:PatrolLimits;
 hp:number;mesh:T.Group;visual:ReturnType<typeof createEnemyVisual>;timer:number;attention:EnemyAttention;warning:T.Line;bar:T.Mesh;
 direction:number;aimAngle:number;attackTime:number;attackSlot:number;attackCount:number;hitTime:number;deathTime:number;moving:boolean;
 speed?:number;rise:number;exposed:number;stun:number;shieldHits:number;fall?:number};
export type Shot=InkFlight&{z:number;life:number;damage:number;enemy:boolean;droplet:boolean;gravity?:number;blast?:boolean;
 deflected?:boolean;distance:number;nextDrip:number;mesh:T.Mesh|null};
export const keys=new Set<string>();

export const game={
 // view
 closeView:false,
 refusedTurn:0,
 viewLock:undefined as TurnLock,
 lockLinger:0,
 unlockedFor:0,
 viewTurn:0,
 cameraX:8,
 cameraY:3,
 // enemies
 enemies:[] as Enemy[],
 drains:[] as SewerDrain[],
 turnedDrains:false,
 // session
 courseIndex:Number.isInteger(selectedMap)&&selectedMap>=0&&selectedMap<courses.length?selectedMap:0,
 elapsed:0,
 active:false,
 complete:false,
 checkpoint:0,
 deaths:0,
 lastHostileOwner:0,
 leftSpawn:false,
 // launch
 launch:null as {x:number;y:number;time:number;arriving:boolean}|null,
 launchCharge:0,
 // effects
 particles:[] as {mesh:T.Mesh,vx:number,vy:number,life:number}[],
 surgeFlash:0,
 // weapons
 invuln:0,
 cooldown:0,
 muzzleFlash:0,
 bombThrown:false,
 // aim
 bombAimDirection:null as T.Vector2|null,
 centerAimDirection:null as -1|1|null,
 waitForStickNeutral:false,
 pointerAiming:false,
 // controller-setup
 controllerReadyUntil:0,
};
