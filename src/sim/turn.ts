/** Turning the room a quarter. */
import {updateContacts} from './contacts.ts';
import {room} from './level.ts';
import {game,p,tuning} from './state.ts';

/** How many monsters from open drains are still to beat, those on their way down included. They hold the level locked. */
export const ambushLeft=()=>game.drains.reduce((sum,d)=>sum+(d.opening?d.left:0),0)+game.enemies.filter(e=>e.ambush&&e.hp>0).length;
/** A locked level never turns. An ambush locks it until it is beaten. Any other can turn at any time, monsters or not. */
export const roomLocked=()=>!!tuning.lockRoom||ambushLeft()>0;
/** Shows the room from its next side. Nothing in it moves, unless she no longer fits where she stands. */
export function turnRoom(dir:-1|1){
 room.rotate(p,dir);
 // A monster loses its swing, and its aim.
 for(const e of game.enemies){e.attackTime=0;e.warning=undefined;}
 // Ink and bombs in the air keep going the way they were thrown. See `room.asSeenFrom`.
 game.bombPlan=null;
 game.centerAimDirection=p.facing;
 updateContacts();
}
