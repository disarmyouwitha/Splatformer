import {InklingAtlas} from './inkling-atlas';
import {InklingMotion,atlasFrame,type InklingFrame} from './inkling-motion';
import {friendAliasMuzzle,type MuzzleOffset} from './muzzle';
import {CuttleAtlas,CUTTLE_GAME_SCALE,cuttleMuzzle,cuttleRoll,type CharacterStyle,type CuttleFrame} from './cuttle-atlas';
import type {LiveCuttle} from './cuttle-live';
import type {CuttleWeapon} from './cuttle-weapons';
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
 facing:number; aimX:number; aimY:number; aiming:boolean; ink?:number; recoil?:number; launching?:boolean; landingDistance?:number; shooting:boolean; visible:boolean; rollProgress:number|null; rollHeading:number; bombHeld:boolean; bombThrown:boolean;
};

export function avatar(){
 const group=new T.Group(),runner=new T.Group(),fluid=new T.Group();
 group.add(runner,fluid);
 fluid.visible=false;

 const inklingMotion=new InklingMotion(),inklingArt=new InklingAtlas(),inklingSwim=new InklingAtlas();
 runner.add(inklingArt.mesh);fluid.add(inklingSwim.mesh);
 const rollArt=new FriendAliasRoll();fluid.add(rollArt.mesh);
 const cuttle=new CuttleAtlas(CUTTLE_GAME_SCALE),cuttleFluid=new CuttleAtlas(CUTTLE_GAME_SCALE);
 runner.add(cuttle.mesh);fluid.add(cuttleFluid.mesh);
 const fluidBounds=new T.Box3();
 let lastGuestFrame:InklingFrame=atlasFrame('idle',0),lastCuttleFrame:CuttleFrame=lastGuestFrame;
 let live:LiveCuttle|null=null,showLive=false,morphAmount=0;
 let style:CharacterStyle='friendalias',cuttleVisible=false,bombAimTime=0,bombAnimTime=0;

 return {
  group,runner,fluid,
  async loadLive(){
   if(live)return;
   const model=await (await import('./cuttle-live')).fetchLiveCuttle();
   live=model;model.setScale(CUTTLE_GAME_SCALE);runner.add(model.group);fluid.add(model.fluidGroup);group.add(model.morphGroup);
  },
  setWeapon(weapon:CuttleWeapon){live?.setWeapon(weapon);},
  setStyle(next:CharacterStyle,model3d=false){
   style=next;showLive=model3d;cuttleVisible=false;
   if(next!=='friendalias')cuttle.preload(next);
  },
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
   const modelMuzzle=showLive&&live?.muzzle(facing);
   if(modelMuzzle)return modelMuzzle;
   if(style!=='friendalias'&&cuttleVisible){
    const pose=preparing&&['idle','walk','squid','bomb'].includes(lastCuttleFrame.row)?atlasFrame(moving?'walkshoot':'shoot',0):lastCuttleFrame;
    return cuttleMuzzle(style,pose,facing,CUTTLE_GAME_SCALE);
   }
   return friendAliasMuzzle(frame,facing);
  },
  animate(input:CharacterInput){
   const {vx,vy,grounded,shooting,facing,rollProgress,rollHeading}=input;
   runner.scale.x=facing;
   if(input.ink!==undefined)live?.setInk(input.ink);
   inklingArt.mesh.visible=false;inklingSwim.mesh.visible=false;rollArt.mesh.visible=false;
   if(live){live.group.visible=false;live.fluidGroup.visible=false;live.morphGroup.visible=false;}
   cuttle.mesh.visible=false;cuttleFluid.mesh.visible=false;cuttleVisible=false;
   const frame=inklingMotion.update(input.dt,vx,vy,grounded,shooting,!input.visible);
   if(input.bombHeld){bombAimTime+=input.dt;bombAnimTime=0;}
   else bombAimTime=0;
   if(input.bombThrown)bombAnimTime=.24;
   else bombAnimTime=Math.max(0,bombAnimTime-input.dt);
   const morphDelta=input.dt/.21;
   morphAmount=input.visible?Math.max(0,morphAmount-morphDelta):Math.min(1,morphAmount+morphDelta);
   if(showLive&&live&&morphAmount>0&&morphAmount<1&&live.showMorph(input,morphAmount,!input.visible,rollProgress,rollHeading)){
    runner.visible=live.group.visible;
    fluid.visible=live.fluidGroup.visible;
    return;
   }
   if(input.visible){
    lastGuestFrame=frame;
    if(style!=='friendalias'){
     lastCuttleFrame=frame;
     if(input.bombHeld)lastCuttleFrame={row:'bomb',index:Math.min(2,Math.floor(bombAimTime*13))};
     else if(bombAnimTime>0&&!shooting)lastCuttleFrame={row:'bomb',index:Math.min(5,3+Math.floor((.24-bombAnimTime)*13))};
     else if(shooting&&frame.row==='squid')lastCuttleFrame=atlasFrame('shoot',0);
     // The tail of the sprite timing can still be in a swim frame after
     // the live morph has finished. Keep the humanoid rig on that side.
     const liveFrame=lastCuttleFrame.row==='squid'?
      grounded?atlasFrame('idle',0):atlasFrame(vy>=-.8?'jump':'fall',0):lastCuttleFrame;
     cuttleVisible=(showLive&&live?.show(liveFrame,input))||cuttle.show(style,!showLive&&Math.abs(vx)>4.8&&['walk','walkshoot'].includes(lastCuttleFrame.row)?{...lastCuttleFrame,row:lastCuttleFrame.row==='walk'?'run':'runshoot'}:lastCuttleFrame);
     if(cuttleVisible)return;
    }
    inklingArt.show(frame);
   }
   else if(showLive&&live?.showSquid(input,rollProgress,rollHeading,input.launching))return;
   else if(style!=='friendalias'&&cuttleFluid.show(style,input.launching?{row:'launch',index:Math.floor(input.vy*2+80)%8}:rollProgress===null?frame:cuttleRoll(rollProgress),1.27,rollHeading))return;
   else if(rollProgress!==null&&rollArt.ready)rollArt.show(rollProgress,1.27,rollHeading);
   else inklingSwim.show(frame);
  }
 };
}
