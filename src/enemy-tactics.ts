import type {Facing} from './placed.ts';

export const MAWS_RADIUS=1.35;
export const MAWS_WINDUP=1.95;
export const MAWS_EXPOSED=.95;
export const MAWS_BITE_DAMAGE=70;
export const MAWS_BITE_LIFT=9.2;

export function mawsCanCatchBomb(e:{x:number;y:number;attackTime:number;exposed:number},x:number,y:number){
 const opening=e.attackTime>0||e.exposed>MAWS_EXPOSED-.34;
 return opening&&Math.abs(x-e.x)<=MAWS_RADIUS+.35&&y>=e.y-.18&&y<=e.y+1.15;
}
export const SCRAPPER_STUN=4.5;

export function inBiteZone(e:{x:number;y:number},x:number,y:number){
 return Math.abs(x-e.x)<=MAWS_RADIUS&&y>=e.y-.12&&y<=e.y+.65;
}
/** Its front and its sides are armored. Facing toward or away from the camera, it shows this view no way to its back. */
export function shielded(e:{x:number;direction:number;facing:Facing},x:number){
 return e.facing==='toward'||e.facing==='away'||(x-e.x)*e.direction>=0;
}
