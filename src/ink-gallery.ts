// The Render Lab's ink viewer: every style on a ball and a block, starting from the one picked in the game.
import * as T from 'three';
import {inkFinishes,inkFor,savedInkFinish,type InkFinish} from './ink-finish';
import {inkSurfaceMaterial,labInkFinishes,matchColorsMode,signatureInks} from './ink-material';
import {FRIENDLY_INK} from './ink-palette';
import {savedRunnerColors} from './runner-colors';

const inkKey='splatformer.ink-finish';
const $=<E extends HTMLElement>(id:string)=>document.getElementById(id) as E;
type Sample={finish:InkFinish;group:T.Group;solid:T.Group;surface?:ReturnType<typeof inkSurfaceMaterial>;flat?:T.MeshBasicMaterial;label:HTMLButtonElement;pick:HTMLButtonElement;swatch:HTMLElement};

export class InkGallery{
 private readonly scene=new T.Scene();
 private readonly camera=new T.OrthographicCamera(-1,1,1,-1,.1,60);
 private readonly samples:Sample[]=[];
 private readonly labels=document.createElement('div');
 private readonly ball=new T.SphereGeometry(.78,64,40);
 private readonly slab=new T.BoxGeometry(2.1,.46,1.4);
 private shown:InkFinish='Match colors';
 private all=false;
 private active=false;
 private color:string|undefined;
 private time=0;
 private yaw=-.45;
 private pitch=.34;
 private readonly point=new T.Vector3();

 constructor(private readonly canvas:HTMLCanvasElement){
  this.scene.background=new T.Color('#23303d');
  this.camera.position.z=20;
  this.labels.className='ink-labels';canvas.after(this.labels);
  for(const finish of inkFinishes){
   const flat=finish==='Original'?new T.MeshBasicMaterial({toneMapped:false}):undefined;
   const surface=flat?undefined:inkSurfaceMaterial(FRIENDLY_INK.top);
   if(surface)surface.uniforms.finish.value=finish==='Match colors'?matchColorsMode:(labInkFinishes as readonly string[]).indexOf(finish);
   const solid=new T.Group(),group=new T.Group(),material=surface??flat!;
   const ball=new T.Mesh(this.ball,material),slab=new T.Mesh(this.slab,material);
   ball.position.y=.42;slab.position.y=-.62;
   solid.add(ball,slab);group.add(solid);this.scene.add(group);
   const button=()=>{
    const b=document.createElement('button');b.type='button';b.textContent=finish;
    b.onclick=()=>this.open(finish);return b;
   };
   const label=button(),pick=button(),swatch=document.createElement('i');
   pick.prepend(swatch);this.labels.append(label);$('galleryInks').append(pick);
   this.samples.push({finish,group,solid,surface,flat,label,pick,swatch});
  }
  $<HTMLInputElement>('galleryColor').oninput=event=>{this.color=(event.target as HTMLInputElement).value;this.paint();};
  $('galleryCurrent').onclick=()=>this.showCurrent();
  $('galleryAll').onclick=()=>{this.all=!this.all;this.paint();};
  // Follow the game while it is open in another tab.
  addEventListener('storage',event=>{if(this.active&&(event.key===inkKey||event.key==='splatformer.runner-colors'))this.showCurrent();});
  let drag:{x:number;y:number}|undefined;
  canvas.addEventListener('pointerdown',event=>{if(!this.active)return;drag={x:event.clientX,y:event.clientY};canvas.setPointerCapture(event.pointerId);});
  canvas.addEventListener('pointermove',event=>{
   if(!this.active||!drag)return;
   this.yaw+=(event.clientX-drag.x)*.008;this.pitch=T.MathUtils.clamp(this.pitch+(event.clientY-drag.y)*.008,-1.2,1.4);
   drag={x:event.clientX,y:event.clientY};
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=undefined;});
 }
 private saved():InkFinish{
  try{return savedInkFinish(localStorage.getItem(inkKey));}catch{return 'Match colors';}
 }
 private showCurrent(){this.color=savedRunnerColors().ink;this.open(this.saved());}
 private open(finish:InkFinish){this.shown=finish;this.all=false;this.paint();}
 private paint(){
  const current=this.saved();
  for(const {finish,surface,flat,label,pick,swatch} of this.samples){
   const ink=inkFor(finish,this.color).top;
   (surface?.uniforms.ink.value as T.Color|undefined??flat!.color).set(ink);
   swatch.style.background=ink;
   for(const button of [label,pick])button.classList.toggle('in-game',finish===current);
   pick.setAttribute('aria-pressed',String(!this.all&&finish===this.shown));
  }
  const own=!this.all&&!!signatureInks[this.shown]&&this.shown!=='Glitter';
  $<HTMLInputElement>('galleryColor').value=inkFor(this.all?'Match colors':this.shown,this.color).top;
  $<HTMLInputElement>('galleryColor').disabled=own;
  $('galleryNote').textContent=own?this.shown+' has its own colors.':'';
  $('galleryAll').setAttribute('aria-pressed',String(this.all));
  $('galleryAll').textContent=this.all?'Show one':'Show all';
  $('styleTitle').textContent=this.all?'All inks':this.shown;
  $('sourceLabel').textContent=!this.all&&this.shown===current?'Your ink in the game':'Ink viewer';
 }
 setActive(active:boolean){
  const opening=active&&!this.active;
  this.active=active;this.labels.hidden=!active;
  if(opening)this.showCurrent();
 }
 render(renderer:T.WebGLRenderer,dt:number,aspect:number,orbit=0,tilt=0){
  this.time+=dt;
  const columns=aspect>1.05?5:aspect>.7?4:3,rows=Math.ceil(this.samples.length/columns);
  // A cell is 2.7 wide and 2.9 tall, with room for its name.
  const half=this.all?Math.max(rows*1.45+.35,columns*1.35/aspect):Math.max(1.75,1.6/aspect);
  this.camera.top=half;this.camera.bottom=-half;this.camera.left=-half*aspect;this.camera.right=half*aspect;
  this.camera.updateProjectionMatrix();
  for(const [i,{finish,group,solid,surface,label}] of this.samples.entries()){
   group.visible=this.all||finish===this.shown;label.hidden=!this.all;
   if(!group.visible)continue;
   solid.rotation.set(this.pitch+tilt,this.yaw+orbit,0);
   if(this.all)group.position.set((i%columns-(columns-1)/2)*2.7,((rows-1)/2-Math.floor(i/columns))*2.9+.1,0);
   else group.position.set(0,.05,0);
   if(surface)surface.uniforms.inkTime.value=this.time;
   if(this.all){
    this.point.copy(group.position).setY(group.position.y-1.3).project(this.camera);
    label.style.left=(this.point.x+1)*50+'%';label.style.top=(1-this.point.y)*50+'%';
   }
  }
  this.camera.updateMatrixWorld();
  renderer.render(this.scene,this.camera);
 }
}
