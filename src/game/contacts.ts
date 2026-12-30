/** What can be touched in this view: by the runner, by ink and bombs, and by monsters. */
import {type Block} from '../physics';
import {runnerContacts} from '../runner-step';
import {p} from './state';
import {room,courseProps} from './arena';

/** What the runner can touch from where she is. Only she uses this list, as it depends on where she stands. */
export let bs:Block[]=[];
const seen=new Map<number,Block[]>(),thrown=new Map<number,Block[]>(),lanes=new Map<number,Block[]>();
export function updateContacts(withProps=true){setContacts(runnerContacts(room,p,withProps?courseProps:undefined));}
export function setContacts(contacts:Block[]){
 bs=contacts;
 seen.clear();
 thrown.clear();
 lanes.clear();
}
function kept(lists:Map<number,Block[]>,z:number,find:(z:number)=>Block[]){
 let blocks=lists.get(z);
 if(!blocks)lists.set(z,blocks=find(z));
 return blocks;
}
/** What ink and blasts can hit from this depth: whatever is in the way as the view shows it.
    If it looks like a hit, it's a hit, wherever the runner has gone since. */
export const inkRayTargets=(z:number)=>kept(seen,z,depth=>[...room.inkRayTargets(depth),
 ...courseProps.targets(depth,(x,y,at)=>room.hiddenAt(x,y,at))]);
/** What could be in a bomb's way at this depth. `moveBomb` picks what stops it. */
export const bombSolids=(z:number)=>kept(thrown,z,depth=>[...room.inkRayTargets(depth),...courseProps.bodies(depth)]);
/** The walls that really stand at this depth. Monsters walk into these. */
export const wallsAt=(z:number)=>kept(lanes,z,depth=>[...room.solidsAt(depth).filter(b=>!b.topOnly),...courseProps.bodies(depth)]);
/** What a blast can reach and what shields it. A block it goes off in front of or behind is out of the way. */
export function blastTargets(x:number,y:number,z:number){
 return inkRayTargets(z).filter(b=>!room.offDepth(b,z)||x<=b.x||x>=b.x+b.w||y<=b.y||y>=b.y+b.h);
}
