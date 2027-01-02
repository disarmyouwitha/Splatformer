/** Putting her back in the level. What she has done to it stays done. */
import {enemyAttention} from '../enemy.ts';
import {InklingMotion,motionFrame} from '../inkling-motion.ts';
import {heldWeapon} from '../weapon-pose.ts';
import {updateContacts} from './contacts.ts';
import {goalDepth,goals,placePlayer,room} from './level.ts';
import {announce,game,p} from './state.ts';
import {roomLocked} from './turn.ts';
import {clearProjectiles} from './weapons.ts';

/** How long the burst of ink lasts before she is back. */
export const respawnTime=1.49;
/** Lets go of every button, as far as she is concerned. */
export function releaseRunner(){
 p.charge=0;p.dropJumpHeld=false;
 p.rollInput.reverseTime=p.rollInput.wallJumpTime=0;
 game.bombAimDirection=game.bombPlan=null;
}
/** Back at the last checkpoint, or at the start if she has reached none, with the room seen from the South as when the level opened. From another side, a
    wall can hide that spot, and she would be moved off it. So in a locked room she is placed first, and then it turns back. */
export function respawn(){
 // One that has dropped nothing yet starts again, and no longer holds the room locked.
 for(const d of game.drains)d.calm();
 const view=roomLocked()?room.view:0;
 while(room.view)room.rotate(p,room.view===1?-1:1);
 const {x,y,z}=game.checkpoint?goals()[game.checkpoint-1]:room.start;
 placePlayer(x,y+.02,goalDepth({x,y,z}));
 game.launchCharge=game.respawnIn=game.viewTurn=game.lastHostileOwner=game.cooldown=game.muzzleFlash=0;
 game.leftSpawn=game.waitForStickNeutral=game.pointerAiming=false;
 game.centerAimDirection=null;
 game.invuln=1.2;
 game.held=heldWeapon();
 game.sprite={motion:new InklingMotion(),frame:motionFrame('idle',0)};
 for(const e of game.enemies){
  e.attention=enemyAttention();
  e.timer=.7;
  e.warning=undefined;
  e.attackTime=e.rise=e.exposed=e.stun=e.shieldHits=0;
 }
 while(room.view!==view)room.rotate(p,view===3?-1:1);
 clearProjectiles();releaseRunner();updateContacts();
 announce({type:'respawned'});
}
