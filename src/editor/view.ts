/** The scene, its cameras, and what is under the pointer. */
import * as T from 'three';
import {MonsterMarks} from '../monster-marks.ts';
import {ObjectMarks} from '../object-marks.ts';
import {toCourse,type Spot,cellIndex} from '../corner-blocks.ts';
import {type Course} from '../maps.ts';
import {roomPlatform} from '../room-shape.ts';
import {$,ed} from './state.ts';

/** Where the 3D camera is, and how close either view is. */
export const look={yaw:.65,pitch:.6,distance:62,zoom:30,orthographicOrbit:false};

export const canvas=$<HTMLCanvasElement>('screen');
export const renderer=new T.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(2,devicePixelRatio));
export const scene=new T.Scene();
scene.background=new T.Color('#1b2c38');
const sun=new T.DirectionalLight('#ffe9cc',1.8);
sun.position.set(12,30,18);
export const blocks=new T.Group(),marks=new T.Group();
export const monsters=new MonsterMarks(),objects=new ObjectMarks();
scene.add(new T.HemisphereLight('#d5ecff','#3a3550',1.7),sun,blocks,marks,monsters.group,objects.group);
// Grid lines every 4 m, for judging distance.
const showCenter=$<HTMLInputElement>('stage-center');
const centerMarker=new T.Group();
const centerLine=new T.LineBasicMaterial({color:0xffda56,depthTest:false,depthWrite:false,transparent:true});
const cross=new T.LineSegments(new T.BufferGeometry().setFromPoints([
 new T.Vector3(-.6,0,0),new T.Vector3(.6,0,0),
 new T.Vector3(0,-.6,0),new T.Vector3(0,.6,0),
 new T.Vector3(0,0,-.6),new T.Vector3(0,0,.6)
]),centerLine);
const dot=new T.Mesh(new T.SphereGeometry(.09),new T.MeshBasicMaterial({color:0xffda56,depthTest:false,depthWrite:false,transparent:true}));
cross.renderOrder=100;
dot.renderOrder=100;
centerMarker.add(cross,dot);
scene.add(centerMarker);
showCenter.onchange=()=>updateStageCenter(toCourse(ed.drawing));

export function updateStageCenter(course:Course){
 const output=$('center-coordinates');
 centerMarker.visible=showCenter.checked&&course.platforms.length>0;
 output.textContent='';
 if(!centerMarker.visible)return;
 // Level Center uses the bounds of every platform, including the hidden floor.
 const bounds=new T.Box3();
 for(const [index] of course.platforms.entries()){
  const {x,y,z,width,height,depth}=roomPlatform(course,index);
  const half=new T.Vector3(width,height,depth).multiplyScalar(.5);
  const middle=new T.Vector3(x,y,z);
  bounds.expandByPoint(middle.clone().sub(half));
  bounds.expandByPoint(middle.add(half));
 }
 bounds.getCenter(centerMarker.position);
 const [x,y,z]=centerMarker.position.toArray().map(n=>Number(n.toFixed(3)));
 output.textContent='X '+x+' · Y '+y+' · Z '+z;
}

export const grid=new T.GridHelper(160,40,'#5d8b90','#4a7480');
scene.add(grid);
export const orbit=new T.PerspectiveCamera(40,1,.1,900),ortho=new T.OrthographicCamera(-1,1,1,-1,.1,900);
export const target=new T.Vector3(0,4,0);
const orbitScale=2*Math.tan(T.MathUtils.degToRad(orbit.fov/2));

const activeCamera=()=>ed.flat||look.orthographicOrbit?ortho:orbit;

/** Which way the camera looks, in 3D or from the side being edited. */
export const heading=()=>ed.flat?ed.view*Math.PI/2:look.yaw;
export function tiltTo(next:number){look.pitch=T.MathUtils.clamp(next,-Math.PI/2,Math.PI/2);}
/** Looks at the level without perspective, as the game does. */
export function lookStraight(yaw:number,pitch:number){
 // Flat view has a zoom of its own. This one shows as much.
 if(ed.flat)look.distance=look.zoom/orbitScale;
 look.yaw=yaw;look.pitch=pitch;look.orthographicOrbit=true;ed.flat=false;
}
/** Back to the ordinary 3D view. */
export function leaveFlat(){ed.flat=look.orthographicOrbit=false;}
export function zoomBy(factor:number){
 if(ed.flat)look.zoom=T.MathUtils.clamp(look.zoom*factor,8,140);
 else look.distance=T.MathUtils.clamp(look.distance*factor,10,260);
}
export const cube=new T.BoxGeometry(1,1,1),edgeGeometry=new T.EdgesGeometry(cube);
export const cursor=new T.LineSegments(edgeGeometry,new T.LineBasicMaterial({color:'#ffffff',depthTest:false}));
cursor.renderOrder=5;
cursor.visible=false;
scene.add(cursor);
/** Whether a block is in front of something the pointer is on. Flat views show everything. */
export const covered=(distance:number)=>!ed.flat&&(ray.intersectObjects(ed.picks,false)[0]?.distance??Infinity)<distance;

export const ray=new T.Raycaster();
export function aim(x:number,y:number){
 const r=canvas.getBoundingClientRect();
 ray.setFromCamera(new T.Vector2((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2),activeCamera());
}
export const up=new T.Vector3(0,1,0);
/** The cell a point is in. */
export const cellAt=(x:number,y:number,z:number):Spot=>[cellIndex(x),Math.floor(y),cellIndex(z)];

function sizeOrtho(height:number,aspect:number){
 ortho.top=height/2;ortho.bottom=-height/2;
 ortho.left=-height*aspect/2;ortho.right=height*aspect/2;
 ortho.updateProjectionMatrix();
}
export function aimFlat(aspect:number){
 const angle=heading();
 sizeOrtho(look.zoom,aspect);
 ortho.position.set(target.x+Math.sin(angle)*300,target.y,target.z+Math.cos(angle)*300);ortho.up.copy(up);ortho.lookAt(target);
 return ortho;
}
export function aimOrbit(aspect:number){
 const camera=activeCamera();
 if(camera===ortho)sizeOrtho(look.distance*orbitScale,aspect);
 else{orbit.aspect=aspect;orbit.updateProjectionMatrix();}
 camera.position.set(Math.sin(look.yaw)*Math.cos(look.pitch),Math.sin(look.pitch),Math.cos(look.yaw)*Math.cos(look.pitch));
 camera.position.multiplyScalar(look.distance).add(target);
 // Straight up or down, the world's up says nothing about which way round the picture goes.
 camera.up.set(-Math.sin(look.yaw)*Math.sin(look.pitch),Math.cos(look.pitch),-Math.cos(look.yaw)*Math.sin(look.pitch));
 camera.lookAt(target);
 return camera;
}
