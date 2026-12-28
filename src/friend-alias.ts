/**
 * The hidden 2D character: FriendAlias's Inkling sprite sheet, used with the artist's permission. Tune has the checkbox.
 * She is a flat picture that steps through the frames of the sheet. The files are shown as supplied, never repainted.
 */
import * as T from 'three';
import type {InklingFrame,InklingRow} from './inkling-motion.ts';
import {squidJumpPose} from './squid-jump.ts';

const SHEET='/characters/friendalias/source.png',ROLL='/characters/friendalias/roll-atlas-v2.png';
/** Size of the sheet, and of the smaller copy that the frames below were measured on. */
const sheet={width:844,height:681},measured={width:835,height:673};
const acrossSheet=sheet.width/measured.width,downSheet=sheet.height/measured.height;
/** World units per pixel of the sheet. She stands 1.49 tall. */
const unit=1.49/(46*downSheet);

/** Each frame's left, top, right and bottom. All frames of a row share the ground line. */
type Edges=readonly [left:number,top:number,right:number,bottom:number];
/** `headroom` adds the hair tips that the nominal frames cut off. */
type Row={ground:number;headroom:number;frames:readonly Edges[];barrel:readonly (readonly [number,number])[]};
/** `barrel` is where the ink leaves the weapon, as a share of the frame from its top left. */
export const rows:Record<InklingRow,Row>={
 idle:{ground:142,headroom:0,
  frames:[[33,98,71,142],[74,97,111,142],[114,96,151,142],[154,96,191,142],[194,96,231,142],[234,96,272,142],[275,98,314,142],
   [317,96,356,142],[359,96,398,142],[401,96,440,142]],
  barrel:[[.97,.68],[.97,.68],[.97,.69],[.97,.68],[.97,.68],[.97,.69],[.97,.68],[.97,.69],[.97,.68],[.97,.69]]},
 walk:{ground:228,headroom:0,
  frames:[[33,184,67,227],[69,183,101,228],[103,182,135,227],[137,182,172,227],[174,184,202,228],[204,183,236,228],[238,184,273,228],
   [275,183,308,227]],
  barrel:[[.86,.54],[.87,.54],[.88,.54],[.87,.53],[.86,.54],[.87,.54],[.89,.54],[.87,.54]]},
 squid:{ground:309,headroom:2,
  frames:[[33,268,70,308],[72,268,107,308],[109,288,142,308],[144,282,177,308],[180,296,217,307],[219,296,256,308],[258,296,293,309],
   [296,296,332,308]],
  barrel:[[.85,.58],[.85,.58],[.85,.58],[.85,.58],[.85,.58],[.85,.58],[.85,.58],[.85,.58]]},
 shoot:{ground:394,headroom:3,
  frames:[[33,348,76,394],[78,348,123,393],[125,349,172,393],[174,349,221,394],[223,349,270,394]],
  barrel:[[.97,.54],[.98,.36],[.98,.34],[.98,.35],[.98,.35]]},
 walkshoot:{ground:480,headroom:4,
  frames:[[33,433,78,479],[80,434,127,480],[130,436,176,480],[178,435,225,479],[227,434,273,479],[275,436,322,480],[324,434,370,480],
   [372,434,419,480]],
  barrel:[[.98,.32],[.98,.33],[.98,.34],[.98,.33],[.98,.34],[.98,.33],[.96,.36],[.96,.33]]},
 jump:{ground:242,headroom:0,
  frames:[[503,204,543,242],[553,182,590,235],[603,183,637,232],[654,188,691,233],[706,186,743,229],[758,189,796,233]],
  barrel:[[.92,.79],[.91,.73],[.86,.79],[.80,.67],[.86,.37],[.82,.28]]},
 fall:{ground:350,headroom:2,frames:[[501,300,539,350],[550,297,588,347]],barrel:[[.89,.36],[.89,.37]]},
 land:{ground:438,headroom:3,frames:[[498,406,541,438],[556,401,598,438],[619,396,659,438]],barrel:[[.83,.70],[.86,.68],[.94,.59]]}
};
/** Shooting frames sit a little forward, to make room for the weapon. */
const forward=(row:InklingRow)=>row==='shoot'||row==='walkshoot'?3*unit:0;

/** Eight views of the squid spinning along its length, on a sheet of their own. */
const rollSheet={width:1774,height:887},rollUnit=1.12/257;
const rollFrames:readonly Edges[]=[
 [161,106,292,349],[595,104,736,359],[1035,98,1181,355],[1469,105,1615,355],
 [156,547,286,796],[595,549,738,793],[1035,545,1180,800],[1481,549,1625,796]
];
/** The spin ends on the first view again, for the way down. */
const rollView=(progress:number)=>Math.min(8,Math.max(0,Math.floor(progress*10)))%8;

export type MuzzleOffset={x:number;y:number};
/** Where the ink leaves the weapon, measured from her feet. */
export function spriteMuzzle({row,index}:InklingFrame,facing:number):MuzzleOffset{
 const {frames,barrel,ground}=rows[row],[left,top,right,bottom]=frames[index],[across,down]=barrel[index];
 return {x:facing*((across-.5)*(right-left)*unit*acrossSheet+forward(row)),y:(ground-top-down*(bottom-top))*unit*downSheet};
}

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
