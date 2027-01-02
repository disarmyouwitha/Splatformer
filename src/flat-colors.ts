/** The Flat Color look: every model texture boiled down to its few main colors, like cut paper. Eyes and faces keep theirs. */
import * as T from 'three';

const most=6,widest=160;
/** Two colors closer than this count as one. Out of 441. */
const alike=46;
const keeps=/eye|face|lid|brow|emblem/i;

/** The main colors of an image, the most common first. Pixels that do not show are left out. */
function mainColors(pixels:Uint8ClampedArray){
 const bins=new Map<number,[number,number,number,number]>();
 for(let i=0;i<pixels.length;i+=4){
  if(pixels[i+3]<128)continue;
  const key=pixels[i]>>4<<8|pixels[i+1]>>4<<4|pixels[i+2]>>4,bin=bins.get(key)??[0,0,0,0];
  bin[0]+=pixels[i];bin[1]+=pixels[i+1];bin[2]+=pixels[i+2];bin[3]++;bins.set(key,bin);
 }
 const shades=[...bins.values()].map(([r,g,b,count])=>({rgb:[r/count,g/count,b/count],count})).sort((a,b)=>b.count-a.count);
 const away=(a:number[],b:number[])=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
 const colors:number[][]=[];
 // Each next one is common, and far from those already picked.
 while(colors.length<most){
  const gap=(rgb:number[])=>Math.min(...colors.map(color=>away(color,rgb)));
  const next=colors.length?shades.filter(({rgb})=>gap(rgb)>alike).sort((a,b)=>b.count*gap(b.rgb)-a.count*gap(a.rgb))[0]:shades[0];
  if(!next)break;
  colors.push(next.rgb);
 }
 // Then each settles in the middle of the shades closest to it.
 for(let round=0;round<4;round++){
  const sums=colors.map(()=>[0,0,0,0]);
  for(const {rgb,count} of shades){
   const sum=sums[colors.reduce((best,color,i)=>away(color,rgb)<away(colors[best],rgb)?i:best,0)];
   for(let k=0;k<3;k++)sum[k]+=rgb[k]*count;
   sum[3]+=count;
  }
  for(const [i,[r,g,b,count]] of sums.entries())if(count)colors[i]=[r/count,g/count,b/count];
 }
 return colors;
}
/** Paints an image with only its main colors. Specks take the color around them. */
export function flatten(pixels:Uint8ClampedArray,width:number,height:number){
 const colors=mainColors(pixels);
 if(!colors.length)return;
 let own=new Uint8Array(width*height);
 for(let i=0;i<own.length;i++){
  let best=Infinity;
  for(const [n,[r,g,b]] of colors.entries()){
   const far=(pixels[i*4]-r)**2+(pixels[i*4+1]-g)**2+(pixels[i*4+2]-b)**2;
   if(far<best){best=far;own[i]=n;}
  }
 }
 const votes=new Uint8Array(colors.length);
 for(let pass=0;pass<2;pass++){
  const next=own.slice();
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   // Inside one color there is nothing to smooth, and that is most of an image.
   const at=y*width+x,here=own[at];
   if(x&&y&&x<width-1&&y<height-1&&own[at-1]===here&&own[at+1]===here&&own[at-width]===here&&own[at+width]===here)continue;
   votes.fill(0);
   for(let v=Math.max(0,y-2);v<=Math.min(height-1,y+2);v++)for(let u=Math.max(0,x-2);u<=Math.min(width-1,x+2);u++)votes[own[v*width+u]]++;
   let common=here;
   for(let n=0;n<votes.length;n++)if(votes[n]>votes[common])common=n;
   next[at]=common;
  }
  own=next;
 }
 for(let i=0;i<own.length;i++)for(let k=0;k<3;k++)pixels[i*4+k]=colors[own[i]][k];
}

const made=new WeakMap<T.Texture,T.Texture>();
function flatTexture(texture:T.Texture){
 const known=made.get(texture);
 if(known)return known;
 const image=texture.image as {width:number;height:number;data?:ArrayLike<number>}|undefined;
 if(!image?.width)return texture;
 const {data:raw}=image;
 // Something the game draws itself, such as the grain of a crate, comes as plain numbers.
 if(raw&&raw.length!==image.width*image.height*4)return texture;
 const scale=raw?1:Math.min(1,widest/Math.max(image.width,image.height)),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
 const pen=canvas.getContext('2d',{willReadFrequently:true})!;
 if(raw)pen.putImageData(new ImageData(Uint8ClampedArray.from(raw),canvas.width,canvas.height),0,0);
 else pen.drawImage(image as unknown as CanvasImageSource,0,0,canvas.width,canvas.height);
 const data=pen.getImageData(0,0,canvas.width,canvas.height);
 flatten(data.data,canvas.width,canvas.height);
 pen.putImageData(data,0,0);
 const flat=texture.clone();
 flat.source=new T.Source(raw?{data:new Uint8Array(data.data),width:canvas.width,height:canvas.height}:canvas);
 flat.needsUpdate=true;
 made.set(texture,flat);
 return flat;
}
type Mapped=T.Material&{map:T.Texture|null};
/** Switches the textures of a set of materials between their own and the flat ones. */
export class FlatColors{
 private on=false;
 private readonly own=new Map<Mapped,T.Texture>();
 add(material:Mapped){
  if(!material.map||keeps.test(material.name)||this.own.has(material))return;
  this.own.set(material,material.map);
  if(this.on)material.map=flatTexture(material.map);
 }
 set(on:boolean){
  if(on===this.on)return;
  this.on=on;
  for(const [material,texture] of this.own)material.map=on?flatTexture(texture):texture;
 }
}
