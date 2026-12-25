import {INK_SPEED} from './ink-flight.ts';

export const cuttleWeapons={
 blaster:{name:'Tentatek Splattershot',speed:INK_SPEED,inkCost:3.2,interval:.105,damage:1},
 rifle:{name:'Ink rifle',speed:43,inkCost:9,interval:.42,damage:2},
} as const;

export type CuttleWeapon=keyof typeof cuttleWeapons;
