/** Which level the editor has open, and where its draft is kept. */
import {courses as campaign,BONUS} from '../maps.ts';
import {localCourses} from '../world.ts';

// Every turnable course can be opened; ?level= picks one.
export const courses=[...campaign,...localCourses()];
export const LEVELS=courses.map((_,index)=>index);
const asked=Number(new URLSearchParams(location.search).get('level')??LEVELS[0]);
export const MAP=LEVELS.includes(asked)?asked:LEVELS[0];
export const NAME=courses[MAP].name,TITLE=NAME.split('· ')[1]??NAME;
export const isLocal=MAP>=campaign.length;
// Keep old browser drafts attached to their local slot when a shared level is added.
const draftSlot=isLocal?MAP-campaign.length+BONUS+1:MAP;
export const DRAFT='splatformer.corner-editor.draft.v1'+(MAP===BONUS?'':isLocal||MAP<BONUS?'.'+draftSlot+'.exact':'.shared.'+MAP+'.exact');
// The campaign rooms used to come after the bonus level. Bring drafts along to their new numbers.
if(MAP<BONUS)try{
 const old='splatformer.corner-editor.draft.v1.'+(MAP+BONUS+1)+'.exact',text=localStorage.getItem(old);
 if(text&&!localStorage.getItem(DRAFT)){localStorage.setItem(DRAFT,text);localStorage.removeItem(old);}
}catch{/* start from the saved course */}
