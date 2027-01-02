import type {Puzzle} from './maps.ts';

/** Whether the launch pad out of the level is on. Whatever guards the exit is proof enough:
 * only an exit with nothing guarding it asks for the checkpoints before it. `gate` stays locked until every door is open. */
export function exitOpen(goals:readonly Puzzle[],state:{checkpoint:number;gate:'none'|'locked'|'open';guardHp?:number;targetHit:boolean}){
 const exit=goals.at(-1);
 if(!exit||state.gate==='locked')return false;
 if(exit.guard!==undefined&&state.guardHp!==0)return false;
 if(exit.ink&&!state.targetHit)return false;
 const guarded=exit.guard!==undefined||!!exit.ink||state.gate==='open';
 return guarded||state.checkpoint>=goals.length-1;
}
