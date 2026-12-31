/** The levels, and which one is being played. */
import {areaTheme} from '../chamber-art';
import {BONUS} from '../maps';
import {playableCourses} from '../world';
import {setLevels} from '../sim/campaign';
import {game} from '../sim/state';

export const courses=await playableCourses();
setLevels(courses);
const selectedMap=Number(new URLSearchParams(location.search).get('map')??0);
if(Number.isInteger(selectedMap)&&selectedMap>=0&&selectedMap<courses.length)game.courseIndex=selectedMap;
export const course=()=>courses[game.courseIndex];
// The campaign rooms have painted scenery. The bonus level stands over open water.
export const scenic=()=>game.courseIndex<BONUS;
export const courseTheme=()=>scenic()?areaTheme(game.courseIndex):'spillway' as const;
