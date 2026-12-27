import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {areaTheme,terrainMaterials} from './chamber-art';
import {courseMarkers,type Marker} from './level-data';
import type {Course,PlatformFace} from './maps';
import {squareDeckAt,squarePlatform,resolveSquareSpawn,squareGridSize} from './square-course';

const deckColors={invisible:0xe59ee8,wall:0xc27c36,friendly:0xb05b28,hostile:0x7952bc,sealed:0x647386,glass:0x65d9ee};

export class SquareEditor{
 private readonly renderer:T.WebGLRenderer;
 private readonly camera=new T.PerspectiveCamera(42,1,.05,600);
 private readonly scene=new T.Scene();
 private readonly orbit:OrbitControls;
 private readonly transform:TransformControls;
 private readonly boxes=new T.Group();
 private readonly grid=new T.GridHelper(200,200/squareGridSize,0x548482,0x294550);
 private readonly cube=new T.BoxGeometry();
 private readonly edges=new T.EdgesGeometry(this.cube);
 private readonly line=new T.LineBasicMaterial({color:0xb8d2d1});
 private readonly selection=new T.LineBasicMaterial({color:0x60e6d2});
 private readonly facePlane=new T.PlaneGeometry();
 private readonly faceHighlight=new T.Mesh(this.facePlane,new T.MeshBasicMaterial({
  color:0xffc45a,transparent:true,opacity:.42,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2
 }));
 private readonly dot=new T.SphereGeometry(.26,14,10);
 private readonly spawn=new T.MeshBasicMaterial({color:0x62ead3});
 private readonly marker=new T.MeshBasicMaterial({color:0xffce77});
 private readonly aim=new T.Vector2();
 private readonly ray=new T.Raycaster();

 constructor(private readonly canvas:HTMLCanvasElement,select:(index:number|null,marker?:Marker,face?:PlatformFace,point?:T.Vector3)=>void,
  move:(index:number,x:number,top:number,z:number)=>void,
  placeSpawn:(hit?:{index:number;x:number;z:number})=>boolean){
  const border=new T.LineSegments(new T.EdgesGeometry(this.facePlane),new T.LineBasicMaterial({color:0xffdf85}));
  this.faceHighlight.add(border);
  this.faceHighlight.renderOrder=2;
  border.renderOrder=3;
  this.renderer=new T.WebGLRenderer({canvas,antialias:true});
  this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  this.scene.background=new T.Color(0x102631);
  const light=new T.DirectionalLight(0xffe5c4,2.4);
  light.position.set(8,18,12);
  this.scene.add(new T.HemisphereLight(0xc6e8ff,0x20304a,2.2),light,this.boxes,this.grid);
  this.orbit=new OrbitControls(this.camera,canvas);
  this.orbit.addEventListener('change',this.render);
  this.transform=new TransformControls(this.camera,canvas);
  this.transform.setSize(.82);
  this.scene.add(this.transform.getHelper());
  this.transform.addEventListener('change',this.render);
  this.transform.addEventListener('dragging-changed',event=>{this.orbit.enabled=!event.value;});
  this.transform.addEventListener('mouseUp',()=>{
   const object=this.transform.object;
   if(!object)return;
   const {index,width,height}=object.userData;
   const {x,y,z}=object.position;
   move(index,x-width/2,y+height/2,z);
  });
  const start=new T.Vector2();
  let pick=true;
  canvas.addEventListener('pointerdown',event=>{
   start.set(event.clientX,event.clientY);
   pick=event.button===0&&this.transform.axis===null;
  });
  canvas.addEventListener('pointerup',event=>{
   if(!pick||Math.hypot(event.clientX-start.x,event.clientY-start.y)>5)return;
   const rect=canvas.getBoundingClientRect();
   this.aim.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
   this.ray.setFromCamera(this.aim,this.camera);
   const hits=this.ray.intersectObjects(this.boxes.children,false);
   const dot=hits.find(item=>item.object.userData.marker);
   const hit=hits.find(item=>item.object.userData.index!==undefined);
   if(placeSpawn(hit?.face?.normal.y===1?{index:hit.object.userData.index,x:hit.point.x,z:hit.point.z}:undefined))return;
   const n=hit?.face?.normal;
   const face=n&&(n.x?n.x>0?'right':'left':n.y?n.y>0?'top':'bottom':n.z>0?'front':'back');
   select(dot?null:hit?.object.userData.index??null,dot?.object.userData.marker, dot?undefined:face,hit?.point);
  });
 }

 update(course:Course,selected:number|null,grid:boolean,snap:boolean,selectedMarker:Marker|null,face?:PlatformFace,filter='all'){
  this.transform.detach();
  this.faceHighlight.removeFromParent();
  for(const object of this.boxes.children){
   if(object.userData.index!==undefined){
    const materials=object.userData.materials as (T.MeshBasicMaterial|T.MeshStandardMaterial)[];
    for(const material of materials){material.map?.dispose();material.dispose();}
   }
  }
  this.boxes.clear();
  this.grid.visible=grid;
  const origin=squarePlatform(course,0);
  this.grid.position.set(origin.x+squareGridSize/2,course.platforms[0][1],origin.z+squareGridSize/2);
  this.transform.setTranslationSnap(snap?.4:null);
  for(const [index,platform] of course.platforms.entries()){
   const appearance=platform[8];
   const model=squarePlatform(course,index);
   const layer=appearance?.layer??(appearance?.fixedDepth?'background':'midground');
   if(filter!=='all'&&filter!==layer)continue;
   if(index===0&&course.ghostFloor){
    const outline=new T.LineSegments(this.edges,this.selection);
    outline.position.set(model.x,platform[1],model.z);
    outline.scale.set(model.width,.001,model.depth);
    this.boxes.add(outline);
    continue;
   }
   const material=new T.MeshStandardMaterial({
    color:appearance?.color??(model.coat?deckColors[model.coat]:0x426985),
    roughness:.88,transparent:model.coat==='glass'||model.coat==='invisible',opacity:model.coat==='invisible'?.14:model.coat==='glass'?.28:1,depthWrite:model.coat!=='glass'&&model.coat!=='invisible'
   });
   const textured=appearance?.texture&&model.coat!=='glass'&&model.coat!=='invisible'
    ?terrainMaterials(index,model.width,model.height,model.depth,model.coat==='sealed',areaTheme(8),appearance)
    :undefined;
   const solid=new T.Mesh(this.cube,textured?.faces??material);
   if((appearance?.layer||appearance?.fixedDepth)&&filter==='all'){
    for(const panel of textured?.unique??[material]){
     panel.transparent=true;
     panel.opacity=.32;
     panel.depthWrite=false;
    }
   }
   if(textured)material.dispose();
   solid.position.set(model.x,model.y,model.z);
   solid.scale.set(model.width,model.height,model.depth);
   solid.userData={index,width:model.width,height:model.height,materials:textured?.unique??[material]};
   solid.add(new T.LineSegments(this.edges,selected===index?this.selection:this.line));
   this.boxes.add(solid);
   if(selected===index){
    if(face)this.highlightFace(solid,face);
    else this.transform.attach(solid);
   }
  }
  const spawnPoint=resolveSquareSpawn(course);
  for(const point of courseMarkers(course)){
   const i=squareDeckAt(course,point.x,point.y);
   if(i<0||filter==='background'||filter==='foreground')continue;
   const model=squarePlatform(course,i);
   const spawn=point.marker.kind==='start';
   const marker=new T.Mesh(this.dot,spawn?this.spawn:this.marker);
   marker.userData.marker=point.marker;
   if(selectedMarker?.kind===point.marker.kind&&selectedMarker.index===point.marker.index)marker.scale.setScalar(1.65);
   marker.position.set(point.x,(spawn?spawnPoint.y:point.y)+.34,spawn?spawnPoint.z:model.z);
   this.boxes.add(marker);
  }
  this.resize();
 }

 private highlightFace(solid:T.Object3D,face:PlatformFace){
  const normal=new T.Vector3();
  const axis=face==='left'||face==='right'?'x':face==='top'||face==='bottom'?'y':'z';
  normal[axis]=face==='left'||face==='bottom'||face==='back'?-1:1;
  // The parent is a scaled unit cube. Offset the overlay just above its face.
  this.faceHighlight.position.copy(normal).multiplyScalar(.501);
  this.faceHighlight.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),normal);
  solid.add(this.faceHighlight);
 }

 fit(course:Course){
  const bounds=new T.Box3();
  for(const [i] of course.platforms.entries()){
   const {x,y,z,width,height,depth}=squarePlatform(course,i);
   bounds.expandByPoint(new T.Vector3(x-width/2,y-height/2,z-depth/2));
   bounds.expandByPoint(new T.Vector3(x+width/2,y+height/2,z+depth/2));
  }
  bounds.getCenter(this.orbit.target);
  const radius=bounds.getSize(new T.Vector3()).length()/2;
  this.camera.position.copy(this.orbit.target).addScaledVector(new T.Vector3(1,.8,1.2).normalize(),radius*2.9);
  this.orbit.maxDistance=radius*10;
  this.orbit.update();
 }

 zoom(factor:number){
  this.camera.position.sub(this.orbit.target).multiplyScalar(1/factor).add(this.orbit.target);
  this.orbit.update();
 }

 resize(){
  const {clientWidth:w,clientHeight:h}=this.canvas;
  if(!w||!h)return;
  this.renderer.setSize(w,h,false);
  this.camera.aspect=w/h;
  this.camera.updateProjectionMatrix();
  this.render();
 }

 private render=()=>{
  if(!this.canvas.hidden)this.renderer.render(this.scene,this.camera);
 };
}
