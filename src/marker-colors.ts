/** The colors of the markers in the level editor. */
import type {Drawing} from './corner-blocks.ts';

export const markColors={spawn:'#62ead3',checkpoint:'#ffce77',exit:'#ff6f91',monster:'#b26cff',drain:'#adf44e',object:'#ffc12e'} as const;
/** The last checkpoint is the exit, and has its own color. */
export const checkpointColor=(drawing:Drawing,index:number)=>index===drawing.checkpoints.length-1?markColors.exit:markColors.checkpoint;
