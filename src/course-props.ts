import * as T from 'three';
import type {Block} from './physics.ts';
import type {ModelLook} from './model-look.ts';
import type {News} from './sim/state.ts';
import type {LooseKey,Props} from './sim/props.ts';
import {woodenCrate,CrateBreakup,type WoodCrate} from './wooden-crate.ts';

const cube=new T.BoxGeometry(1,1,1);
const paint=(color:string)=>new T.MeshBasicMaterial({color,toneMapped:false});
const gold=paint('#ffd478'),metal=paint('#463b57'),locked=paint('#d98c45');
const ring=new T.TorusGeometry(.14,.041,8,18);
function piece(parent:T.Group,material:T.Material,x:number,y:number,z:number,w:number,h:number,d:number){
 const part=new T.Mesh(cube,material);
 part.position.set(x,y,z);part.scale.set(w,h,d);
 parent.add(part);
 return part;
}
function keyIcon(){
 const icon=new T.Group();
 const loop=new T.Mesh(ring,gold);
 loop.position.y=.16;
 icon.add(loop);
 piece(icon,gold,0,-.075,0,.078,.27,.071);
 piece(icon,gold,.07,-.19,0,.20,.066,.07);
 piece(icon,gold,.08,-.10,0,.17,.052,.07);
 return icon;
}
/** How the crates, keys and locked doors look. `Props` in the simulation says where they are. */
export class PropsView{
 readonly root=new T.Group();
 private readonly props:Props;
 private readonly look?:ModelLook;
 private readonly crates=new Map<Block,WoodCrate>();
 private readonly debris=new CrateBreakup();
 private readonly doors=new Map<Block,T.Group>();
 private readonly keys=new Map<LooseKey,T.Group>();
 constructor(props:Props,look?:ModelLook){
  this.props=props;this.look=look;
  for(const [body,{key}] of props.crates){
   const crate=woodenCrate();
   if(key){
    for(let turn=0;turn<4;turn++){
     const badge=keyIcon(),side=new T.Group();
     badge.position.set(0,.61,crate.face+.045);badge.scale.setScalar(.75);
     side.rotation.y=turn*Math.PI/2;side.add(badge);crate.group.add(side);
    }
   }
   this.crates.set(body,crate);
   this.root.add(crate.group);
  }
  for(const [body,{width,depth}] of props.doors){
   const height=body.h,door=new T.Group();
   piece(door,metal,0,height/2,0,width,height,depth);
   // Bars and a key on every side, so it reads as locked however the room is turned.
   for(const turn of [0,1,2,3]){
    const side=new T.Group(),wide=turn%2?depth:width,out=(turn%2?width:depth)/2;
    side.rotation.y=turn*Math.PI/2;
    for(let offset=.35;offset<height;offset+=.54)piece(side,locked,0,offset,out+.03,wide*.8,.15,.055);
    const badge=keyIcon();badge.position.set(0,Math.min(1.15,height*.6),out+.14);
    side.add(badge);door.add(side);
   }
   this.doors.set(body,door);this.root.add(door);
  }
  look?.attach(this.root);
 }
 /** A crate was hit, or broke. */
 hit({body,hp,x,y,explosive}:Extract<News,{type:'crate'}>){
  const crate=this.crates.get(body);
  if(!crate)return;
  this.debris.impact(this.root,crate,body,hp,{x,y},explosive,this.look);
  if(hp>0)return;
  crate.group.removeFromParent();
  this.crates.delete(body);
 }
 /** Splinters fly in the view they were made in. */
 sweep(){this.debris.clear();}
 /** Moves the loose planks, and shakes what was hit. */
 step(blocks:Block[],dt:number){
  this.debris.step(blocks,dt);
  for(const crate of this.crates.values())crate.shake=Math.max(0,crate.shake-dt);
 }
 draw(view:number,elapsed:number){
  const {props}=this;
  for(const [body,{group,shake}] of this.crates){
   const {x,z}=props.at(body);
   group.position.set(x+.042*Math.sin(shake*85)*shake/.13,body.y,z);
   group.rotation.z=.036*Math.sin(shake*60)*shake/.13;
  }
  for(const [body,door] of this.doors){
   const {x,z}=props.at(body),opening=props.opening.find(o=>o.body===body),risen=opening?Math.min(1,(elapsed-opening.started)/.42):0;
   door.position.set(x,body.y+(body.h+.2)*(1-(1-risen)**2),z);
   door.rotation.y=-view*Math.PI/2;
   door.visible=risen<1;
  }
  for(const [loose,key] of this.keys)if(!props.keys.includes(loose)){key.removeFromParent();this.keys.delete(loose);}
  for(const loose of props.keys){
   let key=this.keys.get(loose);
   if(!key){this.keys.set(loose,key=keyIcon());this.look?.attach(key);this.root.add(key);}
   key.position.set(loose.home.x,loose.y,loose.home.z);
   key.rotation.y=elapsed*3.1;
  }
 }
}
