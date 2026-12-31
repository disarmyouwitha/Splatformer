/** Everything in a room has one permanent place, as the first view sees it. Turning the room never moves it. */
import {quarterTurn} from './quarter-turn.ts';

export type Placed<Thing>=Thing&{readonly world:{x:number;z:number}};
/** Gives a thing its place. After this, its `x` and `z` read and write that place through the view being shown:
    `x` runs across the screen and `z` towards the camera. Pass `world` if its place is known as the first view sees it. */
export function placed<Thing extends {x:number;z:number}>(room:{readonly view:number},thing:Thing,
 world=quarterTurn(thing.x,thing.z,-room.view)):Placed<Thing>{
 return Object.defineProperties(thing,{
  world:{value:world},
  x:{enumerable:true,configurable:true,
   get(){const v=room.view;return (v===0?world.x:v===1?-world.z:v===2?-world.x:world.z)+0;},
   set(n:number){switch(room.view){case 0:world.x=n;break;case 1:world.z=-n;break;case 2:world.x=-n;break;default:world.z=n;}}},
  z:{enumerable:true,configurable:true,
   get(){const v=room.view;return (v===0?world.z:v===1?world.x:v===2?-world.z:-world.x)+0;},
   set(n:number){switch(room.view){case 0:world.z=n;break;case 1:world.x=n;break;case 2:world.z=-n;break;default:world.x=-n;}}}
 }) as Placed<Thing>;
}
