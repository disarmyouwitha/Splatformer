import {FRIENDLY_INK,HOSTILE_INK,SALMON_INK,SALMON_INK_OWNER,type InkPalette} from './ink-palette';
import * as T from 'three';
import {texture,basic} from './art';
import type {Block,Face} from './physics';
const seed=(i:number)=>{const v=Math.sin(i*931.773+27)*43758.54;return v-Math.floor(v)};
const canv=(w:number,h:number)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')!] as const};
const loader=new T.TextureLoader();
const path='/chamber/';
const mat=(map:T.Texture)=>new T.MeshBasicMaterial({map,toneMapped:false});
const flat=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false});
function plane(w:number,h:number,m:T.Material,x=0,y=0,z=0){const o=new T.Mesh(new T.PlaneGeometry(w,h),m);o.position.set(x,y,z);return o;}
function loadTex(url:string){const tex=loader.load(url);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;}
/** Continuous side-view illustrated backdrop, with mirrored repeat to avoid hard artwork seams. */
export class ChamberBackdrop{
 root=new T.Group();private far=new T.Group();private close=new T.Group();private width=40;private height=26.67;
 constructor(){
  this.root.add(this.far,this.close);
  const bg=loadTex(path+'warehouse.webp');const bgMat=mat(bg);
  for(let i=-3;i<=5;i++){const p=plane(this.width,this.height,bgMat,i*this.width,2,-18);p.scale.x=i%2===0?1:-1;this.far.add(p);}
  // Separate, darker foreground gantries provide a second parallax layer.
  const [c,g]=canv(512,1024);
  g.fillStyle='#162e3b';g.fillRect(32,0,60,1024);g.fillStyle='#305166';g.fillRect(42,0,12,1024);
  g.fillStyle='#0c202f';g.fillRect(86,0,8,1024);g.fillRect(0,40,512,40);
  g.fillStyle='#567688';g.fillRect(0,40,512,6);
  g.strokeStyle='#182c3a';g.lineWidth=18;for(let y=105;y<1024;y+=240){g.beginPath();g.moveTo(34,y);g.lineTo(100,y+56);g.stroke();}
  for(let y=0;y<1024;y+=76){g.fillStyle='#93a5a3';g.fillRect(70,y+10,5,5);}
  g.fillStyle='#e2be6f';g.fillRect(8,102,32,9);g.fillRect(8,132,32,9);
  const m=new T.MeshBasicMaterial({map:texture(c),transparent:true,depthWrite:false,opacity:.69,toneMapped:false});
  for(let i=-3;i<14;i++)this.close.add(plane(9,19,m,i*11,5,-8));
 }
 update(cx:number,cy:number){this.far.position.set(cx*.56,cy*.81,0);this.close.position.set(cx*.24,cy*.42,0);}
}
let tiles:HTMLImageElement|null=null;
const pending=new Set<()=>void>();
const image=new Image();image.onload=()=>{tiles=image;for(const fn of pending)fn();pending.clear()};image.src=path+'panels.webp';
const palette=['#1b4651','#c8ba9b','#52405c','#233438'];
function hashNoise(g:CanvasRenderingContext2D,W:number,H:number,index:number){
 for(let i=0;i<Math.min(600,W*H/1300);i++){g.globalAlpha=.05+seed(i+100)*.08;g.fillStyle=i%2?'#f3ebc7':'#071d27';g.fillRect(seed(i+index*37)*W,seed(i+19)*H,seed(i+90)*18+1,seed(i+55)*5+1);}
 g.globalAlpha=1;
}
export function chamberPanel(index:number,w:number,h:number,sealed=false){
 const W=Math.max(64,Math.min(2048,Math.round(w*100))),H=Math.max(64,Math.min(2048,Math.round(h*100)));
 const [c,g]=canv(W,H),t=texture(c);t.anisotropy=4;
 const draw=()=>{
  const sx=W/w,sy=H/h;
  if(sealed){
   // Match the editor's diagonal bands so a dry panel reads differently from bare concrete.
   const sheen=g.createLinearGradient(0,0,W,0);
   sheen.addColorStop(0,'#142834');sheen.addColorStop(.5,'#364956');sheen.addColorStop(1,'#192c3a');
   g.fillStyle=sheen;g.fillRect(0,0,W,H);
   g.strokeStyle='#d2aa5e';g.lineWidth=Math.max(5,sx*.07);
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
  if(tiles){
   const iw=tiles.width/2,ih=tiles.height/2,ix=(index%2)*iw,iy=(Math.floor(index/2)%2)*ih;
   const tileW=3.7*sx,tileH=3.15*sy;
   for(let y=0;y<H;y+=tileH)for(let x=0;x<W;x+=tileW){g.drawImage(tiles,ix+3,iy+3,iw-6,ih-6,x,y,tileW,tileH);}
   g.fillStyle='rgba(10,25,37,.18)';g.fillRect(0,0,W,H);
  }
  hashNoise(g,W,H,index);
  // Recessed structural edge, luminous top lip, deliberate industrial panel joins.
  const edge=Math.max(3,.045*sy);g.fillStyle='#102836';g.fillRect(0,0,W,edge*3);g.fillRect(0,H-edge*2,W,edge*2);
  g.fillStyle='#dbc69c';g.fillRect(0,edge*3,W,edge);g.fillStyle='#465b5c';g.fillRect(0,edge*4,W,edge);
  g.strokeStyle='#0b2631';g.lineWidth=Math.max(2,edge);g.strokeRect(edge/2,edge/2,W-edge,H-edge);
  for(let x=0;x<W;x+=Math.max(40,sx*2.5)){g.fillStyle='#152c36';g.fillRect(x,edge*5,3,H-edge*7);g.fillStyle='#acb0a2';g.fillRect(x+4,edge*7,4,4);g.fillRect(x+4,H-edge*4,4,4);}
  const strip=Math.min(H*.13,sy*.18);g.fillStyle='#1b2936';g.fillRect(0,H-strip,W,strip);
  g.save();g.beginPath();g.rect(0,H-strip,W,strip);g.clip();g.strokeStyle='#e4b95b';g.lineWidth=Math.max(4,strip*.56);for(let x=-20;x<W;x+=Math.max(16,strip*2.3)){g.beginPath();g.moveTo(x,H);g.lineTo(x+strip,H-strip);g.stroke();}g.restore();
  t.needsUpdate=true;
 };
 draw();if(!tiles&&!sealed)pending.add(draw);
 return mat(t);
}

/** Only physical paint runs are illustrated. No cosmetic decals can falsely imply climbable ink. */
export function paintedFace(b:Block,cell:number,friendly:InkPalette,glow={value:0}){
 const W=Math.max(64,Math.min(2048,Math.ceil(b.w*104))),H=Math.max(64,Math.min(2048,Math.ceil(b.h*104)));
 const [c,g]=canv(W,H),sx=W/b.w,sy=H/b.h;
 const faces:Face[]=['top','bottom','left','right'];
 for(const f of faces){const a=b.ink[f];let i=0;while(i<a.length){const owner=a[i];if(!owner){i++;continue;}let j=i+1;while(j<a.length&&a[j]===owner)j++;
   const color=owner===1?friendly:owner===SALMON_INK_OWNER?SALMON_INK:HOSTILE_INK;const horizontal=f==='top'||f==='bottom';const len=Math.min(j*cell,horizontal?b.w:b.h)-i*cell;
   g.save();
   if(f==='top'){g.translate(i*cell*sx,0);g.scale(sx,sy);}
   if(f==='bottom'){g.translate(i*cell*sx,H);g.scale(sx,-sy);}
   if(f==='left'){g.translate(0,H-i*cell*sy);g.rotate(-Math.PI/2);g.scale(sy,sx);}
   if(f==='right'){g.translate(W,H-i*cell*sy);g.rotate(-Math.PI/2);g.scale(sy,-sx);}
   // A liquid silhouette with asymmetric drips and bright highlights.
   g.beginPath();g.moveTo(0,0);g.lineTo(len,0);
   for(let k=j;k>=i;k--){const x=Math.min(len,(k-i)*cell),d=.11+seed(k+17+b.x*31)*.19;g.quadraticCurveTo(x+cell*.14,d+.13,x,d);if(k>i)g.quadraticCurveTo(Math.max(0,x-cell*.6),.10,Math.max(0,x-cell*.8),.17);}
   g.lineTo(0,0);g.closePath();g.fillStyle=color.dark;g.fill();
   g.save();g.clip();const grad=g.createLinearGradient(0,0,0,.37);grad.addColorStop(0,color.top);grad.addColorStop(.48,color.body);grad.addColorStop(1,color.dark);g.fillStyle=grad;g.fillRect(0,0,len,.42);g.strokeStyle=color.light;g.lineWidth=.025;g.globalAlpha=.85;for(let k=i;k<j;k++){if(seed(k+31)>.35){g.beginPath();g.moveTo((k-i)*cell+.035,.04);g.lineTo(Math.min(len,(k-i)*cell+.23),.035+seed(k)*.03);g.stroke();}}g.restore();
   g.restore();i=j;
 }}
 const material=new T.MeshBasicMaterial({map:texture(c),transparent:true,depthWrite:false,toneMapped:false});
 // Only orange paint in the mixed ownership texture gets the extra shine.
 material.onBeforeCompile=shader=>{
  shader.uniforms.inkGlow=glow;
  shader.fragmentShader='uniform float inkGlow;\n'+shader.fragmentShader.replace(
   '#include <map_fragment>',`#include <map_fragment>
   float friendlyMask=smoothstep(.01,.1,diffuseColor.r-diffuseColor.b);
   diffuseColor.rgb+=vec3(.23,.085,.015)*friendlyMask*inkGlow;`
  );
 };
 return material;
}
type InkEffectKind='drop'|'hit'|'speed';
function effectTexture(p:InkPalette,kind:InkEffectKind){
 const [c,g]=canv(128,128);
 if(kind==='drop'){g.fillStyle=p.dark;g.beginPath();g.moveTo(8,64);g.bezierCurveTo(28,20,105,18,115,64);g.bezierCurveTo(102,112,28,106,8,64);g.fill();g.fillStyle=p.top;g.beginPath();g.ellipse(77,60,34,27,0,0,Math.PI*2);g.fill();g.fillStyle=p.light;g.beginPath();g.ellipse(87,47,12,6,-.35,0,Math.PI*2);g.fill();}
 else if(kind==='hit'){g.fillStyle=p.dark;g.beginPath();for(let i=0;i<20;i++){const a=i*Math.PI/10,r=i%2===0?54:21;g.lineTo(64+Math.cos(a)*r,64+Math.sin(a)*r);}g.closePath();g.fill();g.fillStyle=p.top;g.beginPath();for(let i=0;i<20;i++){const a=i*Math.PI/10,r=i%2===0?45:16;g.lineTo(64+Math.cos(a)*r,64+Math.sin(a)*r);}g.closePath();g.fill();g.fillStyle=p.light;g.beginPath();g.arc(64,64,12,0,Math.PI*2);g.fill();}
 else{g.fillStyle=p.light;g.beginPath();g.moveTo(2,64);g.lineTo(117,48);g.lineTo(126,64);g.lineTo(117,80);g.closePath();g.fill();}
 return texture(c);
}
const effects=new Map<InkPalette,Partial<Record<InkEffectKind,T.Texture>>>();
export function inkEffectMap(palette:InkPalette,kind:InkEffectKind){
 let maps=effects.get(palette);
 if(!maps){maps={};effects.set(palette,maps);}
 return maps[kind]??=effectTexture(palette,kind);
}
export function inkEffect(enemy:boolean,kind:InkEffectKind,w:number,h:number=w,friendly:InkPalette=FRIENDLY_INK){
 const map=inkEffectMap(enemy?HOSTILE_INK:friendly,kind);
 const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
 return plane(w,h,material);
}
export function droneArt(){const [c,g]=canv(160,128);
 g.lineWidth=6;g.strokeStyle='#182938';g.fillStyle='#574467';g.beginPath();g.ellipse(83,62,49,43,0,0,Math.PI*2);g.fill();g.stroke();
 g.fillStyle='#a576a2';g.beginPath();g.ellipse(83,42,40,20,0,0,Math.PI*2);g.fill();
 g.fillStyle='#242b3b';g.fillRect(34,52,89,36);g.strokeRect(34,52,89,36);
 g.fillStyle=HOSTILE_INK.top;g.fillRect(48,63,19,13);g.fillRect(88,63,19,13);g.fillStyle=HOSTILE_INK.light;g.fillRect(51,64,10,4);g.fillRect(91,64,10,4);
 g.fillStyle='#35465a';g.fillRect(4,56,39,23);g.strokeRect(4,56,39,23);g.fillStyle=HOSTILE_INK.body;g.fillRect(3,61,10,12);
 for(const x of [50,110]){g.fillStyle='#253648';g.beginPath();g.arc(x,104,14,0,Math.PI*2);g.fill();g.stroke();g.fillStyle='#c89161';g.beginPath();g.arc(x,104,5,0,Math.PI*2);g.fill();}
 g.fillStyle=HOSTILE_INK.top;g.fillRect(68,8,23,10);g.strokeRect(68,8,23,10);
 return new T.MeshBasicMaterial({map:texture(c),transparent:true,depthWrite:false,toneMapped:false});
}
