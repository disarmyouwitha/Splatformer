import {courses,type Course,type LevelCamera} from './maps.ts';
import {cloneCourse,validCourse} from './level-data.ts';

const levelUrl=(index:number)=>'/world/'+index+'.json';

async function fetchCourse(index:number){
 const response=await fetch(levelUrl(index),{cache:'no-store',signal:AbortSignal.timeout(6500)});
 if(!response.ok)throw new Error('World unavailable.');
 const course=await response.json();
 if(!validCourse(course))throw new Error('Invalid world file.');
 return cloneCourse(course);
}

export function fetchWorld(){
 return Promise.all(courses.map((_,i)=>fetchCourse(i)));
}

/** A level without its camera. The game saves that one, while the editor may have the level open. */
export const layoutOf=(course:Course)=>JSON.stringify({...course,camera:undefined});
/** Saves the editor's layout and keeps the camera the level has now. Returns the level as saved. */
export async function publishCourse(index:number,course:Course,previous:string){
 const current=await fetchCourse(index);
 if(!previous||layoutOf(current)!==layoutOf(JSON.parse(previous))){
  throw new Error('This map changed on the server. Export your draft before reloading to compare.');
 }
 const saved={...course,camera:current.camera};
 await put(index,saved);
 return saved;
}
/** Saves only how a level opens. The rest of it stays as it is in the file. */
export async function saveCamera(index:number,camera:LevelCamera){
 if(index<courses.length)await put(index,{...await fetchCourse(index),camera});
 else saveLocal({...localCourses()[index-courses.length],camera},index);
}
async function put(index:number,course:Course){
 const response=await fetch(levelUrl(index),{
  method:'PUT',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(course,null,2),signal:AbortSignal.timeout(60000)
 });
 if(response.status===401)throw new Error('Saving needs the editor password. Click Save again to retry.');
 if(!response.ok)throw new Error('Save failed. Nothing was changed.');
}

// Drafts travel directly between two same-origin tabs, without writing level data to disk.
export function previewCourse(index:number,course:Course){
 const id=crypto.randomUUID();
 const channel=new BroadcastChannel('splatformer-preview-'+id);
 const snapshot=cloneCourse(course);
 const timer=window.setTimeout(()=>channel.close(),30000);
 channel.onmessage=()=>{
  channel.postMessage(snapshot);
  clearTimeout(timer);channel.close();
 };
 return '/?map='+index+'#preview='+id;
}

async function receivePreview(){
 const id=new URLSearchParams(location.hash.slice(1)).get('preview');
 if(!id)return;
 history.replaceState(null,'',location.pathname+location.search);
 return new Promise<Course|undefined>(resolve=>{
  const channel=new BroadcastChannel('splatformer-preview-'+id);
  const timer=window.setTimeout(()=>{channel.close();resolve(undefined);},3500);
  channel.onmessage=event=>{
   clearTimeout(timer);channel.close();
   resolve(validCourse(event.data)?event.data:undefined);
  };
  channel.postMessage('ready');
 });
}

// Named copies are independent of the shared campaign and available in both pickers.
const copiesKey='splatformer.local-levels.v1';
export function localCourses():Course[]{
 try{
  const data=JSON.parse(localStorage.getItem(copiesKey)??'[]');
  return Array.isArray(data)?data.filter(validCourse):[];
 }catch{return [];}
}
export function saveLocal(course:Course,index?:number){
 const copies=localCourses();
 const slot=index===undefined?copies.length:index-courses.length;
 if(slot<0||slot>copies.length)throw new Error('Reload the editor to find this level.');
 if(copies[slot]?.name.toLowerCase()!==course.name.toLowerCase()&&
  [...courses,...copies].some(c=>c.name.toLowerCase()===course.name.toLowerCase()))
  throw new Error('Choose a different level name.');
 copies[slot]=cloneCourse(course);
 localStorage.setItem(copiesKey,JSON.stringify(copies));
 return courses.length+slot;
}

export async function playableCourses(){
 const [published,preview]=await Promise.all([
  fetchWorld().catch(()=>null),receivePreview()
 ]);
 const maps=courses.map((course,i)=>cloneCourse(published?.[i]??course));
 maps.push(...localCourses());
 const index=Number(new URLSearchParams(location.search).get('map'));
 if(preview&&maps[index])maps[index]=preview;
 return maps;
}
