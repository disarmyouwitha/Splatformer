import * as T from 'three';
import {cube} from './actors';
export const basic=(c:number)=>new T.MeshBasicMaterial({color:c});
const seed=(i:number)=>{const v=Math.sin(i*931.773+27)*43758.54;return v-Math.floor(v)};
export function texture(canvas:HTMLCanvasElement){const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;}
function newCanvas(w:number,h:number){const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')!] as const;}
function splat(c:CanvasRenderingContext2D,x:number,y:number,r:number,color:string,n:number){
 c.save();c.translate(x,y);c.rotate(seed(n)*2);c.fillStyle=color;c.beginPath();for(let i=0;i<30;i++){const a=i*Math.PI/15,d=r*(.55+seed(i+n)*.7);c.lineTo(Math.cos(a)*d,Math.sin(a)*d);}c.closePath();c.fill();
 for(let i=0;i<9;i++){const a=seed(i+n+50)*Math.PI*2,d=r*(1.1+seed(i+n+70)*.7);c.beginPath();c.ellipse(Math.cos(a)*d,Math.sin(a)*d,r*(.03+seed(i+n)*.11),r*.07,a,0,Math.PI*2);c.fill();}
 c.restore();
}
const panelColors=['#343447','#d9d6bd','#4d3d65','#273e51'];
export function panelMaterial(index:number,w:number,h:number){const [c,g]=newCanvas(Math.min(1536,Math.max(256,Math.round(w*100))),Math.min(1800,Math.max(256,Math.round(h*100))));const W=c.width,H=c.height;
 g.fillStyle=panelColors[index%panelColors.length];g.fillRect(0,0,W,H);
 // Screenprinted metal / concrete facade, inset panels, rivets and scuffed decals.
 const light=index%4===1;g.strokeStyle=light?'#a7a88b':'#73758b';g.lineWidth=2;
 const spacing=Math.max(65,W/Math.ceil(w/2.5));
 for(let x=0;x<W;x+=spacing){g.strokeRect(x+5,7,spacing-10,H-14);g.fillStyle=light?'#8b8b7a':'#a7a2aa';for(const yy of [15,H-15])for(const xx of [x+13,x+spacing-13]){g.beginPath();g.arc(xx,yy,3,0,Math.PI*2);g.fill();}}
 for(let i=0;i<120;i++){g.globalAlpha=.11;g.fillStyle=seed(i+index)>.5?'#fff':'#0a0a20';g.fillRect(seed(i+60)*W,seed(i+20)*H,3+seed(i+99)*16,2+seed(i+1)*4);}g.globalAlpha=1;
 const labels=['F L U X','WALL BAY','NO STATIC','COLOR LAB','SPEED ZONE','SURGE BAY','WET FLOOR','EXIT','BOUNCE LAB'];
 const size=Math.min(H*.39,W*.125,92);g.save();g.translate(W*.51,H*.51);g.rotate(-.06);g.fillStyle=light?'#29273c':'#f5e7c7';g.font='italic 1000 '+size+'px Arial Black, Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(labels[index%labels.length],0,0);g.restore();
 if(h>4){for(let j=0;j<Math.ceil(H/250);j++){const y=j*240+85;splat(g,W*.19,y,Math.min(55,W*.17),j%2?'#fe558c':'#93e7cb',index*20+j);}}
 else {splat(g,W*.15,H*.48,Math.min(55,H*.24),'#f96c9b',index+8);splat(g,W*.87,H*.45,Math.min(65,H*.37),'#a4da42',index+28);}
 g.fillStyle='#f8d35d';g.fillRect(0,0,W,8);g.fillRect(0,H-8,W,8);g.strokeStyle='#2f243b';g.lineWidth=8;for(let x=-20;x<W;x+=30){g.beginPath();g.moveTo(x,0);g.lineTo(x+13,12);g.stroke();}
 return new T.MeshBasicMaterial({map:texture(c)});
}
export function backdrop(root:T.Group){
 const sky=basic(0xc78dba),far=basic(0x9b709e),near=basic(0x765b86),grid=basic(0x615272),window=basic(0xf2bca6),beam=basic(0x49364f),yellow=basic(0xf5ba4c),pink=basic(0xf96f9b),teal=basic(0x71d5ca);
 // Repeating skyline visible through industrial warehouse glazing.
 root.add(cube(sky,48,12,-21,160,50,.2));
 for(let i=0;i<33;i++){const x=i*5-26,h=3+seed(i)*13;root.add(cube(i%3?far:near,x,h/2-1,-19,3+seed(i+1)*2,h,1));if(i%2===0)root.add(cube(window,x,h-2,-18.45,1.2,.17,.05));}
 for(let i=0;i<16;i++){const x=i*10-23;root.add(cube(grid,x,8,-13,.42,34,.3),cube(grid,x+5,8,-13,.13,34,.2));}
 for(let y=-4;y<30;y+=5)root.add(cube(grid,48,y,-13,158,.16,.24));
 for(let i=0;i<15;i++){const x=i*10-16;root.add(cube(beam,x,11,-8,.63,33,.55),cube(yellow,x,22,-8,8,.2,.6),cube(teal,x+1.8,5,-10,2.8,.22,.3));}
 // Overhead utility conduits, colored strips, and stylized bunting.
 root.add(cube(beam,48,19,-8,145,.36,.7),cube(pink,48,18.3,-8,145,.16,.24),cube(yellow,48,16,-10,145,.13,.24));
 const [poster,g]=newCanvas(512,256);g.fillStyle='#4b3455';g.fillRect(0,0,512,256);splat(g,125,128,97,'#ed6c97',6);splat(g,370,110,110,'#a7dd5d',18);g.fillStyle='#fff4dd';g.font='italic 900 67px Arial';g.textAlign='center';g.strokeStyle='#2e263e';g.lineWidth=12;g.strokeText('MAKE A',256,112);g.fillText('MAKE A',256,112);g.strokeText('MESS!',256,184);g.fillText('MESS!',256,184);const mat=new T.MeshBasicMaterial({map:texture(poster)});
 for(const [x,y] of [[6,6],[39,12],[73,16]]){const p=new T.Mesh(new T.PlaneGeometry(6,3),mat);p.position.set(x,y,-7.57);p.rotation.z=-.05;root.add(p);}
}
export function inkFrontMaterial(b:{w:number,h:number,ink:Record<string,number[]>},cell:number){
 const [c,g]=newCanvas(Math.max(64,Math.ceil(b.w*80)),Math.min(2048,Math.max(64,Math.ceil(b.h*80))));const W=c.width,H=c.height;const sx=W/b.w,sy=H/b.h;
 const col=['','#13d9b8','#ff904c'];
 for(const f of ['top','bottom','left','right'] as const){const a=b.ink[f];g.lineJoin='round';for(let i=0;i<a.length;i++){if(!a[i])continue;const k=i*cell,depth=.1+seed(i+30)*.31;
 const x=f==='left'?0:f==='right'?W:(k+cell/2)*sx;
 const y=f==='top'?0:f==='bottom'?H:H-(k+cell/2)*sy;
 g.fillStyle=col[a[i]];
 if(f==='top'||f==='bottom'){const yy=f==='top'?0:H-depth*sy;g.fillRect(k*sx,yy,cell*sx+1,depth*sy);g.beginPath();g.ellipse(x,f==='top'?depth*sy:yy,cell*sx*.49,.10*sy,0,0,Math.PI*2);g.fill();}
 else{const xx=f==='left'?0:W-depth*sx;g.fillRect(xx,y-cell*sy/2,depth*sx,cell*sy+1);g.beginPath();g.ellipse(f==='left'?depth*sx:xx,y,.11*sx,cell*sy*.49,0,0,Math.PI*2);g.fill();}
 }}
 return new T.MeshBasicMaterial({map:texture(c),transparent:true,depthWrite:false});
}
