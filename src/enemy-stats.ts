/** What each monster is worth in a fight. */
import type {EnemyKind} from './maps.ts';

const chumHeight=1.75;

export const enemyStats:Record<EnemyKind,{hp:number;width:number;height:number;range:number;name:string}>={
 drone:{hp:5,width:1.42,height:1.14,range:11,name:'Security drone'},
 rival:{hp:8,width:2.05,height:1.85,range:12,name:'Octoling'},
 sentry:{hp:6,width:2.15,height:1.8,range:19,name:'Octosniper'},
 lobber:{hp:8,width:2.1,height:1.7,range:14,name:'Mortar pod'},
 smallfry:{hp:3,width:.47*chumHeight/(4*.44),height:chumHeight/4,range:7.5,name:'Smallfry'},
 chum:{hp:7,width:1.58,height:chumHeight,range:7,name:'Chum'},
 cohock:{hp:17,width:3.14*chumHeight*2/3.55,height:chumHeight*2,range:7,name:'Cohock'},
 goldie:{hp:3,width:.72,height:.8,range:7.5,name:'Goldie'},
 maws:{hp:18,width:2.6,height:2.4,range:8,name:'Maws'},
 scrapper:{hp:14,width:2.1,height:1.62,range:9,name:'Scrapper'},
 boss:{hp:42,width:4.3,height:3.2,range:19,name:'Pressure guardian'}
};
const smallfry={speed:4.9,pace:1.65,reach:.64,recovery:.85,damage:12,windup:.23,trail:.28};
export const salmonStats={
 goldie:smallfry,
 smallfry,
 chum:{speed:2.8,pace:1.15,reach:1.08,recovery:1.25,damage:20,windup:.40,trail:.36},
 cohock:{speed:1.35,pace:.7,reach:1.5,recovery:1.85,damage:32,windup:.55,trail:.58}
};
export type SalmonKind=keyof typeof salmonStats;
export function isSalmon(kind:EnemyKind):kind is SalmonKind{
 return Object.hasOwn(salmonStats,kind);
}
