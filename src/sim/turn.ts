/** Turning the room a quarter. */
import {updateContacts} from './contacts.ts';
import {room} from './level.ts';
import {game,p,tuning} from './state.ts';

/** The part of the room around her that counts as on screen, wherever the camera looks. */
export const sideSight=()=>({x:p.x,y:p.y+2.25,...game.sight});
/** A locked room never turns, with or without monsters in it. Any other can turn at any time. */
export const roomLocked=()=>!!tuning.lockRoom;
/** Shows the room from its next side. Nothing in it moves, unless she no longer fits where she stands. */
export function turnRoom(dir:-1|1){
 room.rotate(p,dir);
 // A monster loses its swing, and its aim.
 for(const e of game.enemies){e.attackTime=0;e.warning=undefined;}
 // Ink and bombs in the air keep going the way they were thrown. See `room.asSeenFrom`.
 game.bombPlan=null;
 game.turnedDrains=true;
 game.centerAimDirection=p.facing;
 updateContacts();
}
