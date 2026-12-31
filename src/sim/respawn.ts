/** Putting her back in the level. What she has done to it stays done. */
import {enemyAttention} from '../enemy.ts';
import {InklingMotion,motionFrame} from '../inkling-motion.ts';
import {heldWeapon} from '../weapon-pose.ts';
import {updateContacts} from './contacts.ts';
import {goalDepth,goals,placePlayer,room} from './level.ts';
import {game,p} from './state.ts';
import {clearProjectiles} from './weapons.ts';

/** Lets go of every button, as far as she is concerned. */
export function releaseRunner(){
 p.charge=0;p.dropJumpHeld=false;
 p.rollInput.reverseTime=p.rollInput.wallJumpTime=0;
 game.bombAimDirection=game.bombPlan=null;
}
/** Back at the last checkpoint, or at the start. */
export function respawn(atStart=false){
 const {x,y,z}=atStart||game.checkpoint===0?room.start:goals()[game.checkpoint-1];
 placePlayer(x,y+.02,goalDepth({x,y,z}));
 game.launchCharge=game.viewTurn=game.lastHostileOwner=game.cooldown=game.muzzleFlash=0;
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
 for(const d of game.drains)d.calm();
 game.turnedDrains=false;
 clearProjectiles();releaseRunner();updateContacts();
}
