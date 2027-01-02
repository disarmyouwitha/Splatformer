import {faces,unsupporting,drainKinds,crateSize,gateSize,gatesOf,patrolLimits,type Course,type PatrolLimits,type Platform} from './maps.ts';
import {deckAt,roomPlatform} from './room-shape.ts';

const coats=['friendly','hostile','wall','sealed','invisible','glass','background'];
const kinds=['drone','rival','sentry','lobber','boss','chum','smallfry','cohock','goldie','maws','scrapper'];
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=1000;
const point=(value:unknown):value is {x:number;y:number}=>{
 if(!value||typeof value!=='object')return false;
 const p=value as {x:unknown;y:unknown};return finite(p.x)&&finite(p.y);
};
export function cloneCourse(course:Course):Course{
 const {blockSize:_,...cloned}=structuredClone(course) as Course&{blockSize?:unknown};
 for(const platform of cloned.platforms){
  // Keep the current face and bake settings, dropping obsolete appearance data.
  const settings=platform[8];
  if(settings?.baked||settings?.building||settings?.panelIndex!==undefined||settings?.topOnly||settings?.uninkableFaces?.length)platform[8]={
   ...(settings.panelIndex!==undefined&&{panelIndex:settings.panelIndex}),
   ...(settings.baked&&{baked:true}),...(settings.building&&{building:settings.building}),...(settings.topOnly&&{topOnly:true}),...(settings.uninkableFaces?.length&&{uninkableFaces:settings.uninkableFaces})
  };
  else platform.splice(8);
  while(platform.length>4&&platform.at(-1)==null)platform.pop();
 }
 return cloned;
}
function validPlatformDepth(p:Platform){
 const settings=p[8],sealed=settings?.uninkableFaces;
 if(settings!=null&&(typeof settings!=='object'||Array.isArray(settings)||
  settings.building!==undefined&&(!Number.isSafeInteger(settings.building)||settings.building<1)||
  settings.panelIndex!==undefined&&(!Number.isInteger(settings.panelIndex)||settings.panelIndex< -1||settings.panelIndex>119)||
  settings.baked!==undefined&&settings.baked!==true||
  settings.topOnly!==undefined&&settings.topOnly!==true||
  sealed!==undefined&&(!Array.isArray(sealed)||sealed.length>6||new Set(sealed).size!==sealed.length||!sealed.every(f=>faces.includes(f)))))return false;
 return (p[5]==null||p[5]===-1||p[5]===1)&&(p[6]==null||finite(p[6]))&&(p[7]==null||(finite(p[7])&&p[7]>=.8&&p[7]<=150));
}
export function validCourse(value:unknown):value is Course{
 if(!value||typeof value!=='object')return false;
 const c=value as Course;
 if(typeof c.name!=='string'||!c.name.trim()||c.name.length>140||!point(c.start)||!Array.isArray(c.platforms)||c.platforms.length<1
  ||c.platforms.length>120||
    !Array.isArray(c.puzzles)||c.puzzles.length>12||!Array.isArray(c.enemies)||c.enemies.length>60)return false;
 // Levels of the old side-scrolling game have no `square`. They no longer load.
 if(c.square!==true||(c.ghostFloor!==undefined&&c.ghostFloor!==true)||c.platforms[0]?.[5]!=null||unsupporting(c.platforms[0]?.[4]))return false;
 if(!c.platforms.every(p=>Array.isArray(p)&&(p as unknown[]).length<=9&&validPlatformDepth(p)&&p.slice(0,4).length===4
  &&p.slice(0,4).every(finite)&&p[2]>=.8&&p[2]<=150&&p[3]>=.4&&p[3]<=100&&(p[4]==null||coats.includes(p[4]))))return false;
 if(c.camera!==undefined&&(!c.camera||typeof c.camera!=='object'||!['runner','level'].includes(c.camera.pivot)||
  !finite(c.camera.zoom)||c.camera.zoom<20||c.camera.zoom>1000))return false;
 const onDeck=(p:{x:number;y:number})=>c.platforms.some((b,
  i)=>!(i===0&&c.ghostFloor)&&!unsupporting(b[4])&&p.x>=b[0]&&p.x<=b[0]+b[2]&&Math.abs(p.y-b[1])<.001);
 if(!onDeck(c.start))return false;
 if(c.start.z!==undefined&&(!finite(c.start.z)||deckAt(c,c.start.x,c.start.y,c.start.z)<0))return false;
 if(!c.enemies.every(e=>point(e)&&onDeck(e)&&(e.z===undefined||(finite(e.z)&&enemyDeck(c,e)>=0))&&kinds.includes(e.kind)
  &&(e.range===undefined||(finite(e.range)&&e.range>=0))
  &&(e.patrol===undefined||(e.patrol&&finite(e.patrol.left)&&e.patrol.left>=0&&finite(e.patrol.right)&&e.patrol.right>=0&&
   [e.patrol.back,e.patrol.front].every(n=>n===undefined||finite(n)&&n>=0)))))return false;
 const placed=(p:{x:number;y:number;z?:number})=>point(p)&&onDeck(p)&&(p.z===undefined||(finite(p.z)&&deckAt(c,p.x,p.y,p.z)>=0));
 if(c.eggs!==undefined&&(!Array.isArray(c.eggs)||c.eggs.length>60||!c.eggs.every(placed)))return false;
 if(c.crates!==undefined&&(!Array.isArray(c.crates)||c.crates.length>60||
  !c.crates.every(crate=>placed(crate)&&(crate.key===undefined||typeof crate.key==='boolean'))))return false;
 const gates=gatesOf(c);
 if(!Array.isArray(gates)||gates.length>60||!gates.every(gate=>placed(gate)&&finite(gate.height)&&gate.height>=1.2&&
  [gate.width,gate.depth].every(n=>n===undefined||finite(n)&&n>=.5&&n<=150))||gates.length>keyCount(c))return false;
 if(c.drains!==undefined&&(!Array.isArray(c.drains)||c.drains.length>20||!c.drains.every(d=>
  point(d)&&finite(d.z)&&deckAt(c,d.x,d.y,d.z)>=0&&drainKinds.includes(d.kind)&&Number.isInteger(d.count)&&d.count>=1
   &&d.count<=3)))return false;
 return c.puzzles.every(p=>placed(p)&&typeof p.name==='string'&&p.name.length<200&&typeof p.tip==='string'&&p.tip.length<1500
  &&(p.stealth===undefined||typeof p.stealth==='boolean')&&(p.label===undefined||!!p.label&&[p.label.x,p.label.y,p.label.z].every(finite))&&
  (p.guard===undefined||(Number.isInteger(p.guard)&&p.guard>=0&&p.guard<c.enemies.length))&&
  (p.ink===undefined||(p.ink!==null&&Number.isInteger(p.ink.block)&&p.ink.block>=0&&p.ink.block<c.platforms.length
   &&!unsupporting(c.platforms[p.ink.block][4])&&finite(p.ink.at)&&p.ink.at>=0&&p.ink.at<=c.platforms[p.ink.block][2])));
}
const keyCount=(c:Course)=>(c.crates??[]).filter(crate=>crate.key).length;
export function courseProblem(c:Course){
 const doors=gatesOf(c).length,keys=keyCount(c);
 if(doors>keys)return `${doors} locked door${doors>1?'s':''}, but ${keys} key${keys===1?'':'s'}. Place a Key from Object, or tick Holds a key on a crate.`;
 if(!validCourse(c))return 'Check the platform dimensions and make sure every marker and object is on a ledge.';
 const box=(at:{x:number;y:number;z?:number},width:number,height:number,depth:number)=>
  ({x:at.x-width/2,y:at.y,z:(at.z??roomPlatform(c,Math.max(0,deckAt(c,at.x,at.y))).z)-depth/2,width,height,depth});
 // A crate is a little wider than its 1 m cell. It may still stand right beside a wall or another crate.
 const props=[
  ...(c.eggs??[]).map(at=>box(at,.72,.72,.72)),
  ...(c.crates??[]).map(at=>box(at,1,crateSize,1)),
  ...gatesOf(c).map(gate=>box(gate,gateSize(gate).width,gate.height,gateSize(gate).depth))
 ],start=box(c.start,.78,1.15,c.start.z===undefined?1000:.78);
 const solids=c.platforms.flatMap(([x,top,width,height,coat],i)=>{
  if(i===0&&c.ghostFloor||unsupporting(coat))return [];
  const {z,depth}=roomPlatform(c,i);
  return [{x,y:top-height,z:z-depth/2,width,height,depth}];
 });
 for(const [i,r] of props.entries()){
  const intersects=(b:typeof r)=>b.x<r.x+r.width-.001&&b.x+b.width>r.x+.001&&b.y<r.y+r.height-.001&&b.y+b.height>r.y+.001&&
   b.z<r.z+r.depth-.001&&b.z+b.depth>r.z+.001;
  if(solids.some(intersects))return 'Move the crate or door out of the platform, or shorten the door.';
  if(props.slice(i+1).some(intersects))return 'Separate overlapping crates and doors.';
  if(intersects(start))return 'Move the crate or door away from the player spawn.';
 }
 return null;
}

function onPlatform(point:{x:number;y:number},b:Platform){return Math.abs(point.y-b[1])<.001&&point.x>=b[0]&&point.x<=b[0]+b[2];}
/** The platform a monster stands on, or -1. */
export function enemyDeck(course:Course,enemy:{x:number;y:number;z?:number}){
 return course.platforms.findIndex((b,i)=>{
  if((i===0&&course.ghostFloor)||unsupporting(b[4])||!onPlatform(enemy,b))return false;
  if(enemy.z===undefined)return true;
  const deck=roomPlatform(course,i);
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
