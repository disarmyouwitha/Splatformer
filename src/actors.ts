import {InklingAtlas} from './inkling-atlas';
import {InklingMotion,atlasFrame,type InklingFrame} from './inkling-motion';
import {friendAliasMuzzle,type MuzzleOffset} from './muzzle';
import {WeaponRig,weaponPose} from './weapon-rig';
import {FriendAliasRoll} from './friendalias-roll';
import {IllustratedMotion} from './sprite-frames';
import {AnimeAtlas,animeFrame,animeWeaponAnchor,ANIME_FLUID_FRAME} from './anime-atlas';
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
 facing:number; shooting:boolean; aimX:number; aimY:number; visible:boolean; rollProgress:number|null; rollHeading:number;
};

export function avatar(){
 const group=new T.Group(),runner=new T.Group(),fluid=new T.Group();
 const weapon=new WeaponRig();
 group.add(runner,fluid,weapon.group);
 fluid.visible=false;

 const anime=new AnimeAtlas(),animeSwim=new AnimeAtlas();
 runner.add(anime.mesh);fluid.add(animeSwim.mesh);
 const inklingMotion=new InklingMotion(),inklingArt=new InklingAtlas(),inklingSwim=new InklingAtlas();
 runner.add(inklingArt.mesh);fluid.add(inklingSwim.mesh);
 const rollArt=new FriendAliasRoll();fluid.add(rollArt.mesh);
 const motion=new IllustratedMotion();
 const fluidBounds=new T.Box3();
 let inkling=true;
 let lastGuestFrame:InklingFrame=atlasFrame('idle',0),lastAnimeFrame=0;
 const useGuest=()=>inkling&&inklingArt.ready&&inklingSwim.ready;

 return {
  group,runner,fluid,
  setInkling(value:boolean){inkling=value;},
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
   return useGuest()?{x:0,y:.73}:animeWeaponAnchor(lastAnimeFrame,facing);
  },
  muzzle(facing:number,aimX:number,aimY:number,preparing=false,moving=false):MuzzleOffset{
   if(useGuest()){
    const frame=preparing&&['idle','walk','squid'].includes(lastGuestFrame.row)?atlasFrame(moving?'walkshoot':'shoot',0):lastGuestFrame;
    return friendAliasMuzzle(frame,facing);
   }
   return weaponPose(this.weaponAnchor(facing),aimX,aimY,false).muzzle;
  },
  animate(input:CharacterInput,charging:boolean){
   const {time,vx,vy,grounded,shooting,facing,rollProgress,rollHeading}=input;
   const guest=useGuest();
   weapon.group.visible=false;
   runner.scale.x=facing;
   inklingArt.mesh.visible=false;inklingSwim.mesh.visible=false;rollArt.mesh.visible=false;
   anime.mesh.visible=false;animeSwim.mesh.visible=false;
   if(guest){
    const frame=inklingMotion.update(input.dt,vx,vy,grounded,shooting,!input.visible);
    if(input.visible){lastGuestFrame=frame;inklingArt.show(lastGuestFrame);}
    else if(rollProgress!==null&&rollArt.ready)rollArt.show(rollProgress,1.27,rollHeading);
    else inklingSwim.show(frame);
   }else{
    const index=motion.update(input.dt,vx,vy,grounded);
    lastAnimeFrame=animeFrame(index,shooting,Math.abs(vx)>.3,grounded);
    if(input.visible)anime.show(lastAnimeFrame);
    else{
     animeSwim.show(ANIME_FLUID_FRAME);
     animeSwim.mesh.position.y+=Math.sin(time*12)*.025;
     if(charging)animeSwim.mesh.scale.y*=.78;
    }
   }
   if(input.visible&&!guest)weapon.show(this.weaponAnchor(facing),input.aimX,input.aimY,guest);
  }
 };
}
