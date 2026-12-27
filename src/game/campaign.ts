/** The levels, and which one is being played. */
import {areaTheme} from '../chamber-art';
import {BONUS} from '../maps';
import {playableCourses} from '../world';
import {game} from './state';

export const courses=await playableCourses();
export const selectedMap=Number(new URLSearchParams(location.search).get('map')??0);
export const course=()=>courses[game.courseIndex];
// The campaign rooms have painted scenery. The bonus level stands over open water.
export const scenic=()=>game.courseIndex<BONUS;
export const courseTheme=()=>scenic()?areaTheme(game.courseIndex):'spillway' as const;
