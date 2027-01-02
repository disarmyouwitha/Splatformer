/** One step of the runner in a room. The game and the tests both move her with this, so they follow the same depth rules. */
import {HALF,HEIGHT,SWIM_HEIGHT,step,type Block,type Input,type State} from './physics.ts';
import {DEFAULT_PHYSICS,type PhysicsTuning} from './physics-tuning.ts';
import type {Room} from './room.ts';
import type {Surface} from './room-shape.ts';
import {stayVisible} from './fez-depth.ts';
import {acrossBody,besideBody,bodyHeight,canGrip,canLand,emergeDepth,staySupported,ceilingPush,lowCeilings,hiderOf,hidesMove,inBackground,laneContacts,inStandingLane,jumpCeilings,landingRoofs,landsOnFloor,
 stopsAtSide,stopsHead,touchable,tryDrop,walkAroundWall,walkBehind,wallSwimContacts,depthRules,type DepthRules,type Tried} from './runner-depth.ts';

/** What the player asks for. The room answers every question about depth itself. */
export type Moves=Pick<Input,'move'|'up'|'down'|'fluid'|'jump'|'jumpPressed'|'jumpReleased'|'climbUp'|'surgeHeld'|'surgeReleased'>&
 {/** Down is held, so a jump drops to the floor below instead. */drop?:boolean};
/** Crates and doors. `bodies` are solid on every side, and `ledges` are the crates that are only solid on top. */
export type Props={bodies(depth:number):Block[];readonly ledges?:readonly Surface[];
 blocksSideStep(fromX:number,toX:number,y:number,height:number,fromZ:number,toZ:number):boolean};
/** Whether a crate or door stands where she would be at a depth. */
const takenBy=(props:Props,p:State)=>(z:number)=>props.bodies(z).some(b=>b!==p.ground&&acrossBody(b,p.x)&&besideBody(b,p.y,bodyHeight(p)));
/** With FEZ depth on, whether she could come out in front of what would cover her at `x`, standing up or as she is. */
const comesOut=(room:Room,p:State,props:Props,fez:DepthRules,x=p.x,fluid=p.fluid)=>{
 const there={...p,x,fluid,turned:false};
 return stayVisible(room,there,takenBy(props,there),undefined,fez);
};
/** The room with the top-only crates as blocks of its own, so that one set of rules covers them all. It is only for
    asking where she can go. Ink and turns belong to the room itself. */
export function withLedges(room:Room,props:Props):Room{
 const {ledges}=props;
 return ledges?.length&&!Object.hasOwn(room,'surfaces')?Object.create(room,{surfaces:{value:[...room.surfaces,...ledges]}}):room;
}
const noProps:Props={bodies:()=>[],blocksSideStep:()=>false};
export type StepOptions={dt?:number;/** How far she gets on the ground before a monster stops her. */monsterAhead?:Input['monsterAhead'];tuning?:Readonly<PhysicsTuning>;props?:Props;
 /** Called once a drop is settled, with what she can touch, just before she moves. With FEZ depth on, it is called
     again if the step ends by moving her to another lane. */
 ready?:(contacts:Block[])=>void;
 /** Hears about every search for a lane. For the depth debug view. */
 explain?:(search:LaneSearch)=>void};
/** One search for a lane: where she was, where she went if it worked, and the lanes that were turned down. */
export type LaneSearch={move:'walk around'|'drop'|'floor'|'FEZ depth'|'turn';from:number;to?:number;tried:{z:number;why:string}[]};

function search(move:LaneSearch['move'],p:State,explain:StepOptions['explain'],look:(tried?:Tried)=>boolean|void){
 if(!explain)return look();
 const from=p.z,tried:LaneSearch['tried']=[],found=look((z,why)=>tried.push({z,why}));
 if(found||p.z!==from||tried.length)explain({move,from,to:found||p.z!==from?p.z:undefined,tried});
 return found;
}

/** Down and jump leave the floor. That jump does nothing else until it is let go. */
function drop(room:Room,p:State,moves:Moves,{tuning=DEFAULT_PHYSICS,props=noProps,explain}:StepOptions):Moves{
 if(moves.drop&&!moves.up&&p.ground&&moves.jumpPressed){
  p.dropJumpHeld=true;
  search('drop',p,explain,tried=>tryDrop(room,p,moves.fluid,props.bodies(p.z),depthRules(tuning.fezDepth),tried));
 }
 if(!p.dropJumpHeld)return moves;
 p.dropJumpHeld=moves.jump;
 return {...moves,jump:false,jumpPressed:false,jumpReleased:false,surgeHeld:false,surgeReleased:false};
}
/** What she can touch from where she is, props included. A turn can leave her inside a crate as the view shows it. That one
    does not hold her. */
export const runnerContacts=(room:Room,p:State,props:Props=noProps,tuning:Readonly<PhysicsTuning>=DEFAULT_PHYSICS)=>
 [...touchable(withLedges(room,props),p,depthRules(tuning.fezDepth)),...props.bodies(p.z).filter(b=>!(p.x>b.x+.05&&p.x<b.x+b.w-.05&&besideBody(b,p.y,bodyHeight(p))))];

/** Walks something on a floor from where it stands to `toX`, by her rules for walls in this mode: in front of them, or with depth
    real behind where some of her would show, or stopped at their side. Returns how far it gets, and moves it to another lane if it
    has to. Monsters use this, so that walls mean the same to them as to her. */
export function walkTo(room:Room,p:State,toX:number,fez:DepthRules,props:Props=noProps){
 room=withLedges(room,props);
 const height=bodyHeight(p),fromX=p.x,way=Math.sign(toX-fromX);
 // With nothing beside it or just ahead, at any depth, there is nothing to work out.
 const lo=Math.min(fromX,toX)-HALF-.05,hi=Math.max(fromX,toX)+HALF+.05;
 const near=(b:Block)=>b.x<hi&&b.x+b.w>lo&&besideBody(b,p.y,height);
 if(!way||!room.surfaces.some(s=>!s.ghost&&near(s.block))&&!props.bodies(p.z).some(near)){p.x=toX;return toX;}
 p.turned=!!hiderOf(room,p,height,fez);
 const background=inBackground(room,p,fez),contacts=background?[...laneContacts(room,p),...props.bodies(p.z)]:runnerContacts(room,p,props,{...DEFAULT_PHYSICS,fezDepth:fez==='final'?2:Number(fez)});
 const blocked=(entry:number,lane:number)=>props.blocksSideStep(fromX,entry,p.y,height,p.z,lane);
 if(!background&&!walkAroundWall(room,p,fromX,toX,height,blocked)&&fez!==true)walkBehind(room,p,fromX,toX,height,blocked,undefined,fez);
 const escapes=(x:number)=>!!fez&&!background&&comesOut(room,p,props,fez,x);
 for(const b of contacts){
  if(b===p.ground||!besideBody(b,p.y,height))continue;
  const edge=way>0?b.x-HALF:b.x+b.w+HALF;
  // Only a side that is still ahead stops it.
  if((edge-fromX)*way<-.02||(toX-edge)*way<0)continue;
  const stops=b.topOnly?stopsAtSide(room,p,b,height,fromX,fez)&&!escapes(edge+way*.02):stopsAtSide(room,p,b,height,fromX,fez);
  if(stops)toX=edge;
 }
 if(hidesMove(room,p,fromX,toX,height,fez)&&!escapes(toX))toX=fromX;
 p.x=toX;
 if(fez)stayVisible(room,p,takenBy(props,p),undefined,fez);
 return toX;
}

/** Moves her on by one step. Returns the moves that counted. */
export function advanceRunner(level:Room,p:State,asked:Moves,options:StepOptions={}):Moves{
 const {dt=1/120,tuning=DEFAULT_PHYSICS,props=noProps,ready,explain,monsterAhead}=options;
 const room=withLedges(level,props);
 const moves=drop(room,p,asked,options),fez=depthRules(tuning.fezDepth);
 level.feelFrom(p.z);
 if(moves.fluid)p.emergeForeground=false;
 else if(p.swimHeld&&p.fluid&&!p.dropJumpHeld)p.emergeForeground=emergeDepth(room,p,fez)!==undefined;
 p.swimHeld=moves.fluid;
 const background=inBackground(room,p,fez);
 // In the flat view nothing may cover her, unless she can come out in front of it.
 const ceilings=()=>lowCeilings(room,p,!!fez&&!background,()=>!!hiderOf(room,p,HEIGHT,fez)&&!comesOut(room,p,props,fez,p.x,false));
 // With no room to stand, she drops to the next floor as with Down + jump. Otherwise she is a squid until the ceiling has pushed
 // her out to the side, or for good if it cannot.
 if(p.ground&&!moves.fluid&&!p.dropFrom&&ceilings().length)
  p.fluid=!search('drop',p,explain,tried=>tryDrop(room,p,false,props.bodies(p.z),fez,tried));
 const inAir=!p.ground;
 const near=background?[...laneContacts(room,p),...props.bodies(p.z)]:runnerContacts(room,p,props,tuning);
 const taken=takenBy(props,p);
 ready?.(near);
 const input:Input={...moves,
  monsterAhead,
  offDepth:b=>room.offDepth(b,p.z),
  ceilingPush:()=>{
   const low=ceilings();
   return low.length?ceilingPush(room,p,low,near.filter(b=>b!==p.ground&&!b.topOnly&&besideBody(b,p.y,SWIM_HEIGHT)&&
    (background||!room.surfaceOf(b)||stopsAtSide(room,p,b,SWIM_HEIGHT,p.x,fez)))):undefined;
  },
  jumpCeilings:()=>background?[]:jumpCeilings(room,p),
  canGrip:(b,face,height)=>canGrip(room,b,face,p,height),
  projectedWall:p.wall&&room.isProjectedLedge(p.wall.b)?p.wall.b:undefined};
 // The wall contacts already hold the climb's route, so only an ordinary move
 // asks where she can land and how to get around a wall.
 const route=wallSwimContacts(room,p,input,depth=>props.bodies(depth),fez);
 const climb=background?route?.filter(b=>b===p.wall?.b||inStandingLane(room,b,p.z)):route;
 const atHerDepth=(b:Block)=>{const s=room.surfaceOf(b);return !s||room.containsDepth(s,p.z);};
 const contacts=climb??(p.dropFrom?near.filter(b=>b!==p.dropFrom):near);
 // A floor at another depth only takes her from the air. A silhouette stays at her own.
 input.canLand=b=>atHerDepth(b)&&(!!climb||landsOnFloor(room,p,b,fez,inAir,taken))||
  !background&&(climb?inAir:canLand(room,b,p))&&landsOnFloor(room,p,b,fez,inAir,taken);
 if(!climb){
  input.walkAround=(fromX,toX,height)=>{
   if(background)return false;
   const blocked=(entry:number,lane:number)=>props.blocksSideStep(fromX,entry,p.y,height,p.z,lane);
   return !!search('walk around',p,explain,tried=>walkAroundWall(room,p,fromX,toX,height,blocked,tried)||
    fez!==true&&walkBehind(room,p,fromX,toX,height,blocked,tried,fez));
  };
 }
 // With FEZ depth on, she may come out in front instead, on a floor the walk around could not reach.
 const escapes=(x:number)=>!!fez&&!background&&comesOut(room,p,props,fez,x);
 input.stopsAtSide=(b,height,fromX)=>b.topOnly
  ?stopsAtSide(room,p,b,height,fromX,fez)&&!escapes(Math.max(b.x-HALF+.02,Math.min(b.x+b.w+HALF-.02,p.x)))
  :!!climb||stopsAtSide(room,p,b,height,fromX,fez);
 // What is between her and the wall she holds still stops her.
 input.stopsHead=(b,y,height)=>stopsHead(room,p,b,y,height,fez,climb?.includes(b));
 if(!climb)input.hidesMove=(fromX,toX,height)=>hidesMove(room,p,fromX,toX,height,fez)&&!escapes(toX);
 input.hidesGrab=(x,height)=>!!hiderOf(room,{...p,x},height,fez)&&!hiderOf(room,p,height,fez);
 // Background mode, after a turn, ends once she shows.
 if(p.turned&&p.ground&&!hiderOf(room,p,bodyHeight(p),fez))p.turned=false;
 step(p,input,contacts,dt,tuning,climb||background?[]:landingRoofs(room,p,contacts));
 search('floor',p,explain,tried=>staySupported(room,p,tried,fez,inAir,taken));
 if(fez&&search('FEZ depth',p,explain,tried=>stayVisible(room,p,taken,tried,fez)))ready?.(runnerContacts(room,p,props,tuning));
 if(p.emergeForeground&&emergeDepth(room,p,fez)===undefined)p.emergeForeground=false;
 level.feelFrom(p.z);
 return moves;
}
