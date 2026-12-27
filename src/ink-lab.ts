import * as T from 'three';
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js';

import {inkSurfaceMaterial,inkToonMaterial,labInkFinishes,setInkToonColor,signatureInks} from './ink-material';
import {advanceInk,INK_SPEED,type InkFlight} from './ink-flight';
import {cuttleWeapons} from './cuttle-weapons';

const wallX=.83,lip=-.12,deck=-.18;
const muzzle=new T.Vector3(-1.3,.31,0);
type Drop={position:T.Vector3;velocity:T.Vector3;size:number;trail?:T.Vector3;draining?:boolean;drag?:number};
const floor=-.78;
const limit=1.34;
const tick=1/120;
const vector=new T.Vector3();
const read=(id:string)=>document.getElementById(id) as HTMLInputElement;
const value=(id:string)=>read(id).valueAsNumber;
const options=['gravity','viscosity','cohesion','power','amount','speed','stickiness'];
const defaults=[9.8,3,5,5,56,1,6];

export class InkLab{
 readonly scene=new T.Scene();
 private readonly camera=new T.OrthographicCamera(-2,2,2,-2,.1,30);
 private readonly wall=new T.Group();
 private readonly ledge=new T.Group();
 private readonly shots:InkFlight[]=[];
 private readonly marks:T.Vector3[]=[];
 private readonly aimPlane=new T.Plane(new T.Vector3(0,0,1));
 private readonly toon=inkToonMaterial();
 private side=true;
 private close=false;
 private nextShot=0;
 private volley=0;
 private readonly drops:Drop[]=[];
 private readonly material=inkSurfaceMaterial('#ff791a');
 private readonly field=new MarchingCubes(64,this.material,false,false,100000);
 private readonly ray=new T.Raycaster();
 private readonly plane=new T.Plane(new T.Vector3(0,1,0),-floor);
 private readonly pointer=new T.Vector2();
 private readonly hit=new T.Vector3();
 private readonly shadow=new T.InstancedMesh(new T.CircleGeometry(1,16),new T.MeshBasicMaterial({
  color:0x090818,transparent:true,opacity:.12,depthWrite:false
 }),100);
 private readonly shadowTransform=new T.Object3D();
 private accumulator=0;
 private time=0;
 private lastEmission=0;
 private dirty=true;
 private pouring=false;
 private active=false;
 constructor(canvas:HTMLCanvasElement){
  this.scene.background=new T.Color('#201c2e');
  const tray=new T.Mesh(new T.BoxGeometry(3.2,.12,3.2),new T.MeshStandardMaterial({color:'#504863',roughness:.65}));
  tray.position.y=floor-.06;
  const block=(parent:T.Group,x:number,y:number,w:number,h:number)=>{
   const slab=new T.Mesh(new T.BoxGeometry(w,h,2.7),new T.MeshStandardMaterial({color:0x31465d}));
   slab.position.set(x,y,0);parent.add(slab);
   const rail=new T.Mesh(new T.BoxGeometry(w+.008,.036,2.71),new T.MeshBasicMaterial({color:0x91adbd}));
   rail.position.set(x,y+h/2-.024,0);parent.add(rail);
  };
  block(this.wall,wallX+.31,floor+1.19,.62,2.38);
  block(this.ledge,(lip-1.6)/2,(deck+floor)/2,lip+1.6,deck-floor);
  this.scene.add(this.wall,this.ledge);
  this.scene.add(tray,new T.HemisphereLight(0xfff6f0,0x46415c,1.7));
  const light=new T.DirectionalLight(0xfff1d9,2.2);
  light.position.set(-3,5,2);
  this.field.scale.setScalar(1.85);
  this.field.position.y=.46;
  this.field.frustumCulled=false;
  this.scene.add(light,this.field,this.shadow);
  this.shadowTransform.rotation.x=-Math.PI/2;
  this.shadow.frustumCulled=false;
  this.shadow.count=0;
  for(const id of options){
   const slider=read(id);
   const sync=()=>{document.getElementById(id+'Value')!.textContent=slider.value;};
   slider.oninput=sync;sync();
  }
  const finishSelect=document.getElementById('inkFinish') as HTMLSelectElement;
  finishSelect.replaceChildren(...labInkFinishes.map(name=>new Option(name,name)));
  const finish=()=>{
   const index=finishSelect.selectedIndex;
   const color=this.material.uniforms.ink.value.set(read('inkColor').value);
   this.material.uniforms.finish.value=index;
   setInkToonColor(this.toon,color);
   this.field.material=index===1?this.toon:this.material;
  };
  read('inkColor').oninput=finish;
  read('inkFinish').onchange=()=>{
   read('inkColor').value=signatureInks[labInkFinishes[finishSelect.selectedIndex]]?.top??'#ff791a';
   finish();
  };
  read('inkSurface').onchange=read('inkAction').onchange=()=>this.launch();
  const view=(side:boolean,close=false)=>{
   this.side=side;
   this.close=close;
   const current=side?'inkSide':close?'inkClose':'inkOrbit';
   for(const id of ['inkSide','inkOrbit','inkClose'])read(id).setAttribute('aria-pressed',String(id===current));
  };
  read('inkSide').onclick=()=>view(true);
  read('inkOrbit').onclick=()=>view(false);
  read('inkClose').onclick=()=>view(false,true);
  view(true);
  read('inkLaunch').onclick=()=>this.launch();
  read('inkClear').onclick=()=>this.clear();
  read('inkReset').onclick=()=>{
   options.forEach((id,i)=>{read(id).value=String(defaults[i]);read(id).dispatchEvent(new Event('input'));});
   read('inkAction').value='shot';read('inkSurface').value='wall';
   read('inkFinish').value='Wet gloss';view(true);
   read('inkColor').value='#ff791a';
   read('inkColor').dispatchEvent(new Event('input'));
   this.launch();
  };
  canvas.addEventListener('pointerdown',event=>{
   if(!this.active||event.button!==0)return;
   this.pouring=true;canvas.setPointerCapture(event.pointerId);
   this.place(event,canvas);
   if(this.shooting){this.volley=0;this.fire();}else this.emit(6);
  });
  canvas.addEventListener('pointermove',event=>{if(this.active&&this.pouring)this.place(event,canvas);});
  canvas.addEventListener('lostpointercapture',()=>{this.pouring=false;});
 }
 setActive(active:boolean){
  this.active=active;
  this.pouring=false;
  if(active&&!this.drops.length)this.launch();
 }
 private get shooting(){return read('inkAction').value==='shot';}
 private place(event:PointerEvent,canvas:HTMLCanvasElement){
  const rect=canvas.getBoundingClientRect();
  this.pointer.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
  this.ray.setFromCamera(this.pointer,this.camera);
  if(this.shooting){
   this.ray.ray.intersectPlane(this.aimPlane,this.hit);
   return;
  }
  if(this.ray.ray.intersectPlane(this.plane,this.hit)){
   this.hit.x=T.MathUtils.clamp(this.hit.x,-limit,limit);
   this.hit.z=T.MathUtils.clamp(this.hit.z,-limit,limit);
  }
 }
 private clear(){
  this.shots.length=this.marks.length=this.volley=0;this.nextShot=0;
  this.drops.length=0;this.time=0;this.lastEmission=0;this.accumulator=0;this.dirty=true;
 }
 private emit(count:number){
  for(let i=0;i<count;i++){
   if(this.drops.length>=100)this.drops.shift();
   const position=this.hit.clone().add(new T.Vector3(Math.random()*.18-.09,1.55,Math.random()*.18-.09));
   this.drops.push({position,velocity:new T.Vector3(0,-value('power'),0),size:.14+Math.random()*.08});
  }
  this.dirty=true;
 }
 private launch(){
  this.clear();
  this.wall.visible=read('inkSurface').value==='wall';
  this.ledge.visible=read('inkSurface').value==='ledge';
  if(this.shooting){
   this.hit.set(this.wall.visible?wallX:lip,this.wall.visible ? .74 : deck,0);
   this.volley=3;
   return;
  }
  const power=value('power'),mode=read('inkAction').value;
  for(let i=0;i<value('amount');i++){
   const angle=i*2.4,r=Math.sqrt((i+.5)/value('amount'));
   const x=Math.cos(angle)*r,z=Math.sin(angle)*r;
   const position=new T.Vector3(x*.43,floor+.21+Math.random()*.26,z*.43);
   const spread=power*(.56+Math.random()*.36);
   const velocity=new T.Vector3(x*spread,power*(.38+Math.random()*.68),z*spread);
   if(mode==='jet'){
    position.set(-1.16,Math.random()*.24-.1,z*.19);
    velocity.set(power*.9,power*(.16+.3*x),z*.72);
   }else if(mode==='pour'){
    position.set(x*.32,1.35-Math.random()*.45,z*.32);
    velocity.set(0,-power*.55,0);
   }
   this.drops.push({position,velocity,size:.12+Math.random()*.1});
  }
 }
 private fire(){
  const aim=vector.subVectors(this.hit,muzzle).normalize();
  if(aim.lengthSq()===0)return;
  const speed=INK_SPEED*value('power')/5;
  // The replay sweeps the nozzle a little to show how neighboring splashes merge.
  if(this.wall.visible&&this.volley>0&&!this.pouring)aim.applyAxisAngle(new T.Vector3(0,0,1),(this.volley-2)*.045);
  this.shots.push({x:muzzle.x,y:muzzle.y,vx:aim.x*speed,vy:aim.y*speed,age:0});
  this.nextShot=this.time+cuttleWeapons.blaster.interval;
 }
 private shoot(){
  if((this.pouring||this.volley>0)&&this.time>=this.nextShot){
   this.fire();this.volley=Math.max(0,this.volley-1);
  }
  for(let i=this.shots.length-1;i>=0;i--){
   const shot=this.shots[i];
   const {x,y}=advanceInk(shot,tick);
   shot.x=x;shot.y=y;
   const wall=this.wall.visible&&x>=wallX-.07&&y<1.6;
   const ledge=this.ledge.visible&&x<=lip+.04&&y<=deck+.07;
   if(wall||ledge||y<=floor+.07){
    // Leave a thin impact stain as the larger beads run off.
    const impact=new T.Vector3(wall?wallX-.045:x,wall?y:(ledge?deck:floor)+.015,0);
    if(value('stickiness')>0)this.stain(impact);
    if((wall||ledge)&&value('stickiness')>0){
     for(let k=0;k<9;k++){
      const angle=k*2.4;
      const spread=.11+.21*Math.sqrt(k/9);
      const offset=Math.cos(angle)*spread;
      this.stain(impact.clone().add(new T.Vector3(wall?0:Math.min(offset,lip-x),wall?offset:0,Math.sin(angle)*spread)));
     }
    }
    const count=Math.ceil(value('amount')/7);
    for(let j=0;j<count;j++){
     const angle=j*2.4,r=Math.sqrt((j+.5)/count);
     const across=Math.cos(angle)*r,depth=Math.sin(angle)*r;
     const position=new T.Vector3(wall?wallX-.055:x+across*.22,wall?y+across*.34:(ledge?deck:floor)+.09,depth*.26);
     const velocity=new T.Vector3(wall?(j===0?-1.9:-.24):across*1.1+(ledge ? .4 : 0),wall?across*4.6:r*1.35,depth*2.1);
     if(this.drops.length>=100)this.drops.shift();
     this.drops.push({position,velocity,size:.078+Math.random()*.045,drag:.6+Math.random()*1.5});
    }
    this.shots.splice(i,1);
   }else if(Math.abs(x)>1.65||y>2||shot.age>1)this.shots.splice(i,1);
  }
 }
 private stain(point:T.Vector3){
  if(this.marks.some(mark=>mark.distanceToSquared(point)<.006))return;
  if(this.marks.length>=220)this.marks.shift();
  this.marks.push(point);
 }
 private step(){
  if(this.shooting)this.shoot();
  const stick=value('stickiness');
  const gravity=value('gravity'),viscosity=value('viscosity'),cohesion=value('cohesion');
  for(let i=0;i<this.drops.length;i++){
   const a=this.drops[i];
   a.velocity.y-=gravity*tick;
   for(let j=0;j<i;j++){
    const b=this.drops[j];
    vector.subVectors(b.position,a.position);
    const distance=vector.length();
    if(distance>.42||distance<.0001)continue;
    const separation=(a.size+b.size)*.87;
    const force=distance<separation?(distance-separation)*140:cohesion*(1-distance/.42)*(this.shooting ? .17 : 1);
    vector.multiplyScalar(force*tick/distance);
    a.velocity.add(vector);b.velocity.sub(vector);
    vector.subVectors(b.velocity,a.velocity).multiplyScalar(viscosity*tick*(1-distance/.42));
    a.velocity.add(vector);b.velocity.sub(vector);
   }
  }
  for(const drop of this.drops){
   const {position,velocity,size}=drop;
   position.addScaledVector(velocity,tick);
   const radius=size*.56;
   const onDeck=this.ledge.visible&&position.x<=lip&&position.y>=deck-.05;
   if(this.ledge.visible&&position.x>lip&&position.x<lip+.17&&position.y>floor+radius&&position.y<deck+radius){
    drop.draining=true;
   }
   const onWall=this.wall.visible&&position.x>=wallX-radius&&position.y<=1.6;
   if(this.wall.visible&&position.x>wallX&&position.y>1.6&&position.y<1.6+radius){
    position.y=1.6+radius;
    velocity.y=Math.abs(velocity.y)*.32;
   }
   if(drop.draining&&position.y<=floor+radius)drop.draining=false;
   if(onWall||drop.draining){
    const side=onWall?wallX-radius:lip+radius;
    position.x=side;
    velocity.x=0;
    velocity.y*=Math.exp(-stick*2*(drop.drag??1)*tick);
    velocity.z*=Math.exp(-stick*tick);
    if(stick>0&&(!drop.trail||drop.trail.distanceToSquared(position)>.012)){
     this.stain(position.clone());
     drop.trail=position.clone();
    }
   }
   const bottom=(onDeck?deck:floor)+radius;
   if(onDeck&&position.y<=bottom&&position.x>lip-.15){
    velocity.x=Math.max(.32,velocity.x);
    if(position.x>lip-.025)drop.draining=true;
   }
   if(position.y<bottom){
    position.y=bottom;velocity.y=Math.abs(velocity.y)*.32;
    const drag=Math.exp(-tick*(1+viscosity*1.5));
    velocity.x*=drag;velocity.z*=drag;
   }
   if(position.y>1.94){position.y=1.94;velocity.y=-Math.abs(velocity.y)*.35;}
   for(const axis of ['x','z'] as const)if(Math.abs(position[axis])>limit){
    position[axis]=Math.sign(position[axis])*limit;
    velocity[axis]*=-.56;
   }
  }
  this.time+=tick;
  if(!this.shooting&&this.pouring&&this.time-this.lastEmission>.05){this.emit(2);this.lastEmission=this.time;}
  this.dirty=true;
 }
 private surface(){
  this.field.reset();
  for(const p of this.marks)this.field.addBall(.5+p.x/3.7,.5+(p.y-.46)/3.7,.5+p.z/3.7,.042,12);
  for(const s of this.shots)this.field.addBall(.5+s.x/3.7,.5+(s.y-.46)/3.7,.5,.095,12);
  this.shadow.count=this.drops.length;
  for(const [i,{position:p,size}] of this.drops.entries()){
   this.field.addBall(.5+p.x/3.7,.5+(p.y-.46)/3.7,.5+p.z/3.7,Math.pow(size/3.7,2)*(this.shooting?48:62),12);
   this.shadowTransform.position.set(p.x,(this.ledge.visible&&p.x<=lip?deck:floor)+.004,p.z);
   this.shadowTransform.scale.setScalar(size*1.35);
   this.shadowTransform.updateMatrix();
   this.shadow.setMatrixAt(i,this.shadowTransform.matrix);
  }
  this.shadow.instanceMatrix.needsUpdate=true;
  this.field.update();this.dirty=false;
 }
 render(renderer:T.WebGLRenderer,dt:number,aspect:number,yaw:number,tilt:number){
  this.material.uniforms.inkTime.value=performance.now()/1000;
  if(this.side){yaw=0;tilt=-.42;}
  else if(this.close){yaw=-1.15;tilt=-.18;}
  else if(this.ledge.visible)yaw+=Math.PI/2;
  const pitch=T.MathUtils.clamp(tilt+.42,-.1,1.48);
  const half=this.close?Math.max(1.13,1.05/aspect):Math.max(this.side?1.45:2.15,1.85/aspect);
  this.camera.top=half;this.camera.bottom=-half;
  this.camera.left=-half*aspect;this.camera.right=half*aspect;
  this.camera.updateProjectionMatrix();
  const radius=6.25*Math.max(1,1.1/aspect);
  this.camera.position.set(radius*Math.sin(yaw)*Math.cos(pitch),.34+radius*Math.sin(pitch),radius*Math.cos(yaw)*Math.cos(pitch));
  const centerX=this.close?(this.wall.visible?wallX:this.ledge.visible?lip:0):0;
  const centerY=this.close?(this.wall.visible ? .48:this.ledge.visible?deck:floor+.35):.34;
  this.camera.position.x+=centerX;
  this.camera.position.y+=centerY-.34;
  this.camera.lookAt(centerX,centerY,0);
  this.camera.updateMatrixWorld();
  this.accumulator+=dt*value('speed');
  while(this.accumulator>=tick){this.step();this.accumulator-=tick;}
  if(this.dirty)this.surface();
  renderer.render(this.scene,this.camera);
 }
}
