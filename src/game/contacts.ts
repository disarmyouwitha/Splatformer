/** The blocks that the runner and the shots can touch in this view. */
import {type Block} from '../physics';
import {p} from './state';
import {room,courseProps,playDepth} from './arena';

export let bs:Block[]=[];
export let walls:Block[]=[];
let shotCandidates:Block[]=[];
let propTargets:Block[]=[];
const shotTargets=new Map<number,Block[]>();
const laneTargets=new Map<number,Block[]>();
export function updateContacts(withProps=true){
 const props=withProps?courseProps.bodies(room.z):[];
 propTargets=props;
 bs=[...room.blocks(true,p),...props];
 walls=bs.filter(b=>!b.topOnly);
 shotCandidates=p.ground?[...room.blocks(true,p,false),...props]:bs;
 shotTargets.clear();
 laneTargets.clear();
}
/** What a shot at this depth can hit. */
export function shotBlocks(z=playDepth(),frontPlane=true){
 const targets=frontPlane?shotTargets:laneTargets;
 let blocks=targets.get(z);
 if(!blocks){
  blocks=frontPlane?room.inkTargets(shotCandidates,z):[...propTargets,...room.shotBlocks(z,false)];
  targets.set(z,blocks);
 }
 return blocks;
}
