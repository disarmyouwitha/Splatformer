import * as T from 'three';
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js';

type Drop={position:T.Vector3;velocity:T.Vector3;size:number};
const floor=-.78;
const limit=1.34;
const tick=1/120;
const vector=new T.Vector3();
const read=(id:string)=>document.getElementById(id) as HTMLInputElement;
const value=(id:string)=>read(id).valueAsNumber;
const options=['gravity','viscosity','cohesion','power','amount','speed'];
const defaults=[9.8,3,5,5,56,1];

export class InkLab{
 readonly scene=new T.Scene();
 private readonly camera=new T.PerspectiveCamera(36,1,.1,30);
 private readonly drops:Drop[]=[];
 private readonly material=new T.ShaderMaterial({
  uniforms:{ink:{value:new T.Color('#ff791a')}},
  vertexShader:`
   varying vec3 N;
   varying vec3 V;
   void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    N=normalMatrix*normal;V=-p.xyz;
    gl_Position=projectionMatrix*p;
   }`,
  fragmentShader:`
   uniform vec3 ink;
   varying vec3 N;
   varying vec3 V;
   void main(){
    vec3 n=normalize(N),v=normalize(V);
    float rim=pow(1.-max(0.,dot(n,v)),3.);
    float diffuse=dot(n,normalize(vec3(-.45,.8,.6)))*.5+.5;
    vec3 col=ink*(.23+diffuse*1.05)+ink*rim*.4;
    vec3 reflected=reflect(-v,n);
    float stripe=smoothstep(.93,.98,dot(reflected,normalize(vec3(-.4,.75,.5))));
    float glint=pow(max(0.,dot(reflected,normalize(vec3(.6,.7,-.3)))),30.);
    col+=vec3(1.,.92,.79)*(stripe*.85+glint*.68);
    col+=vec3(.35,.75,1.)*rim*.55;
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
   }`
 });
 private readonly field=new MarchingCubes(40,this.material,false,false,80000);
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
  read('inkColor').oninput=()=>this.material.uniforms.ink.value.set(read('inkColor').value);
  read('inkLaunch').onclick=()=>this.launch();
  read('inkClear').onclick=()=>this.clear();
  read('inkReset').onclick=()=>{
   options.forEach((id,i)=>{read(id).value=String(defaults[i]);read(id).dispatchEvent(new Event('input'));});
   read('inkColor').value='#ff791a';
   read('inkColor').dispatchEvent(new Event('input'));
   this.launch();
  };
  canvas.addEventListener('pointerdown',event=>{
   if(!this.active||event.button!==0)return;
   this.pouring=true;canvas.setPointerCapture(event.pointerId);
   this.place(event,canvas);this.emit(6);
  });
  canvas.addEventListener('pointermove',event=>{if(this.active&&this.pouring)this.place(event,canvas);});
  canvas.addEventListener('lostpointercapture',()=>{this.pouring=false;});
 }
 setActive(active:boolean){
  this.active=active;
  this.pouring=false;
  if(active&&!this.drops.length)this.launch();
 }
 private place(event:PointerEvent,canvas:HTMLCanvasElement){
  const rect=canvas.getBoundingClientRect();
  this.pointer.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
  this.ray.setFromCamera(this.pointer,this.camera);
  if(this.ray.ray.intersectPlane(this.plane,this.hit)){
   this.hit.x=T.MathUtils.clamp(this.hit.x,-limit,limit);
   this.hit.z=T.MathUtils.clamp(this.hit.z,-limit,limit);
  }
 }
 private clear(){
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
 private step(){
  const gravity=value('gravity'),viscosity=value('viscosity'),cohesion=value('cohesion');
  for(let i=0;i<this.drops.length;i++){
   const a=this.drops[i];
   a.velocity.y-=gravity*tick;
   for(let j=0;j<i;j++){
    const b=this.drops[j];
    vector.subVectors(b.position,a.position);
    const distance=vector.length();
    if(distance>.42||distance<.0001)continue;
    const separation=(a.size+b.size)*.64;
    const force=distance<separation?(distance-separation)*140:cohesion*(1-distance/.42);
    vector.multiplyScalar(force*tick/distance);
    a.velocity.add(vector);b.velocity.sub(vector);
    vector.subVectors(b.velocity,a.velocity).multiplyScalar(viscosity*tick*(1-distance/.42));
    a.velocity.add(vector);b.velocity.sub(vector);
   }
  }
  for(const {position,velocity,size} of this.drops){
   position.addScaledVector(velocity,tick);
   const bottom=floor+size*.56;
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
  if(this.pouring&&this.time-this.lastEmission>.05){this.emit(2);this.lastEmission=this.time;}
  this.dirty=true;
 }
 private surface(){
  this.field.reset();
  this.shadow.count=this.drops.length;
  for(const [i,{position:p,size}] of this.drops.entries()){
   this.field.addBall(.5+p.x/3.7,.5+(p.y-.46)/3.7,.5+p.z/3.7,Math.pow(size/3.7,2)*62,12);
   this.shadowTransform.position.set(p.x,floor+.004,p.z);
   this.shadowTransform.scale.setScalar(size*1.35);
   this.shadowTransform.updateMatrix();
   this.shadow.setMatrixAt(i,this.shadowTransform.matrix);
  }
  this.shadow.instanceMatrix.needsUpdate=true;
  this.field.update();this.dirty=false;
 }
 render(renderer:T.WebGLRenderer,dt:number,aspect:number,yaw:number,tilt:number){
  const pitch=T.MathUtils.clamp(tilt+.42,-.1,1.48);
  this.camera.aspect=aspect;this.camera.updateProjectionMatrix();
  const radius=6.25*Math.max(1,1.1/aspect);
  this.camera.position.set(radius*Math.sin(yaw)*Math.cos(pitch),.34+radius*Math.sin(pitch),radius*Math.cos(yaw)*Math.cos(pitch));
  this.camera.lookAt(0,.34,0);
  this.camera.updateMatrixWorld();
  this.accumulator+=dt*value('speed');
  while(this.accumulator>=tick){this.step();this.accumulator-=tick;}
  if(this.dirty)this.surface();
  renderer.render(this.scene,this.camera);
 }
}
