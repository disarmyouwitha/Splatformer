/** Placing and erasing blocks, markers, monsters and objects. */
import * as T from 'three';
import {type Spot,toCourse,cubeRoofCenter,spotKey,LIMIT,supported,landing,cellIndex} from '../corner-blocks.ts';
import {quarterTurn} from '../quarter-turn.ts';
import {deckAt} from '../room-shape.ts';
import {type EnemyKind,type DrainSpawn} from '../maps.ts';
import {enemyDeck} from '../level-data.ts';
import {standOn} from '../monster-place.ts';
import {type ObjectKind,addObject,settle} from '../placed-objects.ts';
import {ed,MARKERS,$,unit,pieceAt,MOST_CHECKPOINTS,MOST_MONSTERS,MOST_DRAINS} from './state.ts';
import {aim,ray,up,cellAt,cursor} from './view.ts';
import {monsterList} from './placed.ts';

/** The spot at column u (in cells) of the current depth slice. */
function sliceSpot(u:number,j:number):Spot{
 const p=quarterTurn(u,ed.slice,(4-ed.view)%4);return [p.x+0,j,p.z+0];
}
export function apply(spot:Spot,erase:boolean){
 if(!erase&&ed.drawing.blockSize===1&&MARKERS.includes(ed.tool)){
  const [x,j,z]=spot,course=toCourse(ed.drawing),deck=deckAt(course,x,topOf(spot),z);
  const center=deck<0?undefined:cubeRoofCenter(course,deck,x,z);
  if(!center){
   $('status').textContent='Choose a surface with room for a full 1 m cube footprint.';
   return;
  }
  spot=[center.x,j,center.z];
  $('status').textContent='';
 }
 const [i,j,k]=spot,key=spotKey(spot);
 if(Math.abs(i*unit())>LIMIT.side*2||Math.abs(k*unit())>LIMIT.side*2||j<LIMIT.low||j>LIMIT.high)return;
 if(erase){
  const piece=ed.drawing.cells[key]?-1:pieceAt(spot);
  if(piece<0){delete ed.drawing.cells[key];if(ed.drawing.settings)delete ed.drawing.settings[key];
   }else ed.drawing.keep!.fixed!.splice(piece,1);
  return;
 }
 switch(ed.tool){
  case 'spawn':if(supported(ed.drawing,spot))ed.drawing.spawn=spot;return;
  case 'checkpoint':return toggleCheckpoint(spot);
  case 'monster':return addMonster(spot);
  case 'object':return placeObject(spot);
  case 'drain':return toggleDrain(spot);
  case 'select':case 'erase':return;
 }
 if(ed.drawing.cells[key]!==ed.tool&&ed.drawing.settings)delete ed.drawing.settings[key];
 ed.drawing.cells[key]=ed.tool;
 // The first block placed takes the spawn, so an empty drawing is playable at once.
 if(!supported(ed.drawing,ed.drawing.spawn))ed.drawing.spawn=spot;
}
/** The spot something can stand on. Near the edge of an exact platform, the closest one that is on it. */
const landingNear=([i,j,k]:Spot)=>[0,-1,1].map((d):Spot=>[i,j,k+d]).find(s=>landing(ed.drawing,s));
/** The height of the top of a spot, without rounding noise. */
const topOf=(spot:Spot)=>Math.round((spot[1]+1)*1e6)/1e6;
function toggleCheckpoint(spot:Spot){
 if(!supported(ed.drawing,spot))return;
 const {checkpoints}=ed.drawing,at=checkpoints.findIndex(s=>spotKey(s)===spotKey(spot));
 if(at>=0)checkpoints.splice(at,1);
 else if(checkpoints.push(spot)>MOST_CHECKPOINTS)checkpoints.shift();
}
function addMonster(spot:Spot){
 const at=landingNear(spot),list=monsterList();
 if(!at||list.length>=MOST_MONSTERS)return;
 const course=toCourse(ed.drawing),kind=$<HTMLSelectElement>('monster-kind').value as EnemyKind;
 const fresh={kind,x:unit()*at[0],y:topOf(at),z:unit()*at[2]},deck=enemyDeck(course,fresh);
 if(deck<0)return;
 list.push(standOn(course,fresh,deck,fresh.x,fresh.z));
 ed.chosen=list.length-1;ed.picked=undefined;
}
function placeObject(spot:Spot){
 const at=landingNear(spot);
 if(!at)return;
 monsterList();
 const course=toCourse(ed.drawing),kind=$<HTMLSelectElement>('object-kind').value as ObjectKind;
 const x=unit()*at[0],z=unit()*at[2],deck=deckAt(course,x,topOf(at),z);
 if(deck<0)return;
 const added=addObject(ed.drawing,course,kind,settle(course,kind,deck,x,z));
 if(typeof added==='string'){$('status').textContent=added;return;}
 ed.picked=added;ed.chosen=-1;$('status').textContent='';
}
function toggleDrain(spot:Spot){
 const at=landingNear(spot);
 if(!at)return;
 const kind=$<HTMLSelectElement>('drain-kind').value as DrainSpawn['kind'],count=Number($<HTMLSelectElement>('drain-count').value);
 const drains=ed.drawing.drains??=[],n=drains.findIndex(d=>spotKey(d.at)===spotKey(at));
 if(n<0){if(drains.length<MOST_DRAINS)drains.push({at,kind,count});}
 // Clicking a drain again removes it, unless the choices changed.
 else if(drains[n].kind===kind&&drains[n].count===count)drains.splice(n,1);
 else drains[n]={at,kind,count};
}
/** The spot under the pointer, and the plane a drag from there stays on. `onto` means the block itself, not the space against it. */
export function pick(x:number,y:number,onto:boolean):{spot:Spot;plane:T.Plane}|undefined{
 aim(x,y);
 if(ed.flat){
  const o=ray.ray.origin,u=cellIndex(quarterTurn(o.x,o.z,ed.view).x,unit());
  return {spot:sliceSpot(u,Math.floor(o.y)),plane:new T.Plane()};
 }
 const hit=ray.intersectObjects(ed.picks,false)[0];
 if(!hit){
  const at=ray.ray.intersectPlane(new T.Plane(up,0),new T.Vector3());
  // On bare grid the block sits under it, so its top is the game's ground height.
  return at&&!onto?{spot:cellAt(at.x,-1,at.z),plane:new T.Plane(up,.5)}:undefined;
 }
 const n=hit.face!.normal,p=hit.point,{piece}=hit.object.userData;
 if(piece!==undefined){
  // An exact platform: markers sit on its top, and new blocks go against the face clicked.
  const top=ed.drawing.keep!.fixed![piece][1],cubes=unit()===1;
  const spot=cellAt(p.x+n.x*(cubes?.01:1),p.y+n.y*(cubes?.01:.5),p.z+n.z*(cubes?.01:1));
  const marker:Spot=[cubes?p.x:Math.round(p.x/unit()),top-1,cubes?p.z:Math.round(p.z/unit())];
  return {spot:onto?marker:spot,plane:new T.Plane(up,-p.y)};
 }
 if(ed.surfaces){
  const spot=cellAt(p.x+n.x*.01,p.y+n.y*.01,p.z+n.z*.01);
  const on=cellAt(p.x-n.x*.01,p.y-n.y*.01,p.z-n.z*.01);
  return {spot:onto?on:spot,plane:new T.Plane(up,-p.y)};
 }
 const [i,j,k]=hit.object.userData.spot as Spot;
 const spot:Spot=onto?[i,j,k]:[i+n.x,j+n.y,k+n.z];
 // A drag keeps painting on the layer of the face that was clicked.
 const axis=new T.Vector3(Math.abs(n.x),Math.abs(n.y),Math.abs(n.z));
 const middle=new T.Vector3(unit()*spot[0],spot[1]+.5,unit()*spot[2]);
 return {spot,plane:new T.Plane().setFromNormalAndCoplanarPoint(axis,middle)};
}
/** Show the outline around every cell from one spot to another. */
export function outline(a:Spot,b=a){
 cursor.visible=true;
 cursor.position.set((a[0]+b[0])*unit()/2,(a[1]+b[1])/2+.5,(a[2]+b[2])*unit()/2);
 cursor.scale.set((Math.abs(a[0]-b[0])+1)*unit(),Math.abs(a[1]-b[1])+1,(Math.abs(a[2]-b[2])+1)*unit());
}
export const onto=(erase:boolean)=>erase||MARKERS.includes(ed.tool);
