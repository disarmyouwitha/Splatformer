import {INK_SPEED} from './ink-flight.ts';

export const cuttleWeapons={
 blaster:{name:'Ink blaster',speed:INK_SPEED,inkCost:3.2,interval:.105,damage:1},
 rifle:{name:'Ink rifle'},
} as const;

export type CuttleWeapon=keyof typeof cuttleWeapons;
