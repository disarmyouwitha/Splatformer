export type InkPalette={readonly top:string;readonly body:string;readonly dark:string;readonly light:string};

// Surface owners are 1 for friendly ink, 2 for violet, and 3 for green.
export const FRIENDLY_INK={top:'#ff9c23',body:'#ef6520',dark:'#8f3019',light:'#ffe3ad'} as const;
/** The runner's ink right now. A few ink styles bring a colour of their own. */
export const playerInk:{-readonly [K in keyof InkPalette]:string}={...FRIENDLY_INK};
export const CUTTLE_INK={top:'#ff86b2',body:'#eb4f88',dark:'#a6265b',light:'#ffe1ec'} as const;
export const characterInk=(isInkling:boolean):InkPalette=>isInkling?FRIENDLY_INK:CUTTLE_INK;
export const HOSTILE_INK={top:'#bc76ff',body:'#8840d9',dark:'#49216e',light:'#ead0ff'} as const;
export const SALMON_INK={top:'#adf44e',body:'#66ab29',dark:'#264b17',light:'#e5ff9d'} as const;
export const SALMON_INK_OWNER=3;
