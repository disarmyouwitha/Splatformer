/** A sewer drain over a platform. When she comes near it rattles, swings open and drops its monsters, once. */
import {placed} from '../placed.ts';
import {drainSpot} from '../room-spots.ts';
import type {Course,DrainSpawn} from '../maps.ts';

/** Seconds of warning before the first monster, and between monsters. */
export const drainWarning=.9,drainGap=.55;
export class Drain{
 readonly spawn:DrainSpawn;
 readonly deck:number;
 readonly mouth:number;
 /** Seconds since it started to open, or nothing while it waits. */
 open:number|undefined;
 private dropped=0;
 x=0;z=0;
 constructor(course:Course,spawn:DrainSpawn,room:{readonly view:number}){
  // Drains are measured in the first view.
  const {deck,mouth,x,z}=drainSpot(course,spawn);
  this.spawn=spawn;this.deck=deck;this.mouth=mouth;
  placed(room,this,{x,z});
 }
 get waiting(){return this.open===undefined&&!this.dropped;}
 /** Open, with monsters still to come. */
 get opening(){return this.open!==undefined&&this.dropped<this.spawn.count;}
 /** How many monsters are still to come. */
 get left(){return this.spawn.count-this.dropped;}
 start(){if(this.waiting)this.open=0;}
 /** A respawn calls off a drain that has not dropped anything yet. */
 calm(){if(!this.dropped)this.open=undefined;}
 /** The number of the next monster if it is due, or nothing. */
 advance(dt:number):number|undefined{
  if(this.open===undefined)return undefined;
  this.open+=dt;
  return this.opening&&this.open>=drainWarning+this.dropped*drainGap?this.dropped++:undefined;
 }
}
