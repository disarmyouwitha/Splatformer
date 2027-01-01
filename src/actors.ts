import {diveDuration,emergeDuration} from './inkling-transform.ts';
import {InklingMotion,motionFrame,type InklingFrame} from './inkling-motion';
import {FriendAlias} from './friend-alias';
import type {Teeter,WeaponPlace} from './inkling-rig';
import type {SavedLook} from './render-looks';
import type {InkPalette} from './ink-palette';
import type {RunnerPaint} from './runner-colors';
import type {LiveCuttle,CuttleFrame} from './cuttle-live';
import type {CuttleWeapon} from './cuttle-weapons';
import * as T from 'three';

export function mesh(g:T.BufferGeometry,m:T.Material,x=0,y=0,z=0){
 const o=new T.Mesh(g,m);o.position.set(x,y,z);return o;
}
const box=new T.BoxGeometry(1,1,1);
export function cube(m:T.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number){
 const o=mesh(box,m,x,y,z);o.scale.set(sx,sy,sz);return o;
}

type CharacterInput = {
 teeter?:Teeter&{/** Where the edge is from her middle, and which way the drop is. */edge:number;drop:-1|1};
 overhang?:number;wallNormal?:-1|1;wallPeek?:boolean;wallStruggle?:boolean;
 dt:number; vx:number; vy:number; grounded:boolean;stride?:boolean;hostileFooting?:boolean;charge?:number;
 facing:number; aimX:number; aimY:number; aiming:boolean; ink?:number; recoil?:number; launching?:boolean; landingDistance?:number;
  shooting:boolean; visible:boolean;/** Where the game holds her weapon. */weapon?:WeaponPlace;/** The sprite the game shows. */sprite?:InklingFrame; rollProgress:number|null; rollHeading:number; bombHeld:boolean; bombThrown:boolean;
};

export function avatar(centered=false){
 const group=new T.Group(),runner=new T.Group(),fluid=new T.Group();
 group.add(runner,fluid);
 fluid.visible=false;

 /** Rocks her over the edge she stands on. */
 const rock=(teeter:CharacterInput['teeter'])=>{
  const turn=teeter?-teeter.drop*teeter.weight*(.1+.13*Math.sin(teeter.time*9+.6)):0,edge=teeter?.edge??0;
  runner.rotation.z=turn;
  runner.position.x=edge*(1-Math.cos(turn));
  runner.position.y=-edge*Math.sin(turn);
 };
 const inklingMotion=new InklingMotion();
 let friendAlias:FriendAlias|undefined,showFriendAlias=false;
 const fluidBounds=new T.Box3();
 let live:LiveCuttle|null=null,morphAmount=0;
 let bombAimTime=0,bombAnimTime=0;
 let baseScale=1;

 let colors:[ink:InkPalette,parts:RunnerPaint]|undefined;
 return {
  group,runner,fluid,
  async loadLive(){
   if(live)return;
   const model=await (await import('./cuttle-live')).fetchLiveCuttle();
   await model.loadInkling();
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
  setInklingScale(){
   live?.setScale(baseScale*.92);
  },
  setCharacterAngle(degrees:number,squidTilt:number){live?.setCharacterAngle(degrees,squidTilt);},
  setColors(...picked:[ink:InkPalette,parts:RunnerPaint]){colors=picked;live?.setColors(...picked);},
  setLook(look:SavedLook){live?.setLook(look,look.wireframe);},
  setWeapon(weapon:CuttleWeapon){live?.setWeapon(weapon);},
  /** Swaps Inkling Girl for the 2D FriendAlias, or back. */
  setFriendAlias(on:boolean){
   if(on)friendAlias??=new FriendAlias(runner,fluid);
   else friendAlias?.hide();
   showFriendAlias=on;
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
  animate(input:CharacterInput){
   const {vx,vy,grounded,shooting,facing,rollProgress,rollHeading}=input;
   runner.scale.x=facing;
   rock(input.teeter);
   if(input.ink!==undefined)live?.setInk(input.ink);
   if(live){live.group.visible=false;live.fluidGroup.visible=false;live.morphGroup.visible=false;}
   const frame=inklingMotion.update(input.dt,vx,vy,grounded,shooting,!input.visible,grounded&&input.stride);
   if(input.bombHeld){bombAimTime+=input.dt;bombAnimTime=0;}
   else bombAimTime=0;
   if(input.bombThrown)bombAnimTime=.24;
   else bombAnimTime=Math.max(0,bombAnimTime-input.dt);
   const morphDelta=input.dt/(input.visible?emergeDuration:diveDuration);
   morphAmount=input.visible?Math.max(0,morphAmount-morphDelta):Math.min(1,morphAmount+morphDelta);
   if(showFriendAlias){
    // The saved frame is the last one on her feet, for her aim. As a squid she has frames of her own.
    friendAlias?.show(input.visible?input.sprite??frame:frame,input);
    return;
   }
   if(!live)return;
   if(morphAmount>0&&morphAmount<1&&live.showMorph(input,morphAmount,!input.visible,rollProgress,rollHeading)){
    runner.visible=live.group.visible;
    fluid.visible=live.fluidGroup.visible;
    return;
   }
   if(!input.visible){live.showSquid(input,rollProgress,rollHeading,input.launching);return;}
   let liveFrame:CuttleFrame=frame;
   if(input.bombHeld)liveFrame={row:'bomb',index:Math.min(2,bombAimTime*13)};
   else if(bombAnimTime>0&&!shooting)liveFrame={row:'bomb',index:5-2*bombAnimTime/.24};
   else if(frame.row==='squid')liveFrame=motionFrame(grounded?(shooting?'shoot':'idle'):vy>=-.8?'jump':'fall',0);
   live.show(liveFrame,input);
  }
 };
}
