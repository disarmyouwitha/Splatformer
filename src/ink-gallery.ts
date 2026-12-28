// The Render Lab's ink viewer: every ink on a ball and a block, with the picked one on a floor and a wall
// below as the game's side view shows it. Sliders change the picked ink, and good ones can be saved.
import * as T from 'three';
import {basic} from './art';
import {cube} from './actors';
import {ChamberBackdrop,terrainMaterials} from './chamber-art';
import {freeInkName,inkNameLength,isPlain,plainTune,tuneRanges,type InkTune,type TuneKey} from './custom-inks';
import {activeInkMaterial,inkCoatMaterials,tintInkCoat} from './ink-coating';
import {customInk,customInks,customInksKey,finishMode,inkChoices,inkFinishes,inkFor,ownStyle,refreshCustomInks,saveCustomInks,
 savedInkFinish,type InkFinish} from './ink-finish';
import {inkSurfaceMaterial,setTune} from './ink-material';
import {inkMatchUniforms,setInkMatchLook} from './ink-match-look';
import {FRIENDLY_INK} from './ink-palette';
import {presetLook,readGameLook,watchGameLook} from './render-looks';
import {pickColor,savedRunnerColors,saveRunnerColors,type RunnerColors} from './runner-colors';
import {Room} from './room';
import {RoomInkRender} from './room-ink';

const inkKey='splatformer.ink-finish',colorsKey='splatformer.runner-colors';
const $=<E extends HTMLElement>(id:string)=>document.getElementById(id) as E;
type Draft={finish:InkFinish;tune:InkTune};
type Sample={name:string;group:T.Group;solid:T.Group;surface:ReturnType<typeof inkSurfaceMaterial>;flat:T.MeshBasicMaterial;
 label:HTMLButtonElement;pick:HTMLButtonElement;swatch:HTMLElement};

const moving:readonly InkFinish[]=['Glitter','Molten rock','Holo foil','Rose gold','Deep space','Plasma storm','Toxic slime'];
/** Textures with no pattern to resize until a slider adds one. */
const smooth:readonly InkFinish[]=['Match look','Wet gloss','MToon','Liquid metal','Neon gel'];
/** What each texture calls its own flecks, for those that have any. */
const flecks:Partial<Record<InkFinish,string>>={'Metallic flecks':'Flecks',Glitter:'Sparkles','Molten rock':'Embers','Deep space':'Stars',
 'Toxic slime':'Bubbles'};
const sliders:readonly {key:TuneKey;label:string;shows?:(finish:InkFinish,tune:InkTune)=>boolean}[]=[
 {key:'size',label:'Pattern size',shows:(f,t)=>!smooth.includes(f)||t.bumps+t.glitter+t.blend>0},
 {key:'bumps',label:'Bumps'},
 {key:'shine',label:'Shine',shows:f=>!['Match look','MToon'].includes(f)},
 {key:'edge',label:'Edge light',shows:f=>!['Match look','Glitter','Rose gold'].includes(f)},
 {key:'flecks',label:'Flecks',shows:f=>!!flecks[f]},
 {key:'glitter',label:'Added glitter'},
 {key:'depth',label:'Light and shade'},
 {key:'bright',label:'Brightness'},
 {key:'vivid',label:'Color strength'},
 {key:'speed',label:'Movement speed',shows:f=>moving.includes(f)},
 {key:'blend',label:'Second color amount'}
];

/** A floor with a wall at its right end, inked by the same strokes the runner fires. */
function inkedCorner(){
 const room=new Room({name:'Ink viewer',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
  platforms:[[-4.4,0,8.8,.9,null,null,0,4],[3.3,2.6,1.1,2.6,null,null,0,4]]});
 const [floor,wall]=room.surfaces.map(s=>s.block);
 for(let at=1.4;at<7.4;at+=.6)room.splat(floor,'top',at,0,.62,.53,1);
 for(const at of [.35,.9,1.5])room.splat(wall,'left',at,0,.62,.53,1);
 return room;
}

export class InkGallery{
 private readonly scene=new T.Scene();
 private readonly camera=new T.OrthographicCamera(-1,1,1,-1,.1,60);
 private readonly wallScene=new T.Scene();
 private readonly wallCamera=new T.OrthographicCamera(-1,1,1,-1,.1,60);
 private readonly room=inkedCorner();
 private readonly wallInk=new RoomInkRender();
 private readonly coat=inkCoatMaterials(FRIENDLY_INK.top);
 private readonly flat=new T.MeshBasicMaterial({toneMapped:false});
 private samples:Sample[]=[];
 private readonly labels=document.createElement('div');
 private readonly ball=new T.SphereGeometry(.78,64,40);
 private readonly slab=new T.BoxGeometry(2.1,.46,1.4);
 private readonly drafts=new Map<string,Draft>();
 private readonly rows=new Map<TuneKey,{row:HTMLElement;name:Text;input:HTMLInputElement}>();
 private shown='Match look';
 private all=false;
 private active=false;
 private opened=false;
 private colors:RunnerColors={};
 private time=0;
 private yaw=-.45;
 private pitch=.34;
 private readonly size=new T.Vector2();
 private readonly point=new T.Vector3();

 constructor(canvas:HTMLCanvasElement){
  this.scene.background=new T.Color('#23303d');
  this.camera.position.z=20;
  this.buildWall();
  this.labels.className='ink-labels';canvas.after(this.labels);
  this.buildEditor();
  this.listSamples();
  $<HTMLInputElement>('galleryColor').oninput=event=>{
   pickColor(this.colors,(event.target as HTMLInputElement).value,this.all?undefined:ownStyle(this.shown));
   this.paint();
  };
  $('galleryCurrent').onclick=()=>this.showCurrent();
  $('galleryAll').onclick=()=>{this.all=!this.all;this.note('');this.paint();};
  // Follow the game while it is open in another tab.
  watchGameLook(()=>{if(this.active)this.useGameLook();});
  addEventListener('storage',event=>{
   if(!this.opened)return;
   if(event.key===customInksKey){
    refreshCustomInks();
    this.listSamples();
    this.open(inkChoices().includes(this.shown)?this.shown:this.saved());
   }
   else if(event.key===inkKey||event.key===colorsKey)this.showCurrent();
  });
  let drag:{x:number;y:number}|undefined;
  canvas.addEventListener('pointerdown',event=>{
   if(!this.active)return;
   drag={x:event.clientX,y:event.clientY};
   canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event=>{
   if(!this.active||!drag)return;
   this.yaw+=(event.clientX-drag.x)*.008;this.pitch=T.MathUtils.clamp(this.pitch+(event.clientY-drag.y)*.008,-1.2,1.4);
   drag={x:event.clientX,y:event.clientY};
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=undefined;});
 }
 private buildWall(){
  this.wallScene.background=this.scene.background;
  this.wallCamera.position.set(0,.8,34);
  // The game's own lights, which the MToon style needs.
  const key=new T.DirectionalLight(0xffe4bd,3.2),rim=new T.DirectionalLight(0x70ebff,2.3);
  key.position.set(-9,15,12);rim.position.set(5,6,-9);
  this.wallScene.add(new T.HemisphereLight(0xd7ecff,0x405074,2.3),key,rim,new ChamberBackdrop().root,this.wallInk.group,this.wallInk.rims);
  const trim=basic(0x2e253e);
  for(const [i,{block:b,z,depth}] of this.room.surfaces.entries()){
   const slab=new T.Mesh(new T.BoxGeometry(b.w,b.h,depth),terrainMaterials(i,b.w,b.h,depth,false,'warehouse').faces);
   slab.position.set(b.x+b.w/2,b.y+b.h/2,z);
   this.wallScene.add(slab,...[b.y+b.h-.035,b.y+.035].map(y=>cube(trim,b.x+b.w/2,y,z+depth/2+.03,b.w,.075,.16)));
  }
 }
 private listSamples(){
  for(const {group,surface,flat,label,pick} of this.samples){
   this.scene.remove(group);
   surface.dispose();
   flat.dispose();
   label.remove();
   pick.remove();
  }
  this.samples=inkChoices().map(name=>{
   const flat=new T.MeshBasicMaterial({toneMapped:false}),surface=inkSurfaceMaterial(FRIENDLY_INK.top);
   const solid=new T.Group(),group=new T.Group();
   const ball=new T.Mesh(this.ball,surface),slab=new T.Mesh(this.slab,surface);
   ball.position.y=.42;slab.position.y=-.62;
   solid.add(ball,slab);group.add(solid);this.scene.add(group);
   const button=()=>{
    const b=document.createElement('button');b.type='button';b.textContent=name;
    b.onclick=()=>this.open(name);return b;
   };
   const label=button(),pick=button(),swatch=document.createElement('i');
   pick.prepend(swatch);this.labels.append(label);$('galleryInks').append(pick);
   return {name,group,solid,surface,flat,label,pick,swatch};
  });
 }
 private buildEditor(){
  const editor=$('inkEditor'),range=(label:string)=>{
   const row=document.createElement('label'),input=document.createElement('input'),name=document.createTextNode(label);
   input.type='range';row.append(name,input);editor.append(row);
   return {row,name,input};
  };
  const texture=document.createElement('label'),choose=document.createElement('select');
  choose.id='inkTexture';texture.append('Texture ',choose);editor.append(texture);
  for(const finish of inkFinishes)choose.add(new Option(finish,finish));
  choose.onchange=()=>{this.draft().finish=choose.value as InkFinish;this.paint();};
  for(const {key,label} of sliders){
   const made=range(label),[min,max]=tuneRanges[key];
   Object.assign(made.input,{id:'ink-'+key,min:String(min),max:String(max),step:'0.01'});
   made.input.oninput=()=>{this.draft().tune[key]=Number(made.input.value);this.paint();};
   this.rows.set(key,made);
  }
  const second=document.createElement('label'),color=document.createElement('input');
  color.type='color';color.id='ink-second';second.append('Second color ',color);editor.append(second);
  color.oninput=()=>{
   const {tune}=this.draft();
   tune.second=color.value;if(!tune.blend)tune.blend=.5;
   this.paint();
  };
  const bar=()=>{const div=document.createElement('div');div.className='views';editor.append(div);return div;};
  const button=(parent:HTMLElement,id:string,text:string,press:()=>void)=>{
   const b=document.createElement('button');b.type='button';b.id=id;b.textContent=text;b.onclick=press;parent.append(b);
  };
  const edit=bar();
  button(edit,'inkUndo','Undo changes',()=>{this.forget(this.shown);this.paint();});
  button(edit,'inkUpdate','Save changes',()=>this.update());
  button(edit,'inkDelete','Delete',()=>this.remove());
  const label=document.createElement('label'),name=document.createElement('input');
  name.id='inkName';name.type='text';name.maxLength=inkNameLength;name.placeholder='My ink';name.autocomplete='off';
  label.append('Name ',name);editor.append(label);
  button(bar(),'inkSave','Save as new ink',()=>this.saveNew());
  name.onkeydown=event=>{if(event.key==='Enter')this.saveNew();};
 }
 private note(text:string){$('galleryNote').textContent=text;}
 private settings(name:string):Draft{
  const custom=customInk(name);
  return this.drafts.get(name)??{finish:custom?.finish??name as InkFinish,tune:{...(custom?.tune??plainTune)}};
 }
 /** The picked ink's settings, kept apart until they are saved. */
 private draft(){
  const draft=this.settings(this.shown);
  this.drafts.set(this.shown,draft);
  return draft;
 }
 private forget(name:string){
  this.drafts.delete(name);
  const style=ownStyle(name);
  pickColor(this.colors,customInk(name)?undefined:style?savedRunnerColors().styleInks?.[style]:savedRunnerColors().ink,style);
 }
 private made(name:string){
  const {finish,tune}=this.settings(this.shown);
  return {name,finish,color:inkFor(this.shown,this.colors).top,tune:{...tune}};
 }
 /** A colour picked for this name in Tune would hide the saved one, so it goes. */
 private keep(name:string,inks:Parameters<typeof saveCustomInks>[0],message:string){
  const saved=savedRunnerColors();
  if(saved.styleInks?.[name]){pickColor(saved,undefined,name);saveRunnerColors(saved);}
  this.note(saveCustomInks(inks)?message:'This browser is blocking storage, so the ink will be gone when you close the page.');
 }
 private saveNew(){
  const input=$<HTMLInputElement>('inkName'),from=this.shown;
  const ink=this.made(freeInkName(input.value,inkChoices()));
  this.keep(ink.name,[...customInks(),ink],`Saved ${ink.name}. Pick it under Ink style in the game.`);
  this.forget(from);pickColor(this.colors,undefined,ink.name);
  input.value='';this.listSamples();this.open(ink.name,true);
 }
 private update(){
  const ink=this.made(this.shown);
  this.keep(ink.name,customInks().map(old=>old.name===ink.name?ink:old),`Saved your changes to ${ink.name}.`);
  this.forget(ink.name);this.paint();
 }
 private remove(){
  const button=$('inkDelete'),name=this.shown;
  if(!button.dataset.sure){button.dataset.sure='yes';button.textContent='Really delete?';return;}
  const next=this.settings(name).finish;
  this.forget(name);
  this.keep(name,customInks().filter(ink=>ink.name!==name),`Deleted ${name}.`);
  this.listSamples();this.open(next,true);
 }
 private saved(){
  try{return savedInkFinish(localStorage.getItem(inkKey));}catch{return 'Match look';}
 }
 private useGameLook(){setInkMatchLook(readGameLook()??presetLook());}
 private showCurrent(){this.useGameLook();this.colors=savedRunnerColors();this.drafts.clear();this.open(this.saved());}
 private open(name:string,keepNote=false){
  this.shown=name;this.all=false;
  if(!keepNote)this.note('');
  this.paint();
 }
 private paint(){
  const current=this.saved();
  for(const {name,solid,surface,flat,label,pick,swatch} of this.samples){
   const ink=inkFor(name,this.colors).top,{finish,tune}=this.settings(name);
   surface.uniforms.ink.value.set(ink);flat.color.set(ink);
   surface.uniforms.finish.value=finishMode(finish);setTune(surface.uniforms,tune);
   for(const mesh of solid.children)(mesh as T.Mesh).material=finish==='Original'?flat:surface;
   swatch.style.background=ink;
   for(const button of [label,pick])button.classList.toggle('in-game',name===current);
   pick.setAttribute('aria-pressed',String(!this.all&&name===this.shown));
  }
  const {finish,tune}=this.settings(this.shown),ink=inkFor(this.shown,this.colors).top,custom=customInk(this.shown);
  this.coat.surface.uniforms.finish={value:finishMode(finish)};
  setTune(this.coat.surface.uniforms,tune);tintInkCoat(this.coat,ink);this.flat.color.set(ink);

  $('inkEditor').hidden=this.all;
  const texture=$<HTMLSelectElement>('inkTexture');
  texture.value=finish;texture.parentElement!.hidden=!custom;
  // Original is one flat colour, with nothing for the sliders to change.
  for(const {key,label,shows} of sliders){
   const {row,name,input}=this.rows.get(key)!;
   row.hidden=finish==='Original'||!!shows&&!shows(finish,tune);
   name.data=key==='flecks'?flecks[finish]??label:label;
   input.value=String(tune[key]);
  }
  const second=$<HTMLInputElement>('ink-second');
  second.value=tune.second;second.parentElement!.hidden=finish==='Original';
  $('inkUpdate').hidden=$('inkDelete').hidden=!custom;
  $('inkDelete').textContent='Delete';delete $('inkDelete').dataset.sure;

  $<HTMLInputElement>('galleryColor').value=inkFor(this.all?'Match look':this.shown,this.colors).top;
  $('galleryAll').setAttribute('aria-pressed',String(this.all));
  $('galleryAll').textContent=this.all?'Show one':'Show all';
  $('styleTitle').textContent=this.all?'All inks':this.shown;
  const changed=custom?this.drafts.has(this.shown):!isPlain(tune);
  $('sourceLabel').textContent=this.all?''
   :changed?'Changed, not saved':this.shown===current?'Your ink in the game':custom?'Saved ink':'Ink viewer';
 }
 setActive(active:boolean){
  this.active=active;this.labels.hidden=!active;
  if(active&&!this.opened){this.opened=true;this.showCurrent();}
  else if(active){this.useGameLook();this.paint();}
 }
 render(renderer:T.WebGLRenderer,dt:number){
  this.time+=dt;inkMatchUniforms.inkTime.value=this.time;
  const {x:width,y:height}=renderer.getSize(this.size),below=Math.round(height*.37),above=height-below,aspect=width/above;
  const columns=aspect>1.05?Math.ceil(this.samples.length/3):aspect>.7?4:3,rows=Math.ceil(this.samples.length/columns);
  // A cell is 2.7 wide and 2.9 tall, with room for its name.
  const half=this.all?Math.max(rows*1.45+1,columns*1.35/aspect):Math.max(1.75,1.6/aspect);
  this.frame(this.camera,half,aspect);
  for(const [i,{name,group,solid,label}] of this.samples.entries()){
   group.visible=this.all||name===this.shown;label.hidden=!this.all;
   if(!group.visible)continue;
   solid.rotation.set(this.pitch,this.yaw,0);
   if(this.all)group.position.set((i%columns-(columns-1)/2)*2.7,((rows-1)/2-Math.floor(i/columns))*2.9+.1,0);
   else group.position.set(0,.05,0);
   if(this.all){
    this.point.copy(group.position).setY(group.position.y-1.3).project(this.camera);
    label.style.left=(this.point.x+1)*50+'%';label.style.top=(1-this.point.y)*50*above/height+'%';
   }
  }
  this.frame(this.wallCamera,Math.max(1.95,4.6*below/width),width/below);
  this.wallInk.update(this.room,()=>this.coat.surface.uniforms.finish.value<0?this.flat:activeInkMaterial(this.coat));
  renderer.setScissorTest(true);
  renderer.setViewport(0,below,width,above);renderer.setScissor(0,below,width,above);
  renderer.render(this.scene,this.camera);
  renderer.setViewport(0,0,width,below);renderer.setScissor(0,0,width,below);
  renderer.render(this.wallScene,this.wallCamera);
  // The characters are drawn over the whole canvas again.
  renderer.setScissorTest(false);renderer.setViewport(0,0,width,height);
 }
 private frame(camera:T.OrthographicCamera,half:number,aspect:number){
  camera.top=half;camera.bottom=-half;camera.left=-half*aspect;camera.right=half*aspect;
  camera.updateProjectionMatrix();camera.updateMatrixWorld();
 }
}
