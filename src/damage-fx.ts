import {FRIENDLY_INK,HOSTILE_INK,type InkPalette} from './ink-palette';
/** Organic, edge-anchored hostile ink that thickens as the player's health falls. */
export class DamageVeil {
 private ctx:CanvasRenderingContext2D;
 private amount=0;
 private flash=0;
 private palette:InkPalette=HOSTILE_INK;
 private width=0;
 private height=0;
 constructor(private canvas:HTMLCanvasElement){
  this.ctx=canvas.getContext('2d')!;
 }
 setPalette(palette:InkPalette){this.palette=palette;}
 hit(palette:InkPalette=HOSTILE_INK){this.setPalette(palette);this.flash=1;}
 reset(){this.amount=0;this.flash=0;this.palette=HOSTILE_INK;this.ctx.clearRect(0,0,this.width,this.height);}
 resize(width:number,height:number){
  const dpr=Math.min(devicePixelRatio||1,1.5);
  this.width=width;this.height=height;
  this.canvas.width=Math.ceil(width*dpr);this.canvas.height=Math.ceil(height*dpr);
  this.ctx.setTransform(dpr,0,0,dpr,0,0);
 }
 update(health:number,dt:number){
  if(health>=100){
   this.reset();
   return;
  }
  const ink=health<=0?FRIENDLY_INK:this.palette;
  // Keep the corners light through surface damage, then thicken for deeper hits.
  const target=health>=70 ? .15+(100-health)*.005 : Math.min(1,.30+(70-health)*.014);
  this.amount+=(target-this.amount)*(1-Math.exp(-dt*9));
  this.flash=Math.max(0,this.flash-dt*2.8);
  const amount=Math.min(1,this.amount+this.flash*.22),ctx=this.ctx,w=this.width,h=this.height;
  ctx.clearRect(0,0,w,h);
  if(amount<.006)return;
  const centerX=w*.5,centerY=h*.48;
  // A smooth irregular hole leaves the combat action visible in the middle.
  const points: [number,number][]=[];
  const rx=w*(.62-.27*amount),ry=h*(.62-.26*amount);
  for(let i=0;i<96;i++){
   const a=i*Math.PI*2/96;
   const ripple=1+(.065+.08*amount)*Math.sin(a*7+.5)+.058*Math.cos(a*13-1.1)+.05*Math.sin(a*23)+.023*Math.cos(a*37+.4);
   points.push([centerX+Math.cos(a)*rx*ripple,centerY+Math.sin(a)*ry*ripple]);
  }
  const edge=new Path2D();
  const last=points.at(-1)!,first=points[0];
  edge.moveTo((last[0]+first[0])/2,(last[1]+first[1])/2);
  for(let i=0;i<points.length;i++){
   const p=points[i],q=points[(i+1)%points.length];
   edge.quadraticCurveTo(p[0],p[1],(p[0]+q[0])/2,(p[1]+q[1])/2);
  }
  edge.closePath();
  const veil=new Path2D();veil.rect(-2,-2,w+4,h+4);veil.addPath(edge);
  const color=ctx.createRadialGradient(centerX,centerY,h*.22,centerX,centerY,Math.max(w,h)*.63);
  color.addColorStop(0,ink.dark);color.addColorStop(.48,ink.body);color.addColorStop(1,ink.top);
  ctx.globalAlpha=Math.min(.97,amount*1.03);
  ctx.fillStyle=color;ctx.fill(veil,'evenodd');
  ctx.strokeStyle=ink.dark;ctx.lineWidth=2+amount*9;ctx.lineJoin='round';ctx.stroke(edge);
  // Lobed splats and little satellite droplets break up the inner edge.
  ctx.fillStyle=ink.body;ctx.strokeStyle=ink.dark;ctx.lineWidth=1.5+amount*2;
  const unit=Math.min(w,h)/720;
  for(let i=0;i<21;i++){
   const a=i*2.399963+.45,side=.88+.12*Math.sin(i*7.1);
   const x=centerX+Math.cos(a)*rx*side,y=centerY+Math.sin(a)*ry*side;
   const size=(4+((i*17)%13)+(i%4===0?14:0))*amount*unit;
   ctx.globalAlpha=amount*(.58+(i%4)*.12);
   ctx.beginPath();
   for(let j=0;j<24;j++){
    const angle=j*Math.PI/12,lobe=1+.24*Math.sin(angle*5+i)+.13*Math.cos(angle*3-i);
    const px=x+Math.cos(angle)*size*lobe*1.35,py=y+Math.sin(angle)*size*lobe;
    if(j===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
   }
   ctx.closePath();ctx.fill();ctx.stroke();
  }
  ctx.globalAlpha=1;
 }
}
