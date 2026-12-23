import {HEIGHT, SWIM_HEIGHT, sample, friendlyWallContact, type State} from './physics.ts';

export const DETECTION_RANGE = 11;
export const FORGET_AFTER = 2.5;

export type EnemyAttention = {
  lastSeen: {x: number; y: number} | null;
  timeSinceSeen: number;
};

export function enemyAttention(): EnemyAttention {
  return {lastSeen: null, timeSinceSeen: 0};
}

export function submerged(p: State): boolean {
  if (!p.fluid) return false;
  if (p.ground && sample(p.ground, 'top', p.x - p.ground.x) === 1) return true;
  return friendlyWallContact(p) && p.surgeFlight <= 0;
}

/** Friendly ink replenishes the player's health while fully submerged. */
export function healInFriendlyInk(p:State,dt:number){
  if(!p.dead&&p.health<100&&submerged(p))p.health=Math.min(100,p.health+dt*30);
}

// Track only visible players. While they hide, fire at the last visible position
// for a short time before forgetting them. Movement beneath ink is unobservable.
export function enemyTarget(attention: EnemyAttention, enemyX: number, enemyY: number, player: State, dt: number, range=DETECTION_RANGE) {
  if (!submerged(player) && Math.hypot(player.x - enemyX, player.y - enemyY) < range) {
    attention.lastSeen = {x: player.x, y: player.y + .5};
    attention.timeSinceSeen = 0;
  } else if (attention.lastSeen) {
    attention.timeSinceSeen += dt;
    if (attention.timeSinceSeen >= FORGET_AFTER) attention.lastSeen = null;
  }
  return attention.lastSeen;
}

export function enemyBulletHits(p: State, x: number, y: number): boolean {
  return !submerged(p) && Math.abs(x - p.x) < .5 && y > p.y - .1 && y < p.y + (p.fluid ? SWIM_HEIGHT : HEIGHT) + .15;
}
