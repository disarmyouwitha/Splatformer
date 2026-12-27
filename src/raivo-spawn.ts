import {FRIENDLY_INK,type InkPalette} from './ink-palette';

// Browser adaptation of Cute Spawn Animation by Raivo. The original 2.8s
// burst starts immediately on death.
const sprites = ['point','shockwave','twinkle-blurred','fire3'] as const;
type Sprite = typeof sprites[number] | 'squid';

// The reference has an opaque white background. Key only the exterior of
// the silhouette so the white eyes and their dark rims stay intact.
function squidTile(image: HTMLImageElement, palette: InkPalette) {
  const channels=(color:string)=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
  const top=channels(palette.top), low=channels(palette.dark);
  const tile = document.createElement('canvas');
  tile.width = image.naturalWidth;
  tile.height = image.naturalHeight;
  const ctx = tile.getContext('2d')!;
  ctx.drawImage(image,0,0);
  const pixels = ctx.getImageData(0,0,tile.width,tile.height);
  const data = pixels.data;
  const queue: number[] = [];
  const visit = (i:number) => {
    if (data[i+3] && data[i]>235 && data[i+1]>225 && data[i+2]>235) {
      data[i+3]=0;
      queue.push(i);
    }
  };
  const stride=tile.width*4;
  for(let x=0;x<stride;x+=4){
    visit(x);
    visit(data.length-stride+x);
  }
  for(let y=0;y<data.length;y+=stride){
    visit(y);
    visit(y+stride-4);
  }
  for (let n=0;n<queue.length;n++) {
    const i=queue[n];
    if (i%stride!==0) visit(i-4);
    if (i%stride!==stride-4) visit(i+4);
    if (i>=stride) visit(i-stride);
    if (i+stride<data.length) visit(i+stride);
  }
  // Recolor the purple fill and mask while preserving the white eyes.
  for(let i=0;i<data.length;i+=4){
    if(!data[i+3]||data[i+2]<=data[i+1])continue;
    const shade=Math.min(1,(data[i+2]-data[i+1])/150);
    const dark=Math.min(1,Math.max(0,(174-data[i])/86));
    for(let c=0;c<3;c++)data[i+c]+=(top[c]+(low[c]-top[c])*dark-data[i+c])*shade;
  }
  ctx.putImageData(pixels,0,0);
  return tile;
}

export class RaivoSpawn {
  private layer = document.createElement('canvas');
  private ctx = this.layer.getContext('2d')!;
  private images = new Map<string,HTMLCanvasElement>();
  private sources = new Map<Sprite,HTMLImageElement>();
  private palette: InkPalette = {...FRIENDLY_INK};
  private age = Infinity;
  private x = 0;
  private y = 0;

  constructor(view: HTMLCanvasElement) {
    this.layer.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    view.after(this.layer);
    const squid = new Image();
    squid.onload = () => this.load('squid',squid);
    squid.src = '/raivo-spawn/squid.png';
    for (const name of sprites) {
      const img = new Image();
      img.onload = () => this.load(name,img);
      img.src = '/raivo-spawn/'+name+'.png';
    }
  }

  private load(name: Sprite, img: HTMLImageElement) {
    this.sources.set(name,img);
    this.tile(name,img);
  }

  // Tiles are keyed by the role of their colour, so new ink replaces the old ones.
  private tile(name: Sprite, img: HTMLImageElement) {
    if (name==='squid') {
      this.images.set('squidink',squidTile(img,this.palette));
      return;
    }
    for (const [role,color] of [['ink',this.palette.top],['cream',this.palette.light],['#fffaf1','#fffaf1'],['#ffdc65','#ffdc65']]) {
      const tile = document.createElement('canvas');
      tile.width = img.width;
      tile.height = img.height;
      const ctx = tile.getContext('2d')!;
      ctx.drawImage(img,0,0);
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = color;
      ctx.fillRect(0,0,tile.width,tile.height);
      this.images.set(name+role,tile);
    }
  }

  recolor(palette: InkPalette) {
    if (palette.top===this.palette.top) return;
    this.palette = {...palette};
    for (const [name,img] of this.sources) this.tile(name,img);
  }

  get playing() {
    return this.age <= 1.49;
  }

  stop() {
    this.age = Infinity;
    this.ctx.clearRect(0,0,this.layer.width,this.layer.height);
  }

  play(x:number,y:number) {
    this.x = x;
    this.y = y;
    this.age = 0;
  }

  update(dt:number, cameraX:number, cameraY:number, viewHeight:number) {
    if (!this.playing) return;
    const ctx = this.ctx;
    const layer = this.layer;
    const width = layer.clientWidth, height = layer.clientHeight;
    if (layer.width !== width || layer.height !== height) {
      layer.width = width;
      layer.height = height;
    }
    ctx.clearRect(0,0,width,height);
    this.age += dt;
    if (!this.playing) return;
    const unit = height/viewHeight;
    ctx.save();
    ctx.translate(width/2+(this.x-cameraX)*unit,height/2+(cameraY-this.y)*unit);
    ctx.scale(unit,unit);
    const orange = 'ink', cream = 'cream', white = '#fffaf1', gold = '#ffdc65';
    const draw = (name:Sprite,color:string,x:number,y:number,size:number,alpha:number,angle=0,aspect=1) => {
      const tile = this.images.get(name+color);
      if (!tile || alpha<=0 || size<=0) return;
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(angle);
      ctx.globalAlpha = Math.min(alpha,1);
      ctx.drawImage(tile,-size/2,-size*aspect/2,size,size*aspect);
      ctx.restore();
    };
    const t = this.age;
    ctx.globalCompositeOperation = 'lighter';
    const wave = 1-Math.exp(-5*t);
    draw('shockwave',orange,0,-.06,1+7*wave,1-1.4*t,0,.22);
    draw('shockwave',cream,0,-1,1+5*wave,.8-1.9*t);
    draw('fire3',orange,0,-.8,2+3*wave,.75-1.1*t,t);
    for (let i=0;i<36;i++) {
      const a = i*2.4;
      const r = (1.6+i%7*.32)*wave;
      draw('point',i%3?cream:gold,r*Math.cos(a),-1+r*Math.sin(a)-t*.7,.12,1-t);
      if (i%3===0) draw('twinkle-blurred',white,r*Math.cos(a),-1+r*Math.sin(a),.86*Math.abs(Math.sin(7*t+i)),1-t);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let i=0;i<14;i++) {
      const a = i*2.4;
      const r = (.95+i%5*.32)*(1-Math.exp(-3*t));
      const x = r*Math.cos(a), y = -1.1+r*Math.sin(a)-t*1.25;
      const size = (.48+i%4*.12)*Math.min(1,t*9);
      const fade = Math.min(1,(1.48-t)*2);
      const tilt = Math.cos(a)*.55+Math.sin(t*5+i)*.22;
      draw('squid',orange,x,y,size,fade,tilt);
    }
    // Keep the central flash visible as the squids separate.
    ctx.globalCompositeOperation = 'lighter';
    draw('twinkle-blurred',white,0,-1.1,1.9+wave,1-t*3.5);
    ctx.restore();
  }
}
