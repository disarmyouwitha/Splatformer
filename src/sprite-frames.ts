/** FriendAlias's sprite sheet as numbers: where each frame is, and where its weapon ends. */
import type {InklingFrame,InklingRow} from './inkling-motion.ts';

/** Size of the sheet, and of the smaller copy that the frames below were measured on. */
export const sheet={width:844,height:681},measured={width:835,height:673};
export const acrossSheet=sheet.width/measured.width,downSheet=sheet.height/measured.height;
/** World units per pixel of the sheet. She stands 1.49 tall. */
export const unit=1.49/(46*downSheet);

/** Each frame's left, top, right and bottom. All frames of a row share the ground line. */
export type Edges=readonly [left:number,top:number,right:number,bottom:number];
/** `headroom` adds the hair tips that the nominal frames cut off. */
type Row={ground:number;headroom:number;frames:readonly Edges[];barrel:readonly (readonly [number,number])[]};
/** `barrel` is where the ink leaves the weapon, as a share of the frame from its top left. */
export const rows:Record<InklingRow,Row>={
 idle:{ground:142,headroom:0,
  frames:[[33,98,71,142],[74,97,111,142],[114,96,151,142],[154,96,191,142],[194,96,231,142],[234,96,272,142],[275,98,314,142],
   [317,96,356,142],[359,96,398,142],[401,96,440,142]],
  barrel:[[.97,.68],[.97,.68],[.97,.69],[.97,.68],[.97,.68],[.97,.69],[.97,.68],[.97,.69],[.97,.68],[.97,.69]]},
 walk:{ground:228,headroom:0,
  frames:[[33,184,67,227],[69,183,101,228],[103,182,135,227],[137,182,172,227],[174,184,202,228],[204,183,236,228],[238,184,273,228],
   [275,183,308,227]],
  barrel:[[.86,.54],[.87,.54],[.88,.54],[.87,.53],[.86,.54],[.87,.54],[.89,.54],[.87,.54]]},
 squid:{ground:309,headroom:2,
  frames:[[33,268,70,308],[72,268,107,308],[109,288,142,308],[144,282,177,308],[180,296,217,307],[219,296,256,308],[258,296,293,309],
   [296,296,332,308]],
  barrel:[[.85,.58],[.85,.58],[.85,.58],[.85,.58],[.85,.58],[.85,.58],[.85,.58],[.85,.58]]},
 shoot:{ground:394,headroom:3,
  frames:[[33,348,76,394],[78,348,123,393],[125,349,172,393],[174,349,221,394],[223,349,270,394]],
  barrel:[[.97,.54],[.98,.36],[.98,.34],[.98,.35],[.98,.35]]},
 walkshoot:{ground:480,headroom:4,
  frames:[[33,433,78,479],[80,434,127,480],[130,436,176,480],[178,435,225,479],[227,434,273,479],[275,436,322,480],[324,434,370,480],
   [372,434,419,480]],
  barrel:[[.98,.32],[.98,.33],[.98,.34],[.98,.33],[.98,.34],[.98,.33],[.96,.36],[.96,.33]]},
 jump:{ground:242,headroom:0,
  frames:[[503,204,543,242],[553,182,590,235],[603,183,637,232],[654,188,691,233],[706,186,743,229],[758,189,796,233]],
  barrel:[[.92,.79],[.91,.73],[.86,.79],[.80,.67],[.86,.37],[.82,.28]]},
 fall:{ground:350,headroom:2,frames:[[501,300,539,350],[550,297,588,347]],barrel:[[.89,.36],[.89,.37]]},
 land:{ground:438,headroom:3,frames:[[498,406,541,438],[556,401,598,438],[619,396,659,438]],barrel:[[.83,.70],[.86,.68],[.94,.59]]}
};
/** Shooting frames sit a little forward, to make room for the weapon. */
export const forward=(row:InklingRow)=>row==='shoot'||row==='walkshoot'?3*unit:0;

export type MuzzleOffset={x:number;y:number};
/** Where the ink leaves the weapon, measured from her feet. */
export function spriteMuzzle({row,index}:InklingFrame,facing:number):MuzzleOffset{
 const {frames,barrel,ground}=rows[row],[left,top,right,bottom]=frames[index],[across,down]=barrel[index];
 return {x:facing*((across-.5)*(right-left)*unit*acrossSheet+forward(row)),y:(ground-top-down*(bottom-top))*unit*downSheet};
}
