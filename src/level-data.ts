import {courses,drainKinds,crateSize,gateWidth,patrolLimits,wallTextures,platformFaces,type Course,type EnemyKind,type PatrolLimits,type Platform} from './maps.ts';

import {resolveSquareSpawn,squareDeckAt,squarePlatform,squareSpawnDepth} from './square-course.ts';

const STORAGE_KEY='splatformer.edited-courses.v1';
const coats=['friendly','hostile','wall','sealed','invisible'];
const kinds=['drone','rival','sentry','lobber','boss','chum','smallfry','cohock','goldie','maws','scrapper'];
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=1000;
const point=(value:unknown):value is {x:number;y:number}=>{
 if(!value||typeof value!=='object')return false;
 const p=value as {x:unknown;y:unknown};return finite(p.x)&&finite(p.y);
};
export function cloneCourse(course:Course):Course{
 const cloned=structuredClone(course);
 for(const platform of cloned.platforms)while(platform.length>4&&platform.at(-1)==null)platform.pop();
 return cloned;
}
function validPlatformDepth(p:Platform,square:boolean){
 return (!p[8]?.layer||square)&&
  (p[5]==null||(square&&(p[5]===-1||p[5]===1)))&&
  (p[6]==null||(square&&finite(p[6])))&&
  (p[7]==null||(square&&finite(p[7])&&p[7]>=.8&&p[7]<=150));
}
function validWallAppearance(value:Platform[8]){
 if(value==null)return true;
 if(typeof value!=='object'||Array.isArray(value))return false;
 return Object.keys(value).every(key=>key==='texture'||key==='color'||key==='fixedDepth'||key==='uninkableFaces'||key==='faceProjection'||key==='layer')&&
  (value.layer===undefined||value.layer==='background'||value.layer==='foreground')&&
  (value.faceProjection===undefined||value.faceProjection!==null&&typeof value.faceProjection==='object'&&!Array.isArray(value.faceProjection)&&
   Object.entries(value.faceProjection).every(([face,mode])=>platformFaces.includes(face as typeof platformFaces[number])&&(mode==='fixed'||mode==='aligned')))&&
  (value.uninkableFaces===undefined||Array.isArray(value.uninkableFaces)&&value.uninkableFaces.length<=platformFaces.length&&
   new Set(value.uninkableFaces).size===value.uninkableFaces.length&&value.uninkableFaces.every(face=>platformFaces.includes(face)))&&
  (value.fixedDepth===undefined||typeof value.fixedDepth==='boolean')&&
  (value.texture===undefined||typeof value.texture==='string'&&Object.hasOwn(wallTextures,value.texture))&&
  (value.color===undefined||typeof value.color==='string'&&/^#[0-9a-f]{6}$/i.test(value.color));
}
export function validCourse(value:unknown):value is Course{
 if(!value||typeof value!=='object')return false;
 const c=value as Course;
 if(typeof c.name!=='string'||!c.name.trim()||c.name.length>140||!point(c.start)||!Array.isArray(c.platforms)||c.platforms.length<1||c.platforms.length>120||
    !Array.isArray(c.puzzles)||(c.square?c.puzzles.length>3:c.puzzles.length!==3)||!Array.isArray(c.enemies)||c.enemies.length>60)return false;
 if(c.ghostFloor!==undefined&&(!c.square||c.ghostFloor!==true))return false;
 if(c.square!==undefined&&(c.square!==true||c.platforms[0]?.[5]!=null||c.platforms[0]?.[4]==='glass'))return false;
 if(!c.platforms.every(p=>Array.isArray(p)&&p.length<=9&&validWallAppearance(p[8])&&validPlatformDepth(p,!!c.square)&&p.slice(0,4).length===4&&p.slice(0,4).every(finite)&&p[2]>=.8&&p[2]<=150&&p[3]>=.4&&p[3]<=100&&(p[4]==null||(coats.includes(p[4])||(c.square&&p[4]==='glass')))))return false;
 const onDeck=(p:{x:number;y:number})=>c.platforms.some((b,i)=>!(i===0&&c.ghostFloor)&&b[4]!=='glass'&&!b[8]?.layer&&p.x>=b[0]&&p.x<=b[0]+b[2]&&Math.abs(p.y-b[1])<.001);
 if(!onDeck(c.start))return false;
 if(c.start.z!==undefined&&(!c.square||!finite(c.start.z)||squareDeckAt(c,c.start.x,c.start.y,c.start.z)<0))return false;
 if(!c.enemies.every(e=>point(e)&&onDeck(e)&&(e.z===undefined||(!!c.square&&finite(e.z)&&enemyDeck(c,e)>=0))&&kinds.includes(e.kind)
  &&(e.range===undefined||(finite(e.range)&&e.range>=0))
  &&(e.patrol===undefined||(e.patrol&&finite(e.patrol.left)&&e.patrol.left>=0&&finite(e.patrol.right)&&e.patrol.right>=0))))return false;
 if(c.eggs!==undefined&&(!Array.isArray(c.eggs)||c.eggs.length>60||!c.eggs.every(e=>point(e)&&onDeck(e))))return false;
 if(c.crates!==undefined&&(!Array.isArray(c.crates)||c.crates.length>60||
  !c.crates.every(crate=>point(crate)&&onDeck(crate)&&(crate.key===undefined||typeof crate.key==='boolean'))))return false;
 if((c.crates??[]).filter(crate=>crate.key).length>1)return false;
 if(c.gate!==undefined&&(!point(c.gate)||!onDeck(c.gate)||!finite(c.gate.height)||
  c.gate.height<1.2||!(c.crates??[]).some(crate=>crate.key)))return false;
 if(c.drains!==undefined&&(!c.square||!Array.isArray(c.drains)||c.drains.length>20||!c.drains.every(d=>
  point(d)&&finite(d.z)&&squareDeckAt(c,d.x,d.y,d.z)>=0&&drainKinds.includes(d.kind)&&Number.isInteger(d.count)&&d.count>=1&&d.count<=3)))return false;
 return c.puzzles.every(p=>point(p)&&onDeck(p)&&typeof p.name==='string'&&p.name.length<200&&typeof p.tip==='string'&&p.tip.length<1500&&(p.stealth===undefined||typeof p.stealth==='boolean')&&
  (p.guard===undefined||(Number.isInteger(p.guard)&&p.guard>=0&&p.guard<c.enemies.length))&&
  (p.ink===undefined||(p.ink!==null&&Number.isInteger(p.ink.block)&&p.ink.block>=0&&p.ink.block<c.platforms.length&&c.platforms[p.ink.block][4]!=='glass'&&finite(p.ink.at)&&p.ink.at>=0&&p.ink.at<=c.platforms[p.ink.block][2])));
}
export function oldBrowserLevels():Record<string,Course>{
 try{
  const raw=JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}');
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
  return Object.fromEntries(Object.entries(raw).filter(([key,value])=>/^\d+$/.test(key)&&Number(key)<courses.length&&validCourse(value))) as Record<string,Course>;
 }catch{return {};}
}
export type Prop={kind:'crate'|'gate'|'egg';index:number};
export type Marker={kind:'start'|'puzzle'|'enemy';index:number}|Prop;
export function isProp(marker:Marker):marker is Prop{return marker.kind==='crate'||marker.kind==='gate'||marker.kind==='egg';}
export function propBounds(course:Course,prop:Prop){
 const pos=markerData(course,prop);
 if(prop.kind==='egg')return {x:pos.x-.36,y:pos.y,width:.72,height:.72};
 const width=prop.kind==='gate'?gateWidth:crateSize;
 const height=prop.kind==='gate'?course.gate!.height:crateSize;
 return {x:pos.x-width/2,y:pos.y,width,height};
}
export function chooseKey(course:Course,which:number|null){
 const next=cloneCourse(course);
 for(const [i,crate] of (next.crates??[]).entries()){
  if(i===which)crate.key=true;
  else delete crate.key;
 }
 return next;
}
export function removeProp(course:Course,prop:Prop){
 const next=cloneCourse(course);
 if(prop.kind==='gate')delete next.gate;
 else if(prop.kind==='egg')next.eggs?.splice(prop.index,1);
 else next.crates?.splice(prop.index,1);
 return next;
}

export function addEnemy(course:Course,kind:EnemyKind,x:number,y:number){
 if(course.enemies.length>=60)return course;
 const next=cloneCourse(course);
 const index=next.enemies.push({kind,x,y})-1;
 return moveMarker(next,{kind:'enemy',index},x,y);
}

export function removeEnemy(course:Course,index:number){
 if(!course.enemies[index])return course;
 const next=cloneCourse(course);
 next.enemies.splice(index,1);
 for(const puzzle of next.puzzles){
  if(puzzle.guard===index)delete puzzle.guard;
  else if(puzzle.guard!==undefined&&puzzle.guard>index)puzzle.guard--;
 }
 return next;
}

export function courseProblem(c:Course){
 if(c.gate&&!c.crates?.some(crate=>crate.key))return 'Choose a key crate for the locked door.';
 if(!validCourse(c))return 'Check the platform dimensions and make sure every marker and object is on a ledge.';
 const props=courseMarkers(c).filter(e=>isProp(e.marker)).map(entry=>propBounds(c,entry.marker as Prop));
 for(const [i,r] of props.entries()){
  const intersects=(x:number,y:number,w:number,h:number)=>
   x<r.x+r.width-.001&&x+w>r.x+.001&&y<r.y+r.height-.001&&y+h>r.y+.001;
  if(c.platforms.some(([x,top,w,h,coat],i)=>!(i===0&&c.ghostFloor)&&coat!=='glass'&&intersects(x,top-h,w,h)))return 'Move the crate or door out of the platform, or shorten the door.';
  if(props.slice(i+1).some(b=>intersects(b.x,b.y,b.width,b.height)))return 'Separate overlapping crates and doors.';
  if(intersects(c.start.x-.39,c.start.y,.78,1.15))return 'Move the crate or door away from the player spawn.';
 }
 return null;
}

export function courseMarkers(course:Course):{marker:Marker;x:number;y:number;label:string}[]{
 return [
  {marker:{kind:'start',index:0},...course.start,label:'SPAWN'},
  ...course.puzzles.map((p,index)=>({marker:{kind:'puzzle' as const,index},x:p.x,y:p.y,label:index===course.puzzles.length-1?'LAUNCH PAD':'CHECKPOINT '+(index+1)})),
  ...(course.eggs??[]).map((egg,index)=>({marker:{kind:'egg' as const,index},x:egg.x,y:egg.y,label:'GOLDEN EGG '+(index+1)})),
  ...(course.crates??[]).map((crate,index)=>({marker:{kind:'crate' as const,index},x:crate.x,y:crate.y,label:(crate.key?'KEY CRATE ':'CRATE ')+(index+1)})),
  ...(course.gate?[{marker:{kind:'gate' as const,index:0},x:course.gate.x,y:course.gate.y,label:'LOCKED DOOR'}]:[]),
  ...course.enemies.map((e,index)=>({marker:{kind:'enemy' as const,index},x:e.x,y:e.y,label:e.kind.toUpperCase()}))
 ];
}
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
function markerData(c:Course,m:Marker){
 switch(m.kind){
  case 'start':return c.start;
  case 'puzzle':return c.puzzles[m.index];
  case 'enemy':return c.enemies[m.index];
  case 'egg':return c.eggs![m.index];
  case 'crate':return c.crates![m.index];
  case 'gate':return c.gate!;
 }
}
export function markerOnPlatform(point:{x:number;y:number},b:Platform){return Math.abs(point.y-b[1])<.001&&point.x>=b[0]&&point.x<=b[0]+b[2];}
function safeX(b:Platform,x:number,marker?:Marker){
 const half=marker?.kind==='egg' ? .36:marker?.kind==='crate'?crateSize/2:marker?.kind==='gate'?gateWidth/2:.18;
 const margin=Math.min(half,b[2]/2);
 return clamp(x,b[0]+margin,b[0]+b[2]-margin);
}
function fitEnemy(c:Course,m:Marker,b:Platform){
 if(m.kind!=='enemy')return;
 const e=c.enemies[m.index];
 if(e.range!==undefined)e.range=Math.max(0,Math.min(e.range,e.x-b[0],b[0]+b[2]-e.x));
 if(e.patrol){
  e.patrol.left=Math.min(e.patrol.left,e.x-b[0]);
  e.patrol.right=Math.min(e.patrol.right,b[0]+b[2]-e.x);
 }
}
/** The platform a monster stands on, or -1. */
export function enemyDeck(course:Course,enemy:{x:number;y:number;z?:number}){
 return course.platforms.findIndex((b,i)=>{
  if((i===0&&course.ghostFloor)||b[4]==='glass'||b[8]?.layer||!markerOnPlatform(enemy,b))return false;
  if(enemy.z===undefined)return true;
  const deck=squarePlatform(course,i);
  return Math.abs(deck.z-enemy.z)<=deck.depth/2;
 });
}
export function patrolEndpoints(course:Course,index:number,margin=0):PatrolLimits{
 const enemy=course.enemies[index];
 const deck=course.platforms[enemyDeck(course,enemy)];
 if(!deck)return {left:enemy.x,right:enemy.x};
 const limits=patrolLimits(enemy);
 return {
  left:Math.min(enemy.x,Math.max(deck[0]+margin,enemy.x-limits.left)),
  right:Math.max(enemy.x,Math.min(deck[0]+deck[2]-margin,enemy.x+limits.right))
 };
}
export function movePatrolEnd(course:Course,index:number,side:keyof PatrolLimits,x:number,margin=0){
 const next=cloneCourse(course);
 const enemy=next.enemies[index];
 const endpoints=patrolEndpoints(next,index,margin);
 const deck=next.platforms[enemyDeck(next,enemy)];
 if(!deck)return next;
 const limits={left:enemy.x-endpoints.left,right:endpoints.right-enemy.x};
 limits[side]=side==='left'?enemy.x-clamp(x,Math.min(deck[0]+margin,enemy.x),enemy.x)
  :clamp(x,enemy.x,Math.max(deck[0]+deck[2]-margin,enemy.x))-enemy.x;
 enemy.patrol=limits;
 return next;
}
/** Keep entities and targets attached to their platform throughout a move or resize. */
export function changePlatform(course:Course,index:number,next:Platform){
 const old=course.platforms[index],c=cloneCourse(course);
 const dimensions=next.slice(0,4) as Platform;
 if(next[4]!=null||old.length>5)dimensions.push(next[4]??null,...old.slice(5));
 c.platforms[index]=dimensions;
 const mapX=(x:number,marker?:Marker)=>safeX(next,next[0]+(x-old[0])/old[2]*next[2],marker);
 for(const entry of courseMarkers(course)){
  if((index===0&&course.ghostFloor)||!markerOnPlatform(entry,old))continue;
  if(entry.marker.kind==='start'&&course.square&&course.start.z!==undefined&&
   squareDeckAt(course,course.start.x,course.start.y,course.start.z)!==index)continue;
  const point=markerData(c,entry.marker);
  point.x=mapX(entry.x,entry.marker);point.y=next[1];
  if(entry.marker.kind==='enemy'){
   const patrol=c.enemies[entry.marker.index].patrol;
   if(patrol){
    patrol.left*=next[2]/old[2];
    patrol.right*=next[2]/old[2];
   }
  }
  fitEnemy(c,entry.marker,next);
 }
 for(const [i,drain] of (course.drains??[]).entries())if(squareDeckAt(course,drain.x,drain.y,drain.z)===index){
  c.drains![i].x=mapX(drain.x);c.drains![i].y=next[1];
 }
 for(const puzzle of c.puzzles)if(puzzle.ink?.block===index)puzzle.ink.at=mapX(old[0]+puzzle.ink.at)-next[0];
 return c;
}
export function moveMarker(course:Course,marker:Marker,x:number,y:number,platform?:number,z?:number){
 const c=cloneCourse(course),point=markerData(c,marker);
 let winner=0,distance=Infinity;
 for(const [i,b] of c.platforms.entries()){
  if(b[4]==='glass'||(i===0&&c.ghostFloor)||(platform!==undefined&&platform!==i))continue;
  const dx=x-clamp(x,b[0],b[0]+b[2]),dy=y-b[1],d=dx*dx+dy*dy;
  if(d<distance){distance=d;winner=i;}
 }
 const b=c.platforms[winner];
 point.x=safeX(b,x,marker);point.y=b[1];
 if(marker.kind==='start'&&c.square){
  const deck=squarePlatform(c,winner);
  const margin=Math.min(.18,deck.depth/2);
  c.start.z=clamp(z??(winner===0?squareSpawnDepth(c):deck.z),deck.z-deck.depth/2+margin,deck.z+deck.depth/2-margin);
  c.start.y=resolveSquareSpawn(c).y;
 }
 if(marker.kind==='enemy'&&c.enemies[marker.index].z!==undefined){
  const deck=squarePlatform(c,winner);
  c.enemies[marker.index].z=clamp(c.enemies[marker.index].z!,deck.z-deck.depth/2,deck.z+deck.depth/2);
 }
 if(marker.kind==='puzzle'){
  const ink=c.puzzles[marker.index].ink;
  if(ink){ink.block=winner;ink.at=point.x-b[0];}
 }
 fitEnemy(c,marker,b);
 return c;
}
export function removePlatform(course:Course,index:number){
 const old=course.platforms[index];
 if((course.square&&index===0)||course.platforms.length<=1||courseMarkers(course).some(m=>markerOnPlatform(m,old))||course.puzzles.some(p=>p.ink?.block===index)||
  course.drains?.some(d=>squareDeckAt(course,d.x,d.y,d.z)===index))return null;
 const c=cloneCourse(course);c.platforms.splice(index,1);
 for(const p of c.puzzles)if(p.ink&&p.ink.block>index)p.ink.block--;
 return c;
}
