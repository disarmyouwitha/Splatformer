/** Building the level: blocks, signs, beacons, bomb targets and pads. */
import {Room} from '../room';
import {quarterTurn} from '../quarter-turn';
import {roomSpot} from '../room-spots';
import {SewerDrain} from '../sewer-drain';
import {SpawnShield} from '../spawn-shield';
import {areaTheme,terrainMaterials} from '../chamber-art';
import * as T from 'three';
import {mesh,cube} from '../actors';
import {type Block} from '../physics';
import {CourseProps} from '../course-props';
import {CourseLaunchPad} from '../course-launch';
import {BONUS,panelTexture,courses as campaignCourses} from '../maps';
import {BOMB_MARK_HALF_WIDTH} from '../bomb';
import {goldenEgg} from '../enemy-model';
import {el} from './page';
import {game} from './state';
import {courses,course,scenic,courseTheme} from './campaign';
import {group,trim,teal,hazard,floorHaz,chamber,surveyWater,modelLook,scene,batch} from './stage';
import {paintGroups,drawInk,runoff,clearPaint} from './paint';
import {room,courseProps,spawnPad,spawnShield,setRoom,setCourseProps,setLaunchPad,setSpawn,clearPads,roomBounds,roomCenter,
 blockPanels,goals,exitGoal,goalDepth,bombObjectives,bombMarkers,showBombSecured} from './arena';
import {bs,updateContacts} from './contacts';
import {clearProjectiles} from './weapons';
import {makeEnemy} from './enemies';
import {levelPivot,setCameraView,resize,loadLevelZoom} from './camera';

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
function sign(label:string,x:number,y:number,z=0){
 // Edited ledges can cross the label. Keep it above the highest obstruction
 // in its path without moving the checkpoint or changing the collision map.
 const halfWidth=2.3,halfHeight=.575,clearance=.25;
 const obstacles=bs.filter(b=>b.x<x+halfWidth&&b.x+b.w>x-halfWidth);
 for(const b of obstacles.sort((a,b)=>a.y-b.y)){
  if(b.y<y+halfHeight+clearance&&b.y+b.h>y-halfHeight-clearance)
   y=b.y+b.h+halfHeight+clearance;
 }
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
 const sign=mesh(new T.PlaneGeometry(halfWidth*2,halfHeight*2),m,x,y,z-1.45);
 sign.userData.checkpointSign=true;
 group.add(sign);
}
function makeBlock(b:Block,index:number,z:number,depth:number,glass=false){
 if(course().platforms[index][4]==='invisible')return;
 if(glass){
  const geometry=new T.BoxGeometry(b.w,b.h,depth);
  const material=new T.MeshBasicMaterial({color:0x6ddeef,transparent:true,opacity:.22,depthWrite:false});
  const slab=mesh(geometry,material,b.x+b.w/2,b.y+b.h/2,z);
  const edges=new T.LineSegments(new T.EdgesGeometry(geometry),new T.LineBasicMaterial({
   color:0xa1efff,transparent:true,opacity:.8,depthWrite:false
  }));
  slab.add(edges);
  slab.userData.glassEdges=edges;
  slab.userData.terrainMaterials=[material];
  group.add(slab);
  return;
 }
 // A campaign room's hidden floor comes first, so its textures count from the platform after it.
 const texture=panelTexture(course().platforms[index],index,scenic());
 const panels=terrainMaterials(texture,b.w,b.h,depth,texture<0,areaTheme(game.courseIndex));
 // Only opaque terrain can reveal a hidden character or ledge.
 for(const material of panels.unique){
  material.stencilWrite=true;
  material.stencilRef=1;
  material.stencilZPass=T.ReplaceStencilOp;
 }
 const slab=new T.Mesh(new T.BoxGeometry(b.w,b.h,depth),panels.faces);
 slab.position.set(b.x+b.w/2,b.y+b.h/2,z);
 slab.userData.terrainMaterials=panels.unique;
 group.add(slab);
 const edges=new T.Group();
 edges.add(
  cube(trim,b.x+b.w/2,b.y+b.h-.035,z+depth/2+.03,b.w,.075,.16),
  cube(trim,b.x+b.w/2,b.y+.035,z+depth/2+.03,b.w,.075,.16));
 group.add(edges);
 blockPanels.set(b,{slab,edges,materials:panels.unique,colors:panels.unique.map(material=>material.color.clone())});
 const paintGroup=new T.Group();
 paintGroup.position.z=z;paintGroup.userData.depth=depth;
 paintGroups.set(b,paintGroup);group.add(paintGroup);drawInk(b);
}
function beacon(x:number,y:number,z=0){
 group.add(cube(trim,x,y+.08,z,1.4,.16,1.4),cube(teal,x,y+1,z,.13,2,.13));
 const ring=mesh(new T.TorusGeometry(.5,.055,10,32),teal,x,y+1.65,z);
 ring.userData.checkpointRing=true;
 group.add(ring);
}
function bombMarker(index:number,x:number,y:number,z=0){
 const marker=new T.Group();
 marker.position.z=z;
 const material=new T.MeshBasicMaterial({color:0xffc957,transparent:true,opacity:.93,toneMapped:false,depthWrite:false});
 const ring=mesh(new T.RingGeometry(.48,.61,40),material,x,y+.72,2.25);
 marker.add(ring,cube(material,x,y+.075,2.24,BOMB_MARK_HALF_WIDTH*2,.12,.04));
 const locked=textSprite('BOMB TARGET','#ffcf62',.52),unlocked=textSprite('TARGET SECURED','#76f5d6',.52);
 locked.position.set(x,y+2.35,2.3);unlocked.position.copy(locked.position);unlocked.visible=false;
 marker.add(locked,unlocked);group.add(marker);
 bombMarkers.set(index,{material,ring,locked,unlocked});
}
export function rebuild(turning=false){
 if(!turning){
  setRoom(new Room(course()));
  game.viewTurn=game.refusedTurn=game.lockLinger=game.unlockedFor=0;game.viewLock=undefined;
  room.z=room.start.z;
  room.setSingleView(levelPivot());
  loadLevelZoom();
  setCameraView('side');
  resize();
 }
 hazard.visible=floorHaz.visible=scenic();
 chamber.root.visible=true;
 chamber.setTheme(courseTheme());
 clearPads();
 runoff.clear();
 for(const paintGroup of paintGroups.values())clearPaint(paintGroup);
 for(const slab of group.children){
  if(slab instanceof T.Mesh&&slab.userData.checkpointSign){
   const material=slab.material as T.MeshBasicMaterial;
   material.map?.dispose();material.dispose();slab.geometry.dispose();
  }
  if(slab instanceof T.Mesh&&slab.userData.checkpointRing)slab.geometry.dispose();
  const materials=slab.userData.terrainMaterials as T.MeshBasicMaterial[]|undefined;
  if(!(slab instanceof T.Mesh)||!materials)continue;
  slab.geometry.dispose();
  const edges=slab.userData.glassEdges as T.LineSegments<T.EdgesGeometry,T.LineBasicMaterial>|undefined;
  if(edges){edges.geometry.dispose();edges.material.dispose();}
  for(const material of materials){material.map?.dispose();material.dispose();}
 }
 group.clear();blockPanels.clear();paintGroups.clear();bombMarkers.clear();
 // A turn or respawn redraws the same room: monsters, crates and targets keep their state.
 if(!turning)bombObjectives.clear();
 room.syncInk();
 updateContacts(false);
 roomBounds.makeEmpty();
 room.surfaces.forEach(({block,z,depth,glass,ghost},index)=>{
  if(!ghost)makeBlock(block,index,z,depth,glass);
  roomBounds.expandByPoint(new T.Vector3(block.x,block.y,z-depth/2));
  roomBounds.expandByPoint(new T.Vector3(block.x+block.w,block.y+block.h,z+depth/2));
 });
 roomBounds.getCenter(roomCenter);
 surveyWater.position.y=roomBounds.min.y-4.2;
 const perpendicular=new T.Group();
 perpendicular.rotation.y=Math.PI/2;
 group.add(perpendicular);
 for(const [i,{block,z,depth,glass}] of room.perpendicularSurfaces.entries()){
  if(i===0||glass||course().platforms[i][4]==='invisible')continue;
  const paintGroup=new T.Group();
  paintGroup.userData.verticalOnly=true;
  paintGroup.position.z=z;
  paintGroup.userData.depth=depth;
  perpendicular.add(paintGroup);
  paintGroups.set(block,paintGroup);
  drawInk(block);
 }
 if(turning)courseProps.reattach(group,room.view);else setCourseProps(new CourseProps(course(),bs,group,modelLook));
 updateContacts();
 const start=room.start;
 setSpawn(new CourseLaunchPad(start.x,start.y,false,modelLook),new SpawnShield(start.x,start.y,modelLook));
 spawnPad!.group.position.z=spawnShield.group.position.z=goalDepth(start);
 if(course().blockSize===1)spawnPad!.group.scale.set(.68,1,.68);
 group.add(spawnPad!.group,spawnShield.group);
 scene.add(spawnPad!.trail);
 goals().forEach((stage,i)=>{
  if(stage===exitGoal()){
   const pad=new CourseLaunchPad(stage.x,stage.y,true,modelLook);
   pad.group.position.z=goalDepth(stage);
   group.add(pad.group);
   scene.add(pad.trail);
   setLaunchPad(pad);
  }else{
   sign(stage.name,stage.x,stage.y+3.1,goalDepth(stage));
   beacon(stage.x,stage.y,goalDepth(stage));
  }
  if(stage.ink){
   const b=room.surfaces[stage.ink.block].block;
   const mark=room.puzzles[i].mark;
   bombMarker(i,b.x+(mark?.at??stage.ink.at),b.y+b.h,mark?.z);
   if(bombObjectives.has(i))showBombSecured(i);
  }
 });
 for(const at of course().eggs??[]){
  const egg=goldenEgg(modelLook);
  const spot=roomSpot(course(),at),seen=quarterTurn(spot.x,spot.z,room.view);
  egg.position.set(seen.x,at.y,seen.z);
  group.add(egg);
 }
 if(turning)for(const e of game.enemies)group.add(e.mesh);else game.enemies=course().enemies.map(makeEnemy);
 if(!turning){
  for(const d of game.drains)d.dispose();
  game.drains=(course().drains??[]).map(d=>new SewerDrain(course(),d,modelLook));
  game.turnedDrains=false;
 }
 for(const d of game.drains){d.turnTo(room.view);group.add(d.group);}
 batch(group);clearProjectiles();
 for(const s of game.particles)scene.remove(s.mesh);game.particles=[];
 mapSelect.value=String(game.courseIndex);
 (el('editor-link') as HTMLAnchorElement).href='/corner-editor.html?level='+game.courseIndex;
 el('view-heading').textContent=['South','East','North','West'][room.view]+' view';
}
