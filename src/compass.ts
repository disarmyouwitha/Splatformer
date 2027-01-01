/** A compass for the game and the level editor. The top of the dial is the way the camera looks, and the bottom is where it stands. */
import './compass.css';

const sides=['South','East','North','West'] as const;
/** The side a camera looks at, by how far round from the South it stands. */
const sideAt=(yaw:number)=>((Math.round(yaw/(Math.PI/2))%4)+4)%4;

export class Compass{
 readonly element=document.createElement('div');
 private readonly dial=document.createElement('div');
 private readonly side=document.createElement('b');
 private shown=NaN;
 private named=-1;
 constructor(parent:HTMLElement){
  this.element.className='compass';
  this.element.setAttribute('role','img');
  const face=document.createElement('div');
  face.className='compass-face';
  this.dial.className='compass-dial';
  this.dial.append(...sides.map(side=>{
   const letter=document.createElement('span');
   letter.textContent=side[0];letter.dataset.side=side[0];
   return letter;
  }));
  face.append(this.dial);
  this.element.append(face,this.side);
  parent.append(this.element);
 }
 /** `yaw` is how far round the camera stands from the South, toward the East. */
 point(yaw:number){
  if(Math.abs(yaw-this.shown)<.002)return;
  this.shown=yaw;
  this.dial.style.setProperty('--turn',yaw.toFixed(3)+'rad');
  const side=sideAt(yaw);
  if(side===this.named)return;
  this.named=side;
  this.side.textContent=sides[side]+' view';
  this.element.setAttribute('aria-label','Compass: '+this.side.textContent);
 }
}
