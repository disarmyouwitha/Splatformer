import {courses,type Course,type Platform} from './maps.ts';

const STORAGE_KEY='splatformer.edited-courses.v1';
const coats=['friendly','hostile','wall','sealed'];
const kinds=['drone','rival','sentry','lobber','boss'];
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=1000;
const point=(value:unknown):value is {x:number;y:number}=>{
 if(!value||typeof value!=='object')return false;
 const p=value as {x:unknown;y:unknown};return finite(p.x)&&finite(p.y);
};
export function cloneCourse(course:Course):Course{
 const cloned=structuredClone(course);
 for(const platform of cloned.platforms)if(platform[4]==null)platform.length=4;
 return cloned;
}
export function validCourse(value:unknown):value is Course{
 if(!value||typeof value!=='object')return false;
 const c=value as Course;
 if(typeof c.name!=='string'||!c.name.trim()||!point(c.start)||!Array.isArray(c.platforms)||c.platforms.length<1||c.platforms.length>120||
    !Array.isArray(c.puzzles)||c.puzzles.length!==3||!Array.isArray(c.enemies)||c.enemies.length>60)return false;
 if(!c.platforms.every(p=>Array.isArray(p)&&p.slice(0,4).length===4&&p.slice(0,4).every(finite)&&p[2]>=.8&&p[2]<=150&&p[3]>=.4&&p[3]<=100&&(p[4]==null||coats.includes(p[4]))))return false;
 const onDeck=(p:{x:number;y:number})=>c.platforms.some(b=>p.x>=b[0]&&p.x<=b[0]+b[2]&&Math.abs(p.y-b[1])<.001);
 if(!onDeck(c.start))return false;
 if(!c.enemies.every(e=>point(e)&&onDeck(e)&&kinds.includes(e.kind)&&(e.range===undefined||(finite(e.range)&&e.range>=0))))return false;
 if(c.crates!==undefined&&(!Array.isArray(c.crates)||c.crates.length>60||
  !c.crates.every(crate=>point(crate)&&onDeck(crate)&&(crate.key===undefined||typeof crate.key==='boolean'))))return false;
 if(c.gate!==undefined&&(!point(c.gate)||!onDeck(c.gate)||!finite(c.gate.height)||
  c.gate.height<1.2||!(c.crates??[]).some(crate=>crate.key)))return false;
 return c.puzzles.every(p=>point(p)&&onDeck(p)&&typeof p.name==='string'&&typeof p.tip==='string'&&
  (p.guard===undefined||(Number.isInteger(p.guard)&&p.guard>=0&&p.guard<c.enemies.length))&&
  (p.ink===undefined||(p.ink!==null&&Number.isInteger(p.ink.block)&&p.ink.block>=0&&p.ink.block<c.platforms.length&&finite(p.ink.at)&&p.ink.at>=0&&p.ink.at<=c.platforms[p.ink.block][2])));
}
function savedLevels():Record<string,Course>{
 try{
  const raw=JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}');
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
  return Object.fromEntries(Object.entries(raw).filter(([key,value])=>/^\d+$/.test(key)&&Number(key)<courses.length&&validCourse(value))) as Record<string,Course>;
 }catch{return {};}
}
export function playableCourses():Course[]{const saved=savedLevels();return courses.map((course,i)=>cloneCourse(saved[String(i)]??course));}
export function saveCourse(index:number,course:Course){
 if(!validCourse(course))throw new Error('The level has a checkpoint or enemy that is not on a platform.');
 const saved=savedLevels();saved[String(index)]=cloneCourse(course);localStorage.setItem(STORAGE_KEY,JSON.stringify(saved));
}

export type Marker={kind:'start'|'puzzle'|'enemy';index:number};
export function courseMarkers(course:Course):{marker:Marker;x:number;y:number;label:string}[]{
 return [
  {marker:{kind:'start',index:0},...course.start,label:'SPAWN'},
  ...course.puzzles.map((p,index)=>({marker:{kind:'puzzle' as const,index},x:p.x,y:p.y,label:index===course.puzzles.length-1?'LAUNCH PAD':'CHECKPOINT '+(index+1)})),
  ...course.enemies.map((e,index)=>({marker:{kind:'enemy' as const,index},x:e.x,y:e.y,label:e.kind.toUpperCase()}))
 ];
}
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
function markerData(c:Course,m:Marker){return m.kind==='start'?c.start:m.kind==='puzzle'?c.puzzles[m.index]:c.enemies[m.index];}
export function markerOnPlatform(point:{x:number;y:number},b:Platform){return Math.abs(point.y-b[1])<.001&&point.x>=b[0]&&point.x<=b[0]+b[2];}
function safeX(b:Platform,x:number){return clamp(x,b[0]+.18,b[0]+b[2]-.18);}
function fitEnemy(c:Course,m:Marker,b:Platform){
 if(m.kind!=='enemy')return;
 const e=c.enemies[m.index];
 if(e.range!==undefined)e.range=Math.max(0,Math.min(e.range,e.x-b[0],b[0]+b[2]-e.x));
}
/** Keep entities and targets attached to their platform throughout a move or resize. */
export function changePlatform(course:Course,index:number,next:Platform){
 const old=course.platforms[index],c=cloneCourse(course);
 c.platforms[index]=next[4]?[...next]:[next[0],next[1],next[2],next[3]];
 const mapX=(x:number)=>safeX(next,next[0]+(x-old[0])/old[2]*next[2]);
 for(const entry of courseMarkers(course)){
  if(!markerOnPlatform(entry,old))continue;
  const point=markerData(c,entry.marker);
  point.x=mapX(entry.x);point.y=next[1];
  fitEnemy(c,entry.marker,next);
 }
 for(const prop of [...(c.crates??[]),...(c.gate?[c.gate]:[])]){
  if(markerOnPlatform(prop,old)){prop.x=mapX(prop.x);prop.y=next[1];}
 }
 for(const puzzle of c.puzzles)if(puzzle.ink?.block===index)puzzle.ink.at=mapX(old[0]+puzzle.ink.at)-next[0];
 return c;
}
export function moveMarker(course:Course,marker:Marker,x:number,y:number){
 const c=cloneCourse(course),point=markerData(c,marker);
 let winner=0,distance=Infinity;
 for(const [i,b] of c.platforms.entries()){
  const dx=x-clamp(x,b[0],b[0]+b[2]),dy=y-b[1],d=dx*dx+dy*dy;
  if(d<distance){distance=d;winner=i;}
 }
 const b=c.platforms[winner];
 point.x=safeX(b,x);point.y=b[1];
 if(marker.kind==='puzzle'){
  const ink=c.puzzles[marker.index].ink;
  if(ink){ink.block=winner;ink.at=point.x-b[0];}
 }
 fitEnemy(c,marker,b);
 return c;
}
export function removePlatform(course:Course,index:number){
 const old=course.platforms[index];
 if(course.platforms.length<=1||[...(course.crates??[]),...(course.gate?[course.gate]:[])].some(prop=>markerOnPlatform(prop,old))||courseMarkers(course).some(m=>markerOnPlatform(m,old))||course.puzzles.some(p=>p.ink?.block===index))return null;
 const c=cloneCourse(course);c.platforms.splice(index,1);
 for(const p of c.puzzles)if(p.ink&&p.ink.block>index)p.ink.block--;
 return c;
}
