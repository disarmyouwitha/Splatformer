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
export function updateContacts(){room.feelFrom(p.z);setContacts(runnerContacts(room,p,props,tuning));}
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
export const bombSolids=(z:number)=>kept(thrown,z,depth=>[...room.inkRayTargets(depth),...props.solids(depth)]);
/** The walls that really stand at this depth. Monsters walk into these. */
export const wallsAt=(z:number)=>kept(lanes,z,depth=>[...room.solidsAt(depth),...props.inLane(depth)].filter(b=>!b.topOnly));
/** What a blast can reach and what shields it. A block it goes off in front of or behind is out of the way. */
export function blastTargets(x:number,y:number,z:number){
 return inkRayTargets(z).filter(b=>!room.offDepth(b,z)||x<=b.x||x>=b.x+b.w||y<=b.y||y>=b.y+b.h);
}

type Point={x:number;y:number;z:number};

/** In the flat view, both ends have to show, and a straight shot has to reach the end. */
function clearOnScreen(from:Point,to:Point){
 const {x,y,z}=from;
 const behindProp=props.all.some(b=>props.at(b).z>z+.001&&x>b.x&&x<b.x+b.w&&y>b.y&&y<b.y+b.h);
 return !behindProp&&!room.hiddenAt(x,y,z)&&!room.hiddenAt(to.x,to.y,to.z)&&!room.inkHit(inkRayTargets(to.z),x,y,to.x,to.y,to.z);
}

/** Whether a monster, its shot or its blast can reach a spot with no wall in between. FEZ depth picks what "between"
 * means: on the screen, or in the world. In the world, the segment is clipped against each occupied box. A ray grazing
 * a face or ending at the surface of a wall is clear up to that point. */
export const clearSight=(from:Point,to:Point)=>tuning.fezDepth?clearOnScreen(from,to):clearInWorld(from,to);
export function clearInWorld(from:Point,to:Point){
 function crosses(b:Block,back:number,front:number){
  let start=0,end=1;
  for(const [a,d,lo,hi] of [[from.x,to.x-from.x,b.x,b.x+b.w],
   [from.y,to.y-from.y,b.y,b.y+b.h],[from.z,to.z-from.z,back,front]]){
   const min=lo+.0001,max=hi-.0001;
   if(!d){if(a<=min||a>=max)return false;continue;}
   const first=(min-a)/d,last=(max-a)/d;
   start=Math.max(start,Math.min(first,last));
   end=Math.min(end,Math.max(first,last));
   if(start>=end)return false;
  }
  return true;
 }
 return !room.surfaces.some(s=>s.opaque&&crosses(s.block,s.back,s.front))&&
  !props.all.some(b=>{
   const z=props.at(b).z,half=props.span(b)/2;
   return crosses(b,z-half,z+half);
  });
}
