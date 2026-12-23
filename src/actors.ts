import {InklingAtlas} from './inkling-atlas';
import {InklingMotion,atlasFrame,type InklingFrame} from './inkling-motion';
import {friendAliasMuzzle,type MuzzleOffset} from './muzzle';
import {FriendAliasRoll} from './friendalias-roll';
import * as T from 'three';

export function mesh(g:T.BufferGeometry,m:T.Material,x=0,y=0,z=0){
 const o=new T.Mesh(g,m);o.position.set(x,y,z);return o;
}
const box=new T.BoxGeometry(1,1,1);
export function cube(m:T.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number){
 const o=mesh(box,m,x,y,z);o.scale.set(sx,sy,sz);return o;
}

type CharacterInput = {
 dt:number; vx:number; vy:number; grounded:boolean;
 facing:number; shooting:boolean; visible:boolean; rollProgress:number|null; rollHeading:number;
};

export function avatar(){
 const group=new T.Group(),runner=new T.Group(),fluid=new T.Group();
 group.add(runner,fluid);
 fluid.visible=false;

 const inklingMotion=new InklingMotion(),inklingArt=new InklingAtlas(),inklingSwim=new InklingAtlas();
 runner.add(inklingArt.mesh);fluid.add(inklingSwim.mesh);
 const rollArt=new FriendAliasRoll();fluid.add(rollArt.mesh);
 const fluidBounds=new T.Box3();
 let lastGuestFrame:InklingFrame=atlasFrame('idle',0);

 return {
  group,runner,fluid,
  alignFluidToWall(wallX:number,face:'left'|'right'){
   const sprite=fluid.children.find(child=>child.visible);
   if(!sprite)return;
   // The sprite pivot is on the floor. Rotating that pivot to a wall can
   // leave the artwork suspended away from the physics contact face.
   fluidBounds.setFromObject(sprite);
   const edge=face==='left'?fluidBounds.max.x:fluidBounds.min.x;
   fluid.position.x+=wallX-edge+(face==='left'?-.015:.015);
  },
  muzzle(facing:number,preparing=false,moving=false):MuzzleOffset{
   const frame=preparing&&['idle','walk','squid'].includes(lastGuestFrame.row)?atlasFrame(moving?'walkshoot':'shoot',0):lastGuestFrame;
   return friendAliasMuzzle(frame,facing);
  },
  animate(input:CharacterInput){
   const {vx,vy,grounded,shooting,facing,rollProgress,rollHeading}=input;
   runner.scale.x=facing;
   inklingArt.mesh.visible=false;inklingSwim.mesh.visible=false;rollArt.mesh.visible=false;
   const frame=inklingMotion.update(input.dt,vx,vy,grounded,shooting,!input.visible);
   if(input.visible){lastGuestFrame=frame;inklingArt.show(frame);}
   else if(rollProgress!==null&&rollArt.ready)rollArt.show(rollProgress,1.27,rollHeading);
   else inklingSwim.show(frame);
  }
 };
}
