// A small room made for the tests, so editing a real level never breaks one.
// A square deck, a tower in each corner, and two ledges at different depths. The ledges sit off the editor's block grid.
import type {Course} from '../src/maps.ts';
import type {Block,Face} from '../src/physics.ts';
import type {Room} from '../src/room.ts';

export const testRoom:Course={
 name:'Test room',square:true,start:{x:0,y:0},
 platforms:[
  [-12,0,24,1.4,null,null,0,24],
  [-12,8,4,8,'wall',null,10,4],
  [8,11,4,11,'wall',null,10,4],
  [8,13,4,13,'wall',null,-10,4],
  [-12,9.5,4,9.5,'wall',null,-10,4],
  [-3.2,1.2,2.8,.55,null,null,9.4,3.2],
  [-6.4,1.2,2.8,.55,null,null,6.2,3.2]
 ],
 puzzles:[
  {x:-10,y:8,name:'Near-left tower',tip:''},
  {x:-10,y:9.5,name:'Far-left tower',tip:''},
  {x:10,y:13,name:'Far-right tower',tip:''}
 ],
 enemies:[]
};

/** Makes a block start with friendly ink on these sides, so it lasts when the room samples its ink again. */
export function inkSides(room:Room,block:Block,...sides:Face[]){
 const start=room.surfaces.find(s=>s.block===block)!.initial;
 for(const side of sides){start[side].fill(1);block.ink[side].fill(1);}
}
