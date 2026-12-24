// Browser adaptation of Cute Spawn Animation by Raivo. The original 2.8s
// charge is compressed so the burst can play without locking movement.
const sprites = ['heart','point','shockwave','droplet','twinkle-blurred','fire3'] as const;
type Sprite = typeof sprites[number];

export class RaivoSpawn {
  private layer = document.createElement('canvas');
  private ctx = this.layer.getContext('2d')!;
  private images = new Map<string,HTMLCanvasElement>();
  private age = Infinity;
  private x = 0;
  private y = 0;

  constructor(view: HTMLCanvasElement) {
    this.layer.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    view.after(this.layer);
    for (const name of sprites) {
      const img = new Image();
      img.onload = () => {
        for (const color of ['#ff26ac','#ff99e5','#fff4fa','#ffdc65']) {
          const tile = document.createElement('canvas');
          tile.width = img.width;
          tile.height = img.height;
          const ctx = tile.getContext('2d')!;
          ctx.drawImage(img,0,0);
          ctx.globalCompositeOperation = 'source-atop';
          ctx.fillStyle = color;
          ctx.fillRect(0,0,tile.width,tile.height);
          this.images.set(name+color,tile);
        }
      };
      img.src = '/raivo-spawn/'+name+'.png';
    }
  }

  play(x:number,y:number) {
    this.x = x;
    this.y = y;
    this.age = 0;
  }

  update(dt:number, cameraX:number, cameraY:number, viewHeight:number) {
    if (this.age > 1.85) return;
    const ctx = this.ctx;
    const layer = this.layer;
    const width = layer.clientWidth, height = layer.clientHeight;
    if (layer.width !== width || layer.height !== height) {
      layer.width = width;
      layer.height = height;
    }
    ctx.clearRect(0,0,width,height);
    this.age += dt;
    if (this.age > 1.85) return;
    const unit = height/viewHeight;
    ctx.save();
    ctx.translate(width/2+(this.x-cameraX)*unit,height/2+(cameraY-this.y)*unit);
    ctx.scale(unit,unit);
    const pink = '#ff26ac', rose = '#ff99e5', white = '#fff4fa', gold = '#ffdc65';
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
    const t = this.age-.36;
    ctx.globalCompositeOperation = 'lighter';
    if (t<0) {
      const charge = this.age/.36;
      for (let i=0;i<12;i++) {
        const a = i*Math.PI/6+charge*2;
        const r = 2.4-2*charge;
        draw('droplet',i%2?rose:white,r*Math.cos(a),-1+r*Math.sin(a),.95,charge,a+Math.PI,.14);
      }
      draw('heart',pink,0,-1.1,charge*1.65,charge);
      draw('twinkle-blurred',white,0,-1.1,charge*2.6,charge);
    } else {
      const wave = 1-Math.exp(-5*t);
      draw('shockwave',pink,0,-.06,1+7*wave,1-1.4*t,0,.22);
      draw('shockwave',rose,0,-1,1+5*wave,.8-1.9*t);
      draw('fire3',pink,0,-.8,2+3*wave,.75-1.1*t,t);
      for (let i=0;i<36;i++) {
        const a = i*2.4;
        const r = (1.6+i%7*.32)*wave;
        draw('point',i%3?rose:gold,r*Math.cos(a),-1+r*Math.sin(a)-t*.7,.12,1-t);
        if (i%3===0) draw('twinkle-blurred',white,r*Math.cos(a),-1+r*Math.sin(a),.86*Math.abs(Math.sin(7*t+i)),1-t);
      }
      ctx.globalCompositeOperation = 'source-over';
      for (let i=0;i<14;i++) {
        const a = i*2.4;
        const r = (.95+i%5*.32)*(1-Math.exp(-3*t));
        const x = r*Math.cos(a), y = -1.1+r*Math.sin(a)-t*1.25;
        const size = (.39+i%4*.12)*Math.min(1,t*9);
        const fade = Math.min(1,(1.48-t)*2);
        const tilt = Math.cos(a)*.55+Math.sin(t*5+i)*.22;
        draw('heart',pink,x,y,size,fade,tilt);
        draw('heart',i%2?white:rose,x,y,size*.78,fade,tilt);
      }
    }
    ctx.restore();
  }
}
