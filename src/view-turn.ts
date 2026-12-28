// How the camera moves while the room turns a quarter.

/** From 0 to 1, slow at both ends. A softness of 1 is a steady speed; higher lingers longer at the ends. */
export function easeTurn(t:number,softness:number){
 t=Math.max(0,Math.min(1,t));
 const start=t**softness,end=(1-t)**softness;
 return start/(start+end);
}
/** How far into the swing a turn is: 0 at both ends, 1 halfway. */
export const turnSwing=(eased:number)=>4*eased*(1-eased);
