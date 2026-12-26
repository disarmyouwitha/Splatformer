export const MAWS_RADIUS=1.35;
export const MAWS_WINDUP=1.15;
export const MAWS_EXPOSED=.95;
export const SCRAPPER_STUN=2.6;

export function inBiteZone(e:{x:number;y:number},x:number,y:number){
 return Math.abs(x-e.x)<=MAWS_RADIUS&&y>=e.y-.12&&y<=e.y+.65;
}
export function shielded(e:{x:number;direction:number},x:number){
 return (x-e.x)*e.direction>=0;
}
