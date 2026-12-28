// A small room made for the tests, so editing a real level never breaks one.
// A square deck, a tower in each corner, and two ledges at different depths. The ledges sit off the editor's block grid.
import type {Course} from '../src/maps.ts';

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
