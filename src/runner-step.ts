/** One step of the runner in a room. The game and the tests both move her with this, so they follow the same depth rules. */
import {step,type Block,type Input,type State} from './physics.ts';
import {DEFAULT_PHYSICS,type PhysicsTuning} from './physics-tuning.ts';
import type {Room} from './room.ts';
import {comeForward} from './fez-depth.ts';
import {besideBody,bodyHeight,canGrip,canLand,emergeDepth,followSupport,hasLowCeiling,inStandingLane,jumpCeilings,landingRoofs,
 passInFront,touchable,tryDrop,walkAroundWall,wallSwimContacts,type Tried} from './runner-depth.ts';

/** What the player asks for. The room answers every question about depth itself. */
export type Moves=Pick<Input,'move'|'up'|'down'|'fluid'|'jump'|'jumpPressed'|'jumpReleased'|'climbUp'|'surgeHeld'|'surgeReleased'>&
 {/** Down is held, so a jump drops to the floor below instead. */drop?:boolean};
/** Crates and doors. */
export type Props={bodies(depth:number):Block[];
 blocksSideStep(fromX:number,toX:number,y:number,height:number,fromZ:number,toZ:number):boolean};
const noProps:Props={bodies:()=>[],blocksSideStep:()=>false};
export type StepOptions={dt?:number;tuning?:Readonly<PhysicsTuning>;props?:Props;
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
  search('drop',p,explain,tried=>tryDrop(room,p,moves.fluid,props.bodies(p.z),!!tuning.fezDepth,tried));
 }
 if(!p.dropJumpHeld)return moves;
 p.dropJumpHeld=moves.jump;
 return {...moves,jump:false,jumpPressed:false,jumpReleased:false,surgeHeld:false,surgeReleased:false};
}
/** What she can touch from where she is, props included. A turn can leave her inside a crate as the view shows it. That one
    does not hold her. */
export const runnerContacts=(room:Room,p:State,props:Props=noProps,tuning:Readonly<PhysicsTuning>=DEFAULT_PHYSICS)=>
 [...touchable(room,p,!!tuning.fezDepth),...props.bodies(p.z).filter(b=>!(p.x>b.x+.05&&p.x<b.x+b.w-.05&&besideBody(b,p.y,bodyHeight(p))))];

/** Moves her on by one step. Returns the moves that counted. */
export function advanceRunner(room:Room,p:State,asked:Moves,options:StepOptions={}):Moves{
 const {dt=1/120,tuning=DEFAULT_PHYSICS,props=noProps,ready,explain}=options;
 const moves=drop(room,p,asked,options);
 if(moves.fluid)p.emergeForeground=false;
 else if(p.swimHeld&&p.fluid&&!p.dropJumpHeld)p.emergeForeground=emergeDepth(room,p)!==undefined;
 p.swimHeld=moves.fluid;
 const fez=!!tuning.fezDepth;
 const near=runnerContacts(room,p,props,tuning);
 ready?.(near);
 const input:Input={...moves,
  offDepth:b=>room.offDepth(b,p.z),
  inStandingLane:b=>inStandingLane(room,b,p.z),
  hasLowCeiling:()=>hasLowCeiling(room,p,fez),
  jumpCeilings:()=>jumpCeilings(room,p),
  canGrip:(b,face,height)=>canGrip(room,b,face,p,height),
  projectedWall:p.wall&&room.isProjectedLedge(p.wall.b)?p.wall.b:undefined};
 // The wall contacts already hold the climb's route, so only an ordinary move
 // asks where she can land and how to get around a wall.
 const climb=wallSwimContacts(room,p,input,depth=>props.bodies(depth),fez);
 // What is between her and the wall she holds still stops her.
 if(!fez)input.risesPast=b=>!climb?.includes(b)&&passInFront(room,p,b);
 const contacts=climb??(p.dropFrom?near.filter(b=>b!==p.dropFrom):near);
 if(!climb){
  input.canLand=b=>canLand(room,b,p);
  input.walkAround=(fromX,toX,height)=>!!search('walk around',p,explain,tried=>walkAroundWall(room,p,fromX,toX,height,
   (entry,lane)=>props.blocksSideStep(fromX,entry,p.y,height,p.z,lane),tried));
 }
 step(p,input,contacts,dt,tuning,climb?[]:landingRoofs(room,p,contacts),wall=>!climb&&passInFront(room,p,wall,fez));
 search('floor',p,explain,tried=>followSupport(room,p,tried));
 if(fez&&search('FEZ depth',p,explain,tried=>comeForward(room,p,depth=>props.bodies(depth),tried)))ready?.(runnerContacts(room,p,props,tuning));
 if(p.emergeForeground&&emergeDepth(room,p)===undefined)p.emergeForeground=false;
 return moves;
}
