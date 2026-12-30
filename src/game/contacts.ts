/** The blocks that the runner and the shots can touch in this view. */
import {type Block} from '../physics';
import {runnerContacts} from '../runner-step';
import {p} from './state';
import {room,courseProps,playDepth} from './arena';

export let bs:Block[]=[];
export let walls:Block[]=[];
let shotCandidates:Block[]=[];
const shotTargets=new Map<number,Block[]>();
const rayTargets=new Map<number,Block[]>();
export function updateContacts(withProps=true){setContacts(runnerContacts(room,p,withProps?courseProps:undefined));}
export function setContacts(contacts:Block[]){
 bs=contacts;
 walls=bs.filter(b=>!b.topOnly);
 shotCandidates=p.ground?[...room.blocks(p,false),...bs.filter(b=>!room.surfaces.some(s=>s.block===b))]:bs;
 shotTargets.clear();
 rayTargets.clear();
}
/** What a shot at this depth can hit. */
export function shotBlocks(z=playDepth()){
 let blocks=shotTargets.get(z);
 if(!blocks){
  blocks=room.inkTargets(shotCandidates,z);
  shotTargets.set(z,blocks);
 }
 return blocks;
}

/** Direct ink uses the same geometry for the muzzle and the rest of its flight. */
export function inkRayTargets(z:number){
 let blocks=rayTargets.get(z);
 if(!blocks){
  blocks=[...room.inkRayTargets(z),...courseProps.bodies(z)];
  rayTargets.set(z,blocks);
 }
 return blocks;
}
