import {diveDuration,emergeDuration} from './inkling-transform.ts';
import {squidJumpPose} from './squid-jump';
import {InklingAtlas,INKLING_UNIT} from './inkling-atlas';
import {InklingMotion,atlasFrame,type InklingFrame} from './inkling-motion';
import {friendAliasMuzzle,type MuzzleOffset} from './muzzle';
import type {SavedLook} from './render-looks';
import type {InkPalette} from './ink-palette';
import type {RunnerColors} from './runner-colors';
import type {LiveCuttle,CuttleFrame} from './cuttle-live';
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
 overhang?:number;wallNormal?:-1|1;wallPeek?:boolean;wallStruggle?:boolean;
 dt:number; vx:number; vy:number; grounded:boolean;stride?:boolean;hostileFooting?:boolean;charge?:number;
 facing:number; aimX:number; aimY:number; aiming:boolean; ink?:number; recoil?:number; launching?:boolean; landingDistance?:number; shooting:boolean; visible:boolean; rollProgress:number|null; rollHeading:number; bombHeld:boolean; bombThrown:boolean;
};

export function avatar(centered=false){
 const group=new T.Group(),runner=new T.Group(),fluid=new T.Group();
 group.add(runner,fluid);
 fluid.visible=false;

 const inklingMotion=new InklingMotion();
 let sprites:{inklingArt:InklingAtlas;inklingSwim:InklingAtlas;rollArt:FriendAliasRoll}|undefined;
 function loadSprites(){
  const inklingArt=new InklingAtlas(),inklingSwim=new InklingAtlas(),rollArt=new FriendAliasRoll();
  runner.add(inklingArt.mesh);fluid.add(inklingSwim.mesh,rollArt.mesh);
  return {inklingArt,inklingSwim,rollArt};
 }
 const fluidBounds=new T.Box3();
 let lastGuestFrame:InklingFrame=atlasFrame('idle',0);
 let live:LiveCuttle|null=null,showLive=false,morphAmount=0;
 let bombAimTime=0,bombAnimTime=0;
 let baseScale=1;

 let colors:[ink:InkPalette,parts:RunnerColors]|undefined;
 return {
  group,runner,fluid,
  async loadLive(){
   if(live)return;
   const model=await (await import('./cuttle-live')).fetchLiveCuttle();
   this.attachLive(model,1.16);
  },
  attachLive(model:LiveCuttle,scale=1){
   baseScale=scale;
   live=model;model.setScale(scale);
   if(colors)model.setColors(...colors);
   if(centered){
    model.group.position.z=0;
    model.fluidGroup.position.z=0;
    model.morphGroup.position.z=-1.62;
   }
   runner.add(model.group);fluid.add(model.fluidGroup);group.add(model.morphGroup);
  },
  loadInkling(){return live?.loadInkling();},
  setInklingScale(){
   live?.setScale(baseScale*.92);
  },
  setCharacterAngle(degrees:number,squidTilt:number){live?.setCharacterAngle(degrees,squidTilt);},
  setColors(...picked:[ink:InkPalette,parts:RunnerColors]){colors=picked;live?.setColors(...picked);},
  setLook(look:SavedLook){live?.setLook(look,look.wireframe);},
  setWeapon(weapon:CuttleWeapon){live?.setWeapon(weapon);},
  setLiveStyle(enabled:boolean){
   if(!enabled)sprites??=loadSprites();
   showLive=enabled;
  },
  alignFluidToGround(y:number,edge?:number,facing=1){
   if(edge!==undefined&&live?.fluidGroup.visible){live.seatTail(edge,y,facing);return;}
   const sprite=fluid.children.find(child=>child.visible);
   if(!sprite)return;
   fluid.updateWorldMatrix(true,true);
   sprite.updateMatrixWorld(true);
   const bottom=fluidBounds.setFromObject(sprite,true).min.y;
   // Let the soft edge of the mantle drag against the platform.
   if(Number.isFinite(bottom))fluid.position.y+=y-.032-bottom;
  },
  alignFluidToWall(wallX:number,face:'left'|'right',peeking=false){
   const sprite=fluid.children.find(child=>child.visible);
   if(!sprite)return;
   // The sprite pivot is on the floor. Rotating that pivot to a wall can
   // leave the artwork suspended away from the physics contact face.
   fluid.updateWorldMatrix(true,false);
   sprite.updateMatrixWorld(true);
   fluidBounds.setFromObject(sprite,true);
   // Center the posed squid across the wall's depth, independent of its tilt.
   fluid.position.z-=(fluidBounds.min.z+fluidBounds.max.z)*.5;
   const outside=face==='left'?-1:1;
   if(peeking){
    const width=fluidBounds.max.x-fluidBounds.min.x;
    const center=(fluidBounds.min.x+fluidBounds.max.x)*.5;
    fluid.position.x+=wallX+outside*(width*.44+.025)-center;
   }else{
    const edge=face==='left'?fluidBounds.max.x:fluidBounds.min.x;
    fluid.position.x+=wallX-edge+outside*.055;
   }
  },
  muzzle(facing:number,preparing=false,moving=false):MuzzleOffset{
   const frame=preparing&&['idle','walk','squid'].includes(lastGuestFrame.row)?atlasFrame(moving?'walkshoot':'shoot',0):lastGuestFrame;
   const modelMuzzle=showLive&&live?.muzzle(facing);
   if(modelMuzzle)return modelMuzzle;
   return friendAliasMuzzle(frame,facing);
  },
  animate(input:CharacterInput){
   const {vx,vy,grounded,shooting,facing,rollProgress,rollHeading}=input;
   runner.scale.x=facing;
   if(input.ink!==undefined)live?.setInk(input.ink);
   if(sprites){
    sprites.inklingArt.mesh.visible=false;
    sprites.inklingSwim.mesh.visible=false;
    sprites.rollArt.mesh.visible=false;
   }
   if(live){live.group.visible=false;live.fluidGroup.visible=false;live.morphGroup.visible=false;}
   const frame=inklingMotion.update(input.dt,vx,vy,grounded,shooting,!input.visible,grounded&&input.stride);
   if(input.bombHeld){bombAimTime+=input.dt;bombAnimTime=0;}
   else bombAimTime=0;
   if(input.bombThrown)bombAnimTime=.24;
   else bombAnimTime=Math.max(0,bombAnimTime-input.dt);
   const morphDelta=input.dt/(input.visible?emergeDuration:diveDuration);
   morphAmount=input.visible?Math.max(0,morphAmount-morphDelta):Math.min(1,morphAmount+morphDelta);
   if(showLive&&live&&morphAmount>0&&morphAmount<1&&live.showMorph(input,morphAmount,!input.visible,rollProgress,rollHeading)){
    runner.visible=live.group.visible;
    fluid.visible=live.fluidGroup.visible;
    return;
   }
   if(input.visible){
    lastGuestFrame=frame;
    if(showLive&&live){
     let liveFrame:CuttleFrame=frame;
     if(input.bombHeld)liveFrame={row:'bomb',index:Math.min(2,bombAimTime*13)};
     else if(bombAnimTime>0&&!shooting)liveFrame={row:'bomb',index:5-2*bombAnimTime/.24};
     else if(frame.row==='squid'){
      liveFrame=atlasFrame(grounded?(shooting?'shoot':'idle'):vy>=-.8?'jump':'fall',0);
     }
     if(live.show(liveFrame,input))return;
    }
    if(!showLive)sprites?.inklingArt.show(frame,INKLING_UNIT,centered?0:undefined);
   }
   else if(showLive&&live?.showSquid(input,rollProgress,rollHeading,input.launching))return;
   else if(!showLive&&sprites){
    const {rollArt,inklingSwim}=sprites;
    if(rollProgress!==null&&rollArt.ready){rollArt.show(rollProgress,centered?0:1.27,rollHeading);return;}
    inklingSwim.show(frame,INKLING_UNIT,centered?0:undefined);
    const pose=squidJumpPose(input);
    inklingSwim.mesh.rotation.z=frame.index>=4?pose.pitch:0;
    if(frame.index>=4)inklingSwim.mesh.position.y+=Math.abs(pose.pitch)*.46;
   }
  }
 };
}
