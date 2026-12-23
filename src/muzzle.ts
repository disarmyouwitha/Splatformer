import {atlasRows,type InklingFrame,type InklingRow} from './inkling-motion.ts';

export type MuzzleOffset={x:number;y:number};

// Barrel centers measured within the corresponding source-frame rectangles.
// Coordinates are relative to each frame's top-left (0–1) UV window.
const anchors:Record<InklingRow,readonly (readonly [number,number])[]>={
 idle:[[.97,.68],[.97,.68],[.97,.69],[.97,.68],[.97,.68],[.97,.69],[.97,.68],[.97,.69],[.97,.68],[.97,.69]],
 walk:[[.86,.54],[.87,.54],[.88,.54],[.87,.53],[.86,.54],[.87,.54],[.89,.54],[.87,.54]],
 shoot:[[.97,.54],[.98,.36],[.98,.34],[.98,.35],[.98,.35]],
 walkshoot:[[.98,.32],[.98,.33],[.98,.34],[.98,.33],[.98,.34],[.98,.33],[.96,.36],[.96,.33]],
 jump:[[.92,.79],[.91,.73],[.86,.79],[.80,.67],[.86,.37],[.82,.28]],
 fall:[[.89,.36],[.89,.37]],
 land:[[.83,.70],[.86,.68],[.94,.59]],
 squid:[[.85,.58],[.85,.58],[.85,.58],[.85,.58],[.85,.58],[.85,.58],[.85,.58],[.85,.58]]
};

export function friendAliasMuzzle(frame:InklingFrame,facing:number):MuzzleOffset{
 const r=atlasRows[frame.row][frame.index],[u,v]=anchors[frame.row][frame.index];
 const unit=1.49/(46*681/673),sx=unit*844/835,sy=unit*681/673;
 // This matches the existing shooting-sprite shift in InklingAtlas.show.
 const xShift=frame.row==='shoot'||frame.row==='walkshoot'?3*unit:0;
 return {x:facing*((u-.5)*r.w*sx+xShift),y:(r.baseline-r.y-v*r.h)*sy};
}
