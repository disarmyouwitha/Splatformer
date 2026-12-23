/** Team ownership is still encoded as 1 (friendly) and 2 (hostile). */
export const FRIENDLY_INK={top:'#ff9c23',body:'#ef6520',dark:'#8f3019',light:'#ffe3ad'} as const;
export const HOSTILE_INK={top:'#bc76ff',body:'#8840d9',dark:'#49216e',light:'#ead0ff'} as const;
export const inkPalette=[null,FRIENDLY_INK,HOSTILE_INK] as const;

/** ShaderMaterial writes the jet colors directly as display RGB. */
export function glslInkColor(hex:string){
 return [1,3,5].map(index=>(parseInt(hex.slice(index,index+2),16)/255).toFixed(4)).join(',');
}
