/** The sign that names a checkpoint. The game and the editor draw the same one. */
import * as T from 'three';

export const labelWidth=4.6,labelHeight=1.15;
/** How far above its checkpoint a label hangs, and how far behind it, unless the level puts it somewhere else. */
export const labelLift=3.1,labelBack=1.45;
export function labelTexture(label:string){
 const c=document.createElement('canvas');c.width=640;c.height=160;const g=c.getContext('2d')!;
 g.fillStyle='#142b38';
 g.beginPath();
 g.moveTo(10,10);
 g.lineTo(630,10);
 g.lineTo(600,150);
 g.lineTo(10,150);
 g.closePath();
 g.fill();
 g.strokeStyle='#e9bd65';
 g.lineWidth=6;
 g.stroke();
 g.fillStyle='#35d8ba';
 g.fillRect(22,28,12,104);
 g.fillStyle='#f4e6c5';
 g.font='900 44px system-ui';
 g.textAlign='center';
 g.textBaseline='middle';
 g.fillText(label,320,80,540);
 const texture=new T.CanvasTexture(c);
 texture.colorSpace=T.SRGBColorSpace;
 return texture;
}
