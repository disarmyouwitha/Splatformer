/** Building the level: blocks, signs, beacons, bomb targets and pads. */
import * as T from 'three';
import {cube,mesh} from '../actors';
import {BOMB_MARK_HALF_WIDTH} from '../bomb';
import {areaTheme,terrainMaterials} from '../chamber-art';
import {CourseLaunchPad} from '../course-launch';
import {goldenEgg} from '../enemy-model';
import {BONUS,panelTexture,courses as campaignCourses} from '../maps';
import type {Solid} from '../ink-stamp';
import {placed} from '../placed';
import {roomSpot} from '../room-spots';
import {runnerContacts} from '../runner-step';
import {updateContacts} from '../sim/contacts';
import {spawnEnemy} from '../sim/enemies';
import {bombObjectives,course,exitGoal,goalDepth,goals,placePlayer,room,setLevel} from '../sim/level';
import {game,p} from '../sim/state';
import {clearProjectiles} from '../sim/weapons';
import {blockPanels,bombMarkers,clearPads,roomBounds,roomCenter,setLaunchPad,setSpawnPad,showBombSecured,showProps} from './arena';
import {courses,courseTheme,scenic} from './campaign';
import {loadLevelCamera,resize,setCameraView} from './camera';
import {display} from './display';
import {clearParticles} from './effects';
import {clearMonsters} from './monsters';
import {el} from './page';
import {drawCoats,roomInk,runoff,showCoats} from './paint';
import {chamber,floorHaz,group,hazard,modelLook,scene,surveyWater,teal,trim,world} from './stage';

export const mapSelect=el('mapSelect') as HTMLSelectElement;
mapSelect.replaceChildren(...courses.map((level,i)=>new Option(level.name.replace(/^\d+ · /,'')+(i===BONUS?' (bonus)':i>=campaignCourses.length?' (local)':''),String(i))));

function textSprite(text:string,color='#fff7df',size=1.25){
 const c=document.createElement('canvas');
 c.width=768;
 c.height=128;
 const ctx=c.getContext('2d')!;
 ctx.font='italic 1000 53px Arial';
 ctx.fillStyle=color;
 ctx.textAlign='center';
 ctx.textBaseline='middle';
 ctx.strokeStyle='#38263f';
 ctx.lineWidth=9;
 ctx.strokeText(text,384,64);
 ctx.fillText(text,384,64);
 const tex=new T.CanvasTexture(c);
 tex.colorSpace=T.SRGBColorSpace;
 const spr=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));
 spr.scale.set(size*6,size,1);
 return spr;
}
/** Things that stand in the level. Each is built once, and put in its place again after a turn. */
const furniture:(()=>void)[]=[];
function furnish<Thing extends T.Object3D>(thing:Thing,put:(thing:Thing)=>void){group.add(thing);furniture.push(()=>put(thing));return thing;}
/** What has to be thrown away with the level. */
const litter:{dispose():void}[]=[];
const signWidth=4.6,signHeight=1.15;
/** Edited ledges can cross a label. Keeps it above the highest obstruction in its path without moving the checkpoint. */
function clearHeight(x:number,y:number){
 const halfWidth=signWidth/2,halfHeight=signHeight/2,clearance=.25;
 const obstacles=runnerContacts(room,p).filter(b=>b.x<x+halfWidth&&b.x+b.w>x-halfWidth);
 for(const b of obstacles.sort((a,b)=>a.y-b.y)){
  if(b.y<y+halfHeight+clearance&&b.y+b.h>y-halfHeight-clearance)
   y=b.y+b.h+halfHeight+clearance;
 }
 return y;
}
function sign(label:string){
 const c=document.createElement('canvas');c.width=640;c.height=160;const g=c.getContext('2d')!;
 g.fillStyle='#142b38';
 g.beginPath();
 g.moveTo(10,10);
 g.lineTo(630,10);
 g.lineTo(600,150);
 g.lineTo(10,150);
 g.closePath();
 g.fill();
 g.strokeStyle='#e9bd65';
 g.lineWidth=6;
 g.stroke();
 g.fillStyle='#35d8ba';
 g.fillRect(22,28,12,104);
 g.fillStyle='#f4e6c5';
 g.font='900 44px system-ui';
 g.textAlign='center';
 g.textBaseline='middle';
 g.fillText(label,320,80,540);
 const tex=new T.CanvasTexture(c);
 tex.colorSpace=T.SRGBColorSpace;
 const m=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false});
 const geometry=new T.PlaneGeometry(signWidth,signHeight);
 litter.push(tex,m,geometry);
 return mesh(geometry,m);
}
/** One block, in the world. Its texture is the same from opposite sides, so it never has to be built again. */
function makeBlock({center,size,id}:Solid,glass:boolean){
 const geometry=new T.BoxGeometry(size.x,size.y,size.z);
 litter.push(geometry);
 if(glass){
  const material=new T.MeshBasicMaterial({color:0x6ddeef,transparent:true,opacity:.22,depthWrite:false});
  const outline=new T.EdgesGeometry(geometry),line=new T.LineBasicMaterial({color:0xa1efff,transparent:true,opacity:.8,depthWrite:false});
  const slab=mesh(geometry,material,center.x,center.y,center.z);
  slab.add(new T.LineSegments(outline,line));
  litter.push(material,outline,line);world.add(slab);
  return;
 }
 // A campaign room's hidden floor comes first, so its textures count from the platform after it.
 const texture=panelTexture(course().platforms[id],id,scenic());
 const {faces,unique}=terrainMaterials(texture,size.x,size.y,size.z,texture<0,areaTheme(game.courseIndex));
 for(const material of Object.values(unique)){
  // Only opaque terrain can reveal a hidden character or ledge.
  material.stencilWrite=true;
  material.stencilRef=1;
  material.stencilZPass=T.ReplaceStencilOp;
  litter.push(material,material.map!);
 }
 const slab=new T.Mesh(geometry,faces);
 slab.position.set(center.x,center.y,center.z);
 world.add(slab);
 blockPanels.set(id,unique);
}
/** The dark strips along the top and bottom of whatever faces the camera. */
let trims:T.InstancedMesh|undefined;
function placeTrims(){
 if(!trims)return;
 const at=new T.Matrix4();
 for(const [n,index] of [...blockPanels.keys()].entries()){
  const {block:b,z,depth}=room.surfaces[index];
  for(const [k,y] of [b.y+b.h-.035,b.y+.035].entries())
   trims.setMatrixAt(n*2+k,at.makeScale(b.w,.075,.16).setPosition(b.x+b.w/2,y,z+depth/2+.03));
 }
 trims.instanceMatrix.needsUpdate=true;
}
function beacon(){
 const beacon=new T.Group(),geometry=new T.TorusGeometry(.5,.055,10,32);
 litter.push(geometry);
 beacon.add(cube(trim,0,.08,0,1.4,.16,1.4),cube(teal,0,1,0,.13,2,.13),mesh(geometry,teal,0,1.65,0));
 return beacon;
}
function bombMarker(index:number){
 const marker=new T.Group();
 const material=new T.MeshBasicMaterial({color:0xffc957,transparent:true,opacity:.93,toneMapped:false,depthWrite:false});
 const ring=mesh(new T.RingGeometry(.48,.61,40),material,0,.72,2.25);
 marker.add(ring,cube(material,0,.075,2.24,BOMB_MARK_HALF_WIDTH*2,.12,.04));
 const locked=textSprite('BOMB TARGET','#ffcf62',.52),unlocked=textSprite('TARGET SECURED','#76f5d6',.52);
 locked.position.set(0,2.35,2.3);unlocked.position.copy(locked.position);unlocked.visible=false;
 marker.add(locked,unlocked);
 litter.push(material,ring.geometry,locked.material,locked.material.map!,unlocked.material,unlocked.material.map!);
 bombMarkers.set(index,{material,ring,locked,unlocked});
 return marker;
}
/** Opens a level from its file, with her at the start. */
export function openLevel(){
 setLevel(courses[game.courseIndex]);
 const {x,y,z}=room.start;
 placePlayer(x,y,z);
 updateContacts();
 game.enemies=(course().enemies).map(spawn=>spawnEnemy(spawn));
 clearProjectiles();
 display.refusedTurn=display.unlockedFor=0;
 loadLevelCamera();
 setCameraView('side');
 resize();
 clearMonsters();showProps();clearEffects();
 hazard.visible=floorHaz.visible=scenic();
 chamber.root.visible=true;
 chamber.setTheme(courseTheme());
 mapSelect.value=String(game.courseIndex);
 (el('editor-link') as HTMLAnchorElement).href='/corner-editor.html?level='+game.courseIndex;
 drawLevel();
}
/** Takes away drips, splashes and sparks. They belong to one view. */
export function clearEffects(){runoff.clear();clearParticles();}
/** Builds everything that stands in the level. This happens once. */
function drawLevel(){
 clearPads();
 for(const thing of litter)thing.dispose();
 trims?.dispose();
 litter.length=furniture.length=0;
 group.clear();
 for(const block of world.children.filter(part=>part!==roomInk.group))world.remove(block);
 blockPanels.clear();bombMarkers.clear();
 for(const solid of room.solids){
  const {ghost,glass,invisible}=room.surfaces[solid.id];
  if(!ghost&&!invisible)makeBlock(solid,glass);
 }
 const strip=cube(trim,0,0,0,1,1,1);
 trims=new T.InstancedMesh(strip.geometry,trim,blockPanels.size*2);
 trims.frustumCulled=false;
 group.add(trims);
 const spawn=new CourseLaunchPad(0,0,false,modelLook);
 setSpawnPad(spawn);scene.add(spawn.trail);
 if(course().blockSize===1)spawn.group.scale.set(.68,1,.68);
 furnish(spawn.group,pad=>pad.position.set(room.start.x,room.start.y,goalDepth(room.start)));
 for(const [i,{name,ink}] of goals().entries()){
  const at=()=>goals()[i];
  if(at()===exitGoal()){
   const pad=new CourseLaunchPad(0,0,true,modelLook);
   setLaunchPad(pad);scene.add(pad.trail);
   furnish(pad.group,pad=>pad.position.set(at().x,at().y,goalDepth(at())));
  }else{
   furnish(sign(name),sign=>sign.position.set(at().x,clearHeight(at().x,at().y+3.1),goalDepth(at())-1.45));
   furnish(beacon(),beacon=>beacon.position.set(at().x,at().y,goalDepth(at())));
  }
  if(!ink)continue;
  furnish(bombMarker(i),marker=>{
   const {block:b}=room.surfaces[ink.block],{mark}=at();
   marker.position.set(b.x+(mark?.at??ink.at),b.y+b.h,mark?.z??0);
  });
  if(bombObjectives.has(i))showBombSecured(i);
 }
 for(const at of course().eggs??[]){
  const seen=placed(room,{x:0,z:0},roomSpot(course(),at));
  furnish(goldenEgg(modelLook),egg=>egg.position.set(seen.x,at.y,seen.z));
 }
 drawCoats();
 showView();
}
/** Shows the level from the side it is turned to. Nothing is built, so a turn costs next to nothing. */
export function showView(){
 world.rotation.y=-room.view*Math.PI/2;
 for(const put of furniture)put();
 placeTrims();showCoats();
 roomBounds.makeEmpty();
 for(const {block,z,depth} of room.surfaces){
  roomBounds.expandByPoint(corner.set(block.x,block.y,z-depth/2));
  roomBounds.expandByPoint(corner.set(block.x+block.w,block.y+block.h,z+depth/2));
 }
 roomBounds.getCenter(roomCenter);
 surveyWater.position.y=roomBounds.min.y-4.2;
 el('view-heading').textContent=['South','East','North','West'][room.view]+' view';
}
const corner=new T.Vector3();
