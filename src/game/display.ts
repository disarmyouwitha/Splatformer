/** What the page remembers about how the game is shown. None of it changes how the game plays. */
import type * as T from 'three';

export type CameraView='side'|'top'|'angle';
export const display={
 closeView:false,
 cameraX:8,
 cameraY:3,
 /** Seconds left of the rattle after a turn that monsters refused, and of the notice that the view is free again. */
 refusedTurn:0,
 unlockedFor:0,
 particles:[] as {mesh:T.Mesh;vx:number;vy:number;life:number}[],
 surgeFlash:0,
 bombThrown:false,
 controllerReadyUntil:0
};
