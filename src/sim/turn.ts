/** Turning the room a quarter, and the monsters that hold the view. */
import {enemyStats} from '../enemy-stats.ts';
import {turnLock,type TurnLock} from '../room-spots.ts';
import {updateContacts} from './contacts.ts';
import {room} from './level.ts';
import {game,p,tuning} from './state.ts';

/** The part of the room around her that counts as on screen, wherever the camera looks. */
export const sideSight=()=>({x:p.x,y:p.y+2.25,...game.sight});
/** Whether monsters are holding this view, judged by what the side view shows. */
export function findTurnLock():TurnLock{
 if(game.launch)return undefined;
 const living=game.enemies.filter(e=>e.hp>0).map(e=>({x:e.x,y:e.y,z:e.z,...enemyStats[e.kind]}));
 // A drain that is opening counts as the monsters it is about to drop.
 for(const d of game.drains)if(d.opening)living.push({x:d.x,y:d.spawn.y,z:d.z,...enemyStats[d.spawn.kind]});
 return turnLock(living,sideSight(),{...sideSight(),x:p.z});
}
/** Holds on briefly, so a monster pacing at the edge does not flicker the lock. */
export function stepTurnLock(dt:number){
 const found=findTurnLock();
 if(found){game.viewLock=found;game.lockLinger=.35;}
 // Falling away from monsters does not count as beating them.
 else if((p.ground||p.wall)&&!p.dead&&(game.lockLinger-=dt)<=0)game.viewLock=undefined;
}
/** Shows the room from its next side. Nothing in it moves, unless she no longer fits where she stands.
    Returns whether she was centred on a block. */
export function turnRoom(dir:-1|1){
 const centered=room.rotate(p,dir,true);
 // A monster loses its swing, and its aim.
 for(const e of game.enemies){e.attackTime=0;e.warning=undefined;}
 // What is in the air loses its sideways speed, as she does, and goes on falling.
 for(const b of game.bombs)b.vx=b.spin=0;
 if(tuning.shotsSurviveTurns)for(const s of game.shots)s.vx=0;
 else game.shots=[];
 game.bombPlan=null;
 game.turnedDrains=true;
 game.centerAimDirection=p.facing;
 updateContacts();
 return centered;
}
