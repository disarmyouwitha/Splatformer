/** One step of the runner in a room. The game and the tests both move her with this, so they follow the same depth rules. */
import {step,type Block,type Input,type State} from './physics.ts';
import {DEFAULT_PHYSICS,type PhysicsTuning} from './physics-tuning.ts';
import type {Room} from './room.ts';
import {canGrip,canLand,emergeDepth,followSupport,hasLowCeiling,inStandingLane,jumpCeilings,landingRoofs,
 passInFront,touchable,tryDrop,walkAroundWall,wallSwimContacts} from './runner-depth.ts';

/** What the player asks for. The room answers every question about depth itself. */
export type Moves=Pick<Input,'move'|'up'|'down'|'fluid'|'jump'|'jumpPressed'|'jumpReleased'|'climbUp'|'surgeHeld'|'surgeReleased'>&
 {/** Down is held, so a jump drops to the floor below instead. */drop?:boolean};
/** Crates and doors. */
export type Props={bodies(depth:number):Block[];
 blocksSideStep(fromX:number,toX:number,y:number,height:number,fromZ:number,toZ:number):boolean};
const noProps:Props={bodies:()=>[],blocksSideStep:()=>false};
export type StepOptions={dt?:number;tuning?:Readonly<PhysicsTuning>;props?:Props;
 /** Called once a drop is settled, with what she can touch, just before she moves. */
 ready?:(contacts:Block[])=>void};

/** Down and jump leave the floor. That jump does nothing else until it is let go. */
function drop(room:Room,p:State,moves:Moves,props:Props):Moves{
 if(moves.drop&&!moves.up&&p.ground&&moves.jumpPressed){
  p.dropJumpHeld=true;
  tryDrop(room,p,moves.fluid,props.bodies(p.z));
 }
 if(!p.dropJumpHeld)return moves;
 p.dropJumpHeld=moves.jump;
 return {...moves,jump:false,jumpPressed:false,jumpReleased:false,surgeHeld:false,surgeReleased:false};
}
/** What she can touch from where she is, props included. */
export const runnerContacts=(room:Room,p:State,props:Props=noProps)=>[...touchable(room,p),...props.bodies(p.z)];

/** Moves her on by one step. Returns the moves that counted. */
export function advanceRunner(room:Room,p:State,asked:Moves,
 {dt=1/120,tuning=DEFAULT_PHYSICS,props=noProps,ready}:StepOptions={}):Moves{
 const moves=drop(room,p,asked,props);
 if(moves.fluid)p.emergeForeground=false;
 else if(p.swimHeld&&p.fluid&&!p.dropJumpHeld)p.emergeForeground=emergeDepth(room,p)!==undefined;
 p.swimHeld=moves.fluid;
 const near=runnerContacts(room,p,props);
 ready?.(near);
 const input:Input={...moves,
  offDepth:b=>room.offDepth(b,p.z),
  inStandingLane:b=>inStandingLane(room,b,p.z),
  hasLowCeiling:()=>hasLowCeiling(room,p),
  jumpCeilings:()=>jumpCeilings(room,p),
  canGrip:(b,face,height)=>canGrip(room,b,face,p,height),
  projectedWall:p.wall&&room.isProjectedLedge(p.wall.b)?p.wall.b:undefined};
 // The wall contacts already hold the climb's route, so only an ordinary move
 // asks where she can land and how to get around a wall.
 const climb=wallSwimContacts(room,p,input,depth=>props.bodies(depth));
 const contacts=climb??(p.dropFrom?near.filter(b=>b!==p.dropFrom):near);
 if(!climb){
  input.canLand=b=>canLand(room,b,p);
  input.walkAround=(fromX,toX,height)=>walkAroundWall(room,p,fromX,toX,height,
   (entry,lane)=>props.blocksSideStep(fromX,entry,p.y,height,p.z,lane),!!tuning.minimizeDepthShift);
 }
 step(p,input,contacts,dt,tuning,climb?[]:landingRoofs(room,p,contacts),wall=>!climb&&passInFront(room,p,wall));
 followSupport(room,p);
 if(p.emergeForeground&&emergeDepth(room,p)===undefined)p.emergeForeground=false;
 return moves;
}
