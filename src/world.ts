import {courses,type Course} from './maps.ts';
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

export async function publishCourse(index:number,course:Course,previous:string){
 const current=await fetchCourse(index);
 if(JSON.stringify(current)!==previous){
  throw new Error('This map changed on the server. Export your draft before reloading to compare.');
 }
 const response=await fetch(levelUrl(index),{
  method:'PUT',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(course,null,2),signal:AbortSignal.timeout(60000)
 });
 if(response.status===401)throw new Error('Publishing needs the editor password. Click Save to World to retry.');
 if(!response.ok)throw new Error('Save failed. Your edits are still in the editor.');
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
