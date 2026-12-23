import {InklingAtlas} from './inkling-atlas';
import {InklingMotion,atlasFrame,type InklingFrame} from './inkling-motion';
import {friendAliasMuzzle,type MuzzleOffset} from './muzzle';
import {ArmRig,armPose} from './arm-rig';
import {FriendAliasRoll} from './friendalias-roll';
import {VariantAtlas,frameMetrics,illustratedGun,type VariantFrame} from './variant-atlas';
import type {GameStyle} from './character-styles';
import * as T from 'three';

export function mesh(g:T.BufferGeometry,m:T.Material,x=0,y=0,z=0){
 const o=new T.Mesh(g,m);o.position.set(x,y,z);return o;
}
const box=new T.BoxGeometry(1,1,1);
export function cube(m:T.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number){
 const o=mesh(box,m,x,y,z);o.scale.set(sx,sy,sz);return o;
}

type CharacterInput = {
 dt:number; time:number; vx:number; vy:number; grounded:boolean;
 facing:number; shooting:boolean; aimX:number; aimY:number; visible:boolean; rollProgress:number|null; rollHeading:number; bombHeld?:boolean;
};

export function avatar(){
 const group=new T.Group(),runner=new T.Group(),fluid=new T.Group();
 const weapon=new ArmRig();
 group.add(runner,fluid,weapon.group);
 fluid.visible=false;

 const anime=new VariantAtlas(),animeSwim=new VariantAtlas();
 runner.add(anime.mesh);fluid.add(animeSwim.mesh);
 const inklingMotion=new InklingMotion(),inklingArt=new InklingAtlas(),inklingSwim=new InklingAtlas();
 runner.add(inklingArt.mesh);fluid.add(inklingSwim.mesh);
 const rollArt=new FriendAliasRoll();fluid.add(rollArt.mesh);
 const fluidBounds=new T.Box3();
 let style:GameStyle='inkling';
 let lastGuestFrame:InklingFrame=atlasFrame('idle',0),lastVariant:VariantFrame=atlasFrame('idle',0);
 let bombPhase=0,bombWasHeld=false,bombRelease=0;

 return {
  group,runner,fluid,
  setStyle(value:GameStyle){style=value;if(style!=='inkling')anime.preload(style);},
  alignFluidToWall(wallX:number,face:'left'|'right'){
   const sprite=fluid.children.find(child=>child.visible);
   if(!sprite)return;
   // The sprite pivot is on the floor. Rotating that pivot to a wall can
   // leave the artwork suspended away from the physics contact face.
   fluidBounds.setFromObject(sprite);
   const edge=face==='left'?fluidBounds.max.x:fluidBounds.min.x;
   fluid.position.x+=wallX-edge+(face==='left'?-.015:.015);
  },
  weaponAnchor(facing:number):MuzzleOffset{
   if(style==='inkling')return {x:0,y:.73};
   const {shoulder}=frameMetrics(style,lastVariant);
   return {x:shoulder.x*facing,y:shoulder.y};
  },
  muzzle(facing:number,aimX:number,aimY:number,preparing=false,moving=false):MuzzleOffset{
   if(style==='inkling'){
    const frame=preparing&&['idle','walk','squid'].includes(lastGuestFrame.row)?atlasFrame(moving?'walkshoot':'shoot',0):lastGuestFrame;
    return friendAliasMuzzle(frame,facing);
   }
   return armPose(this.weaponAnchor(facing),aimX,aimY,facing,illustratedGun(style).dimensions).muzzle;
  },
  animate(input:CharacterInput,charging:boolean){
   const {time,vx,vy,grounded,shooting,facing,rollProgress,rollHeading}=input;
   weapon.group.visible=false;
   runner.scale.x=facing;
   inklingArt.mesh.visible=false;inklingSwim.mesh.visible=false;rollArt.mesh.visible=false;
   anime.mesh.visible=false;animeSwim.mesh.visible=false;
   const frame=inklingMotion.update(input.dt,vx,vy,grounded,shooting,!input.visible);
   if(style==='inkling'){
    if(input.visible){lastGuestFrame=frame;inklingArt.show(frame);}
    else if(rollProgress!==null&&rollArt.ready)rollArt.show(rollProgress,1.27,rollHeading);
    else inklingSwim.show(frame);
    return;
   }
   if(shooting){bombRelease=0;bombPhase=0;}
   if(input.bombHeld){bombPhase=Math.min(.35,bombPhase+input.dt);bombRelease=0;}
   else if(bombWasHeld){bombRelease=.36;bombPhase=0;}
   else bombRelease=Math.max(0,bombRelease-input.dt);
   bombWasHeld=!!input.bombHeld;
   if(input.visible){
    lastVariant=input.bombHeld?{row:'bomb',index:Math.min(2,Math.floor(bombPhase*9))}:bombRelease>0?{row:'bomb',index:Math.min(5,3+Math.floor((.36-bombRelease)*9))}:shooting&&frame.row==='squid'?atlasFrame('shoot',0):frame;
    const shown=anime.show(style,lastVariant);
    if(!shown)inklingArt.show(frame);
    if(shown&&frameMetrics(style,lastVariant).body){
     const anchor=this.weaponAnchor(facing);
     if(lastVariant.row==='bomb')weapon.showBomb(anchor,input.aimX,input.aimY,facing,style,lastVariant.index);
     else weapon.show(anchor,input.aimX,input.aimY,facing,style,illustratedGun(style));
    }
   }else{
    const fluidFrame:VariantFrame=rollProgress!==null?{row:'roll',index:Math.floor(rollProgress*10)%8}:frame;
    if(!animeSwim.show(style,fluidFrame,1.27,rollHeading)){
     if(rollProgress!==null&&rollArt.ready)rollArt.show(rollProgress,1.27,rollHeading);
     else inklingSwim.show(frame);
    }
    if(rollProgress===null){
     animeSwim.mesh.position.y+=Math.sin(time*12)*.015;
     if(charging)animeSwim.mesh.scale.y*=.78;
    }
   }
  }
 };
}
