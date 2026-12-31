/** Loading, saving and copying levels. */
import {layoutOf,localCourses,saveLocal,publishCourse} from '../world.ts';
import {courses as campaign,type Course} from '../maps.ts';
import {cloneCourse,validCourse} from '../level-data.ts';
import {cellIndex,type Spot,type Drawing,spotKey,toCourse,fromCourse,starterDrawing,restoreBlocks,upgradeDraft} from '../corner-blocks.ts';
import {isLocal,MAP,TITLE,NAME,LEVELS,courses,DRAFT} from './level.ts';
import {ed,$,undo,redo,deselect} from './state.ts';
import {look} from './view.ts';
import {discard,clearDraft,refresh} from './draft.ts';
import {framingDistance} from './camera.ts';

async function fetchPublished(){
 if(isLocal){
  const saved=localCourses()[MAP-campaign.length];
  if(!saved)throw new Error('Could not read the local copy.');
  return cloneCourse(saved);
 }
 const response=await fetch(`/world/${MAP}.json`,{cache:'no-store'});
 const course=await response.json();
 if(!response.ok||!validCourse(course))throw new Error('Could not read the saved '+TITLE+'.');
 return cloneCourse(course);
}
/** The drawing as a level, with the camera of the saved one. */
export function drawnCourse():Course{
 const {camera}=ed.published?JSON.parse(ed.published) as Course:{};
 return {...toCourse(ed.drawing,NAME),...(camera&&{camera})};
}
function createLevel(copy:boolean){
 const name=prompt('Name for the new level on this device',copy?TITLE+' copy':'')?.trim();
 if(!name)return;
 try{
  const center=cellIndex(0),spawn:Spot=[center,-1,center];
  const blank:Drawing={blockSize:1,cells:{[spotKey(spawn)]:'floor'},spawn,checkpoints:[]};
  const course=copy?{...drawnCourse(),name}:toCourse(blank,name);
  if(!validCourse(course))throw new Error('Use a name of up to 140 characters.');
  const index=saveLocal(course);
  location.search='?level='+index;
 }catch(error){$('status').textContent=(error as Error).message;}
}
$('new-level').onclick=()=>createLevel(false);
$('save-as').onclick=()=>createLevel(true);
discard.onclick=async()=>{
 if(!confirm('Discard unsaved edits to '+TITLE+' and reload the saved level?'))return;
 const expected=ed.draftText;
 discard.disabled=true;
 try{
  const saved=await fetchPublished();
  const built=fromCourse(saved);
  if(!built)throw new Error('Could not rebuild the saved level. Your draft is still here.');
  if(ed.draftText!==expected)throw new Error('The draft changed while loading. Try again.');
  clearDraft(expected);
  ed.published=JSON.stringify(saved);
  undo.length=redo.length=0;
  ed.selected=[];deselect();
  showDrawing(built);
  $('status').textContent='Saved level restored.';
 }catch(error){$('status').textContent=(error as Error).message;}
 finally{discard.disabled=false;}
};
if(isLocal)$('save').textContent='Save locally';
$('save').onclick=async()=>{
 const expected=ed.draftText;
 let course=drawnCourse();
 try{
  if(isLocal){
   const now=localCourses()[MAP-campaign.length];
   if(!now||layoutOf(now)!==layoutOf(JSON.parse(ed.published)))throw new Error('This copy changed. Reload before saving.');
   course={...course,camera:now.camera};
   saveLocal(course,MAP);
  }else course=await publishCourse(MAP,course,ed.published);
  ed.published=JSON.stringify(cloneCourse(course));
  if(expected!==ed.draftText){$('status').textContent='Saved. Newer edits are still in your draft.';return;}
  clearDraft(expected);
  $('status').textContent=isLocal?'Saved on this device.':'Saved. '+TITLE+' in the game now uses this layout.';
 }catch(error){$('status').textContent=(error as Error).message;}
};

const picker=$<HTMLSelectElement>('level');
for(const index of LEVELS)picker.add(new Option(courses[index].name+(index>=campaign.length?' (local)':''),String(index)));
picker.value=String(MAP);
picker.onchange=()=>{location.search='?level='+picker.value;};
$<HTMLAnchorElement>('open').href='/?map='+MAP;

export async function load(){
 let saved:Course|undefined;
 try{saved=await fetchPublished();ed.published=JSON.stringify(saved);}
 catch(error){$('status').textContent=(error as Error).message;}
 let draft:Drawing|undefined;
 try{
  ed.draftText=localStorage.getItem(DRAFT);
  discard.hidden=!ed.draftText;
  if(ed.draftText)draft=upgradeDraft(JSON.parse(ed.draftText));
 }catch{/* start from the saved course */}
 const built=saved&&fromCourse(saved);
 showDrawing(draft??built??starterDrawing());
 if(draft)$('status').textContent='Restored your unsaved drawing.';
 else if(saved&&!built)$('status').textContent='The spawn of the saved '+TITLE
  +' is not on a surface, so this is a new drawing. The game keeps the old one until you save.';
}
function showDrawing(next:Drawing){
 restoreBlocks(next);
 ed.drawing=next;
 if(ed.drawing.keep)ed.drawing.keep.name=NAME;
 look.distance=framingDistance();
 refresh();
}
