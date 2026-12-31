/** What can be touched in this view: by the runner, by ink and bombs, and by monsters. */
import type {Block} from '../physics.ts';
import {runnerContacts} from '../runner-step.ts';
import {p,tuning} from './state.ts';
import {room,props} from './level.ts';

/** What the runner can touch from where she is. Only she uses this list, as it depends on where she stands. */
export let bs:Block[]=[];
type Lists=Map<number,Block[]>[];
/** One list for each view and depth. Something thrown before a turn still flies by the view it was thrown in. */
const lists=():Lists=>[0,1,2,3].map(()=>new Map());
const seen=lists(),thrown=lists(),lanes=lists();
export function updateContacts(){setContacts(runnerContacts(room,p,props,tuning));}
export function setContacts(contacts:Block[]){
 bs=contacts;
 for(const kind of [seen,thrown,lanes])for(const view of kind)view.clear();
}
function kept(kind:Lists,z:number,find:(z:number)=>Block[]){
 const view=kind[room.view];
 let blocks=view.get(z);
 if(!blocks)view.set(z,blocks=find(z));
 return blocks;
}
/** What ink and blasts can hit from this depth: whatever is in the way as the view shows it.
    If it looks like a hit, it's a hit, wherever the runner has gone since. */
export const inkRayTargets=(z:number)=>kept(seen,z,depth=>[...room.inkRayTargets(depth),
 ...props.targets(depth,(x,y,at)=>room.hiddenAt(x,y,at))]);
/** What could be in a bomb's way at this depth. `moveBomb` picks what stops it. */
export const bombSolids=(z:number)=>kept(thrown,z,depth=>[...room.inkRayTargets(depth),...props.bodies(depth)]);
/** The walls that really stand at this depth. Monsters walk into these. */
export const wallsAt=(z:number)=>kept(lanes,z,depth=>[...room.solidsAt(depth).filter(b=>!b.topOnly),...props.bodies(depth)]);
/** What a blast can reach and what shields it. A block it goes off in front of or behind is out of the way. */
export function blastTargets(x:number,y:number,z:number){
 return inkRayTargets(z).filter(b=>!room.offDepth(b,z)||x<=b.x||x>=b.x+b.w||y<=b.y||y>=b.y+b.h);
}
