/**
 * The hidden 2D character: FriendAlias's Inkling sprite sheet, used with the artist's permission. Tune has the checkbox.
 * She is a flat picture that steps through the frames of the sheet. The files are shown as supplied, never repainted.
 */
import * as T from 'three';
import type {InklingFrame} from './inkling-motion.ts';
import {acrossSheet,downSheet,forward,rows,sheet,unit,type Edges} from './sprite-frames.ts';
import {squidJumpPose} from './squid-jump.ts';

const SHEET='/characters/friendalias/source.png',ROLL='/characters/friendalias/roll-atlas-v2.png';
/** Eight views of the squid spinning along its length, on a sheet of their own. */
const rollSheet={width:1774,height:887},rollUnit=1.12/257;
const rollFrames:readonly Edges[]=[
 [161,106,292,349],[595,104,736,359],[1035,98,1181,355],[1469,105,1615,355],
 [156,547,286,796],[595,549,738,793],[1035,545,1180,800],[1481,549,1625,796]
];
/** The spin ends on the first view again, for the way down. */
const rollView=(progress:number)=>Math.min(8,Math.max(0,Math.floor(progress*10)))%8;

function pixelArt<Texture extends T.Texture>(texture:Texture){
 texture.colorSpace=T.SRGBColorSpace;
 texture.minFilter=texture.magFilter=T.NearestFilter;
 texture.generateMipmaps=false;
 return texture;
}
/** The sheet, with its cyan background made see-through. */
async function loadSheet(){
 const image=await new T.ImageLoader().loadAsync(SHEET);
 const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
 const context=canvas.getContext('2d')!;context.drawImage(image,0,0);
 const pixels=context.getImageData(0,0,canvas.width,canvas.height),{data}=pixels;
 for(let i=0;i<data.length;i+=4)if(data[i]===0&&data[i+1]===174&&data[i+2]===240)data[i+3]=0;
 context.putImageData(pixels,0,0);
 return pixelArt(new T.CanvasTexture(canvas));
}

/** A flat picture that shows one part of a sheet at a time. It stays hidden until its sheet has loaded. */
class Sprite{
 readonly mesh:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
 ready=false;
 constructor(sheet:Promise<T.Texture>,alphaTest:number){
  this.mesh=new T.Mesh(new T.PlaneGeometry(1,1),
   new T.MeshBasicMaterial({transparent:true,alphaTest,side:T.DoubleSide,depthWrite:false,toneMapped:false}));
  this.mesh.visible=false;
  sheet.then(texture=>{
   this.mesh.material.map=texture;
   this.mesh.material.needsUpdate=true;
   this.ready=true;
  }).catch(error=>console.warn('Could not load the FriendAlias sprites',error));
 }
 /** Shows the part of the sheet between these edges, given as shares of its size from the top left. */
 show([left,top,right,bottom]:Edges,width:number,height:number,x:number,y:number){
  this.mesh.visible=this.ready;
  const {uv}=this.mesh.geometry.attributes;
  uv.setXY(0,left,1-top);uv.setXY(1,right,1-top);uv.setXY(2,left,1-bottom);uv.setXY(3,right,1-bottom);
  uv.needsUpdate=true;
  this.mesh.scale.set(width,height,1);
  this.mesh.position.set(x,y,0);
 }
}
function showFrame(sprite:Sprite,{row,index}:InklingFrame){
 const {frames,ground,headroom}=rows[row],[left,top,right,bottom]=frames[index];
 sprite.show([
  Math.floor(left*acrossSheet)/sheet.width,(Math.floor(top*downSheet)-headroom)/sheet.height,
  Math.ceil(right*acrossSheet)/sheet.width,Math.ceil(bottom*downSheet)/sheet.height
 ],(right-left)*unit*acrossSheet,(bottom-top)*unit*downSheet+headroom*unit,
 forward(row),(ground-(top+bottom)/2)*unit*downSheet+headroom*unit/2);
}

type SpriteInput={visible:boolean;grounded:boolean;vx:number;vy:number;landingDistance?:number;
 rollProgress:number|null;rollHeading:number};
export class FriendAlias{
 private readonly body:Sprite;
 private readonly squid:Sprite;
 private readonly roll=new Sprite(new T.TextureLoader().loadAsync(ROLL).then(pixelArt),.35);
 constructor(runner:T.Group,fluid:T.Group){
  const sheet=loadSheet();
  this.body=new Sprite(sheet,.2);
  this.squid=new Sprite(sheet,.2);
  runner.add(this.body.mesh);
  fluid.add(this.squid.mesh,this.roll.mesh);
 }
 hide(){for(const {mesh} of [this.body,this.squid,this.roll])mesh.visible=false;}
 show(frame:InklingFrame,input:SpriteInput){
  this.hide();
  if(input.visible)showFrame(this.body,frame);
  else if(input.rollProgress!==null&&this.roll.ready)this.showRoll(input.rollProgress,input.rollHeading);
  else this.showSquid(frame,input);
 }
 private showSquid(frame:InklingFrame,input:SpriteInput){
  showFrame(this.squid,frame);
  // The first four frames change her shape. After those she is a squid, and leans into jumps.
  const pitch=frame.index>=4?squidJumpPose(input).pitch:0;
  this.squid.mesh.rotation.z=pitch;
  this.squid.mesh.position.y+=Math.abs(pitch)*.46;
 }
 private showRoll(progress:number,heading:number){
  const [left,top,right,bottom]=rollFrames[rollView(progress)],{width,height}=rollSheet;
  this.roll.show([left/width,top/height,right/width,bottom/height],(right-left)*rollUnit,(bottom-top)*rollUnit,0,.31);
  this.roll.mesh.rotation.z=heading-Math.PI/2;
 }
}
