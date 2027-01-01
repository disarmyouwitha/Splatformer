import {styleInk} from './ink-finish';
import {FRIENDLY_INK,HOSTILE_INK,type InkPalette} from './ink-palette';
import * as T from 'three';
import {texture} from './art';
const seed=(i:number)=>{const v=Math.sin(i*931.773+27)*43758.54;return v-Math.floor(v)};
const canv=(w:number,h:number)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')!] as const};
const loader=new T.TextureLoader();
const path='/chamber/';
const mat=(map:T.Texture)=>new T.MeshBasicMaterial({map,toneMapped:false});
function plane(w:number,h:number,m:T.Material,x=0,y=0,z=0){const o=new T.Mesh(new T.PlaneGeometry(w,h),m);o.position.set(x,y,z);return o;}
function loadTex(url:string){const tex=loader.load(url);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;}
const areaStyles={
 spire:{backdrop:'rebound-spire.webp',steel:'#504760',shade:'#252943',lip:'#a7a0c8',trim:'#42435e',warning:'#e0bd78'},
 spillway:{backdrop:'spillway-relay.webp',steel:'#3e7277',shade:'#1d474e',lip:'#b6d2ba',trim:'#315e67',warning:'#e8cd78'},
 battery:{backdrop:'breakwater-battery.webp',steel:'#76766b',shade:'#3e3d3c',lip:'#b6a18a',trim:'#6f4537',warning:'#d09770'}
};
type AreaTheme=keyof typeof areaStyles|'warehouse';
export function areaTheme(index:number):AreaTheme{
 return index===5?'spire':index===6?'spillway':index===7?'battery':'warehouse';
}
/** How deep the picture and the gantries in front of it hang, unless the level is deeper. */
const pictureDepth=-18,gantryDepth=-8;
/** Continuous side-view illustrated backdrop, with mirrored repeat to avoid hard artwork seams. */
export class ChamberBackdrop{
 root=new T.Group();private far=new T.Group();private close=new T.Group();private width=40;private height=26.67;
 private readonly background=mat(loadTex(path+'warehouse.webp'));
 private readonly backgrounds=new Map<AreaTheme,T.Texture>([['warehouse',this.background.map!]]);
 private readonly gantry:T.MeshBasicMaterial;
 private theme:AreaTheme='warehouse';
 private shown=1;
 constructor(){
  this.root.add(this.far,this.close);
  for(let i=-3;i<=5;i++){const p=plane(this.width,this.height,this.background,i*this.width,2,pictureDepth);p.scale.x=i%2===0?1:-1;this.far.add(p);}
  // Separate, darker foreground gantries provide a second parallax layer.
  const [c,g]=canv(512,1024);
  g.fillStyle='#162e3b';g.fillRect(32,0,60,1024);g.fillStyle='#305166';g.fillRect(42,0,12,1024);
  g.fillStyle='#0c202f';g.fillRect(86,0,8,1024);g.fillRect(0,40,512,40);
  g.fillStyle='#567688';g.fillRect(0,40,512,6);
  g.strokeStyle='#182c3a';g.lineWidth=18;for(let y=105;y<1024;y+=240){g.beginPath();g.moveTo(34,y);g.lineTo(100,y+56);g.stroke();}
  for(let y=0;y<1024;y+=76){g.fillStyle='#93a5a3';g.fillRect(70,y+10,5,5);}
  g.fillStyle='#e2be6f';g.fillRect(8,102,32,9);g.fillRect(8,132,32,9);
  this.gantry=new T.MeshBasicMaterial({map:texture(c),transparent:true,depthWrite:false,opacity:.69,toneMapped:false});
  for(let i=-3;i<14;i++)this.close.add(plane(9,19,this.gantry,i*11,5,gantryDepth));
 }
 setTheme(theme:AreaTheme){
  this.theme=theme;
  let art=this.backgrounds.get(theme);
  if(!art&&theme!=='warehouse'){
   art=loadTex(path+areaStyles[theme].backdrop);
   this.backgrounds.set(theme,art);
  }
  if(art)this.background.map=art;
  this.fade(this.shown);
 }
 /** 1 shows the backdrop, 0 hides it. It only fits the side view, so it fades while the room turns. */
 fade(shown:number){
  this.shown=shown;
  this.root.visible=shown>0;
  this.gantry.opacity=shown*(this.theme==='warehouse'?.69:this.theme==='spire'?.37:.18);
  this.background.opacity=shown;
  if(this.background.transparent===shown<1)return;
  this.background.transparent=shown<1;
  this.background.needsUpdate=true;
 }
 /** `back` is how deep the level goes. Everything here stays behind that. It moves straight away from a camera at `orbit`, so it
     looks the same at any depth. */
 update(cx:number,cy:number,back=0,orbit=0){
  const picture=Math.min(0,back-2-pictureDepth),gantry=Math.min(0,back-1-gantryDepth),slide=Math.tan(orbit);
  this.far.position.set(cx*.56+picture*slide,cy*(this.theme==='spire'?.74:.81),picture);
  this.close.position.set(cx*.24+gantry*slide,cy*.42,gantry);
 }
}
let tiles:HTMLImageElement|null=null;
const pending=new Set<()=>void>();
const image=new Image();image.onload=()=>{tiles=image;for(const fn of pending)fn();pending.clear()};image.src=path+'panels.webp';
const palette=['#1b4651','#c8ba9b','#52405c','#233438'];
function hashNoise(g:CanvasRenderingContext2D,W:number,H:number,index:number){
 for(let i=0;i<Math.min(600,W*H/1300);i++){
  g.globalAlpha=.05+seed(i+100)*.08;
  g.fillStyle=i%2?'#f3ebc7':'#071d27';
  g.fillRect(seed(i+index*37)*W,seed(i+19)*H,seed(i+90)*18+1,seed(i+55)*5+1);
 }
 g.globalAlpha=1;
}
function themedPanel(g:CanvasRenderingContext2D,W:number,H:number,sx:number,sy:number,theme:Exclude<AreaTheme,'warehouse'>){
 const style=areaStyles[theme];
 g.fillStyle=style.shade;g.fillRect(0,0,W,H);
 const bay=Math.max(54,sx*(theme==='spire'?1.22:theme==='spillway'?2.75:2.4));
 const band=Math.max(60,sy*(theme==='spire'?2.2:theme==='spillway'?1.05:1.45));
 for(let y=0;y<H;y+=band)for(let x=0;x<W;x+=bay){
  const grad=g.createLinearGradient(x,y,x+bay,y+band);
  grad.addColorStop(0,style.lip);grad.addColorStop(.11,style.steel);grad.addColorStop(.86,style.steel);grad.addColorStop(1,style.shade);
  g.fillStyle=grad;g.fillRect(x+2,y+2,bay-5,band-5);
  g.strokeStyle=style.trim;g.lineWidth=3;g.strokeRect(x+8,y+8,bay-18,band-18);
  if(theme==='spire'){
   g.strokeStyle=style.shade;g.lineWidth=Math.max(5,bay*.09);g.beginPath();
   g.moveTo(x+bay*.16,y+band*.81);g.lineTo(x+bay*.48,y+band*.65);g.lineTo(x+bay*.48,y+band*.35);g.lineTo(x+bay*.78,y+band*.18);g.stroke();
  }else if(theme==='spillway'){
   for(let i=1;i<=3;i++){
    g.fillStyle=style.shade;g.fillRect(x+bay*.19,y+band*(.25+i*.12),bay*.6,Math.max(3,band*.043));
   }
  }else{
   g.fillStyle=style.trim;g.fillRect(x+bay*.63,y+2,Math.max(9,bay*.09),band-4);
   g.strokeStyle=style.shade;g.lineWidth=Math.max(4,bay*.025);g.beginPath();
   g.arc(x+bay*.34,y+band*.53,Math.min(bay,band)*.22,0,Math.PI*2);g.stroke();
  }
  for(const bx of [.1,.88])for(const by of [.13,.85]){
   g.fillStyle=style.shade;g.fillRect(x+bay*bx-3,y+band*by-3,7,7);
   g.fillStyle=style.lip;g.fillRect(x+bay*bx-2,y+band*by-2,4,3);
  }
 }
}

/** Panels that look the same share one texture, as most walls in a level do. */
const panels=new Map<string,T.Texture>();
/** Panels drawn since the last time anybody asked. The game sends them to the graphics card while the level loads. */
const fresh=new Set<T.Texture>();
export function freshPanels(){const list=[...fresh];fresh.clear();return list;}
export function chamberPanel(index:number,w:number,h:number,sealed=false,theme:AreaTheme='warehouse'){
 const key=[index,w,h,sealed,theme].join();
 let shared=panels.get(key);
 if(!shared){
  panels.set(key,shared=panelArt(index,w,h,sealed,theme));
  shared.addEventListener('dispose',()=>{panels.delete(key);fresh.delete(shared!);});
 }
 return mat(shared);
}
function panelArt(index:number,w:number,h:number,sealed:boolean,theme:AreaTheme){
 const W=Math.max(64,Math.min(2048,Math.round(w*100))),H=Math.max(64,Math.min(2048,Math.round(h*100)));
 const [c,g]=canv(W,H),t=texture(c);t.anisotropy=4;
 const draw=()=>{
  // Without its tiles yet, it is drawn again once they load.
  if(tiles||sealed||theme!=='warehouse')fresh.add(t);
  const sx=W/w,sy=H/h;
  const style=theme==='warehouse'?null:areaStyles[theme];
  if(sealed){
   // Match the editor's diagonal bands so a dry panel reads differently from bare concrete.
   const sheen=g.createLinearGradient(0,0,W,0);
   sheen.addColorStop(0,style?.shade??'#142834');
   sheen.addColorStop(.5,style?.trim??'#364956');
   sheen.addColorStop(1,style?.shade??'#192c3a');
   g.fillStyle=sheen;g.fillRect(0,0,W,H);
   g.strokeStyle=style?.warning??'#d2aa5e';g.lineWidth=Math.max(5,sx*.07);
   const period=Math.max(18,sx*.48);
   g.beginPath();
   for(let x=-H;x<W;x+=period){g.moveTo(x,H);g.lineTo(x+H,0);}
   g.stroke();
   g.strokeStyle='#112534';g.lineWidth=6;g.strokeRect(3,3,W-6,H-6);
   for(const x of [10,W-10])for(let y=12;y<H;y+=Math.max(42,sy*1.4)){
    g.fillStyle='#102433';g.fillRect(x-5,y-5,10,10);
    g.fillStyle='#b6c3c6';g.fillRect(x-3,y-3,6,5);
   }
   t.needsUpdate=true;
   return;
  }
  g.fillStyle=palette[index%4];g.fillRect(0,0,W,H);
  if(theme!=='warehouse')themedPanel(g,W,H,sx,sy,theme);
  else if(tiles){
   const iw=tiles.width/2,ih=tiles.height/2,ix=(index%2)*iw,iy=(Math.floor(index/2)%2)*ih;
   const tileW=3.7*sx,tileH=3.15*sy;
   for(let y=0;y<H;y+=tileH)for(let x=0;x<W;x+=tileW){g.drawImage(tiles,ix+3,iy+3,iw-6,ih-6,x,y,tileW,tileH);}
   g.fillStyle='rgba(10,25,37,.18)';g.fillRect(0,0,W,H);
  }
  hashNoise(g,W,H,index);
  // Recessed structural edge, luminous top lip, deliberate industrial panel joins.
  const edge=Math.max(3,.045*sy);g.fillStyle='#102836';g.fillRect(0,0,W,edge*3);g.fillRect(0,H-edge*2,W,edge*2);
  g.fillStyle=style?.lip??'#dbc69c';g.fillRect(0,edge*3,W,edge);g.fillStyle='#465b5c';g.fillRect(0,edge*4,W,edge);
  g.strokeStyle='#0b2631';g.lineWidth=Math.max(2,edge);g.strokeRect(edge/2,edge/2,W-edge,H-edge);
  for(let x=0;x<W;x+=Math.max(40,sx*2.5)){
   g.fillStyle='#152c36';
   g.fillRect(x,edge*5,3,H-edge*7);
   g.fillStyle='#acb0a2';
   g.fillRect(x+4,edge*7,4,4);
   g.fillRect(x+4,H-edge*4,4,4);
  }
  const strip=Math.min(H*.13,sy*.18);g.fillStyle='#1b2936';g.fillRect(0,H-strip,W,strip);
  g.save();
  g.beginPath();
  g.rect(0,H-strip,W,strip);
  g.clip();
  g.strokeStyle=style?.warning??'#e4b95b';
  g.lineWidth=Math.max(4,strip*.56);
  for(let x=-20;x<W;x+=Math.max(16,strip*2.3)){g.beginPath();g.moveTo(x,H);g.lineTo(x+strip,H-strip);g.stroke();}
  g.restore();
  t.needsUpdate=true;
 };
 draw();if(!tiles&&!sealed&&theme==='warehouse')pending.add(draw);
 t.addEventListener('dispose',()=>pending.delete(draw));
 return t;
}

export function terrainMaterials(index:number,w:number,h:number,depth:number,sealed:boolean,theme:AreaTheme){
 const panel=(width:number,height:number,color:T.ColorRepresentation)=>{
  const material=chamberPanel(index,width,height,sealed,theme);
  material.color.set(color);
  return material;
 };
 // From the east or west, the ends of a block are its front.
 const ends=panel(depth,h,0xb9c5d0),deck=panel(w,depth,0xc8d2db),front=panel(w,h,0xffffff);
 return {faces:[ends,ends,deck,ends,front,front],unique:{ends,deck,front}};
}
/** How bright each side is. The one that faces the camera is as painted, and the ones beside it are a little darker. */
export const sideTints={front:new T.Color(0xffffff),beside:new T.Color(0xb9c5d0),deck:new T.Color(0xc8d2db)};

type InkEffectKind='drop'|'hit'|'speed';
function effectTexture(p:InkPalette,kind:InkEffectKind){
 const [c,g]=canv(128,128);
 if(kind==='drop'){
  g.fillStyle=p.dark;
  g.beginPath();
  g.moveTo(8,64);
  g.bezierCurveTo(28,20,105,18,115,64);
  g.bezierCurveTo(102,112,28,106,8,64);
  g.fill();
  g.fillStyle=p.top;
  g.beginPath();
  g.ellipse(77,60,34,27,0,0,Math.PI*2);
  g.fill();
  g.fillStyle=p.light;
  g.beginPath();
  g.ellipse(87,47,12,6,-.35,0,Math.PI*2);
  g.fill();
 }
 else if(kind==='hit'){
  g.fillStyle=p.dark;
  g.beginPath();
  for(let i=0;i<20;i++){const a=i*Math.PI/10,r=i%2===0?54:21;g.lineTo(64+Math.cos(a)*r,64+Math.sin(a)*r);}
  g.closePath();
  g.fill();
  g.fillStyle=p.top;
  g.beginPath();
  for(let i=0;i<20;i++){const a=i*Math.PI/10,r=i%2===0?45:16;g.lineTo(64+Math.cos(a)*r,64+Math.sin(a)*r);}
  g.closePath();
  g.fill();
  g.fillStyle=p.light;
  g.beginPath();
  g.arc(64,64,12,0,Math.PI*2);
  g.fill();
 }
 else{g.fillStyle=p.light;g.beginPath();g.moveTo(2,64);g.lineTo(117,48);g.lineTo(126,64);g.lineTo(117,80);g.closePath();g.fill();}
 return texture(c);
}
const effects=new Map<InkPalette,Partial<Record<InkEffectKind,T.Texture>>>();
/** Forget sprites drawn in a colour that has changed. */
export function refreshInkEffects(palette:InkPalette){
 for(const map of Object.values(effects.get(palette)??{}))map.dispose();
 effects.delete(palette);
}
export function inkEffectMap(palette:InkPalette,kind:InkEffectKind){
 let maps=effects.get(palette);
 if(!maps){maps={};effects.set(palette,maps);}
 return maps[kind]??=effectTexture(palette,kind);
}
export function inkEffect(enemy:boolean,kind:InkEffectKind,w:number,h:number=w,friendly:InkPalette=FRIENDLY_INK){
 const map=inkEffectMap(enemy?HOSTILE_INK:friendly,kind);
 const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
 return plane(w,h,styleInk(material));
}
export function droneArt(){const [c,g]=canv(160,128);
 g.lineWidth=6;g.strokeStyle='#182938';g.fillStyle='#574467';g.beginPath();g.ellipse(83,62,49,43,0,0,Math.PI*2);g.fill();g.stroke();
 g.fillStyle='#a576a2';g.beginPath();g.ellipse(83,42,40,20,0,0,Math.PI*2);g.fill();
 g.fillStyle='#242b3b';g.fillRect(34,52,89,36);g.strokeRect(34,52,89,36);
 g.fillStyle=HOSTILE_INK.top;
 g.fillRect(48,63,19,13);
 g.fillRect(88,63,19,13);
 g.fillStyle=HOSTILE_INK.light;
 g.fillRect(51,64,10,4);
 g.fillRect(91,64,10,4);
 g.fillStyle='#35465a';g.fillRect(4,56,39,23);g.strokeRect(4,56,39,23);g.fillStyle=HOSTILE_INK.body;g.fillRect(3,61,10,12);
 for(const x of [50,110]){
  g.fillStyle='#253648';
  g.beginPath();
  g.arc(x,104,14,0,Math.PI*2);
  g.fill();
  g.stroke();
  g.fillStyle='#c89161';
  g.beginPath();
  g.arc(x,104,5,0,Math.PI*2);
  g.fill();
 }
 g.fillStyle=HOSTILE_INK.top;g.fillRect(68,8,23,10);g.strokeRect(68,8,23,10);
 return new T.MeshBasicMaterial({map:texture(c),transparent:true,depthWrite:false,toneMapped:false});
}
