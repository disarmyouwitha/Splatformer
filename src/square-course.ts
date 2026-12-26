import {courseBlocks,type Course} from './maps.ts';
import {HALF,type Block,type State} from './physics.ts';

const cornerWidth=4.8;
type Point={x:number;y:number;z:number};
type Surface={block:Block;z:number;depth:number};

export function quarterTurn(x:number,z:number,turn:number){
 switch((turn%4+4)%4){
  case 1:return {x:-z,z:x};
  case 2:return {x:-x,z:-z};
  case 3:return {x:z,z:-x};
  default:return {x,z};
 }
}

export class SquareCourse{
 private index=0;
 private readonly views:{surfaces:Surface[];start:Point;puzzles:(Course['puzzles'][number]&Point)[]}[];
 z=0;

 constructor(course:Course){
  const [left,,width]=course.platforms[0];
  const roomCenter=left+width/2;
  this.views=Array.from({length:4},(_,turn)=>{
   const project=(x:number,z:number)=>quarterTurn(x-roomCenter,z,turn);
   const depthAt=(x:number,y:number)=>{
    const lane=course.platforms.find(([left,top,w])=>y===top&&x>=left&&x<=left+w)?.[5];
    return (lane??0)*(width-cornerWidth)/2;
   };
   const platforms:Course['platforms']=course.platforms.map(([x,top,w,h,coat,lane],index)=>{
    const depth=index===0?width:cornerWidth;
    const center=project(x+w/2,(lane??0)*(width-depth)/2);
    const span=turn%2?depth:w;
    return [center.x-span/2,top,span,h,coat,lane];
   });
   const surfaces=courseBlocks({...course,platforms}).map((block,index)=>{
    const [x,,w,,,lane]=course.platforms[index];
    const depth=index===0?width:cornerWidth;
    return {block,z:project(x+w/2,(lane??0)*(width-depth)/2).z,depth:turn%2?w:depth};
   });
   const point = ({x,y}:{x:number;y:number}):Point=>({...project(x,depthAt(x,y)),y});
   return {surfaces,start:{...project(course.start.x,(width-cornerWidth)/2),y:course.start.y},puzzles:course.puzzles.map(goal=>({...goal,...point(goal)}))};
  });
 }

 get view(){return this.index;}
 get surfaces(){return this.views[this.index].surfaces;}
 get perpendicularSurfaces(){return this.views[(this.index+1)%4].surfaces;}
 get start(){return this.views[this.index].start;}
 get puzzles(){return this.views[this.index].puzzles;}

 blocks(){
  return this.surfaces.filter(({z,depth})=>Math.abs(this.z-z)<=depth/2+HALF).map(({block})=>block);
 }

 rotate(player:State,dir:-1|1){
  const previous=this.surfaces;
  // Antipodal views share the same physical wall faces. Horizontal ink
  // runs read in reverse along the deck when viewed from the other side.
  for(const [i,{block}] of previous.entries()){
   const other=this.views[(this.index+2)%4].surfaces[i].block;
   other.ink.left=block.ink.right.slice();
   other.ink.right=block.ink.left.slice();
   for(const face of ['top','bottom'] as const)other.ink[face]=block.ink[face].slice().reverse();
   other.trail={};
   for(const face of ['left','right','top','bottom'] as const){
    const cells=block.trail?.[face];
    if(!cells)continue;
    if(face==='left'||face==='right')other.trail[face==='left'?'right':'left']=new Set(cells);
    else other.trail[face]=new Set([...cells].map(cell=>block.ink[face].length-1-cell));
   }
  }
  const point=quarterTurn(player.x,this.z,dir);
  this.index=(this.index+dir+4)%4;
  this.z=point.z;
  player.x=point.x;
  player.vx=0;
  const ground=previous.findIndex(({block})=>block===player.ground);
  player.ground=this.surfaces[ground]?.block??null;
  player.wall=null;
  player.coatWall=undefined;
  player.ledgeHang=player.rollWall=null;
  player.charge=player.wallCoatDelay=0;
 }
}
