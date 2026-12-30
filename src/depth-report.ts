/** The last two seconds of her movement, kept so a depth bug can be copied, sent and played again. */
import type {Course} from './maps.ts';
import {player,type Block,type Face,type State} from './physics.ts';
import type {PhysicsTuning} from './physics-tuning.ts';
import {quarterTurn} from './quarter-turn.ts';
import {Room} from './room.ts';
import {advanceRunner,type LaneSearch,type Moves} from './runner-step.ts';

const KEPT=240;
type Ink={ink:Record<Face,number[]>;trail?:Partial<Record<Face,number[]>>}[];
/** Her state in plain data. Blocks are numbers, by their place in the level file, and anything else is -1. */
type Packed=Record<string,unknown>;
type Frame={moves:Moves;state:string;after?:string;shielded?:boolean;ink:Ink};
/** `state` and `ink` are only there when something other than her own step changed them. */
export type ReportFrame={moves:Moves;shielded?:boolean;state?:Packed;ink?:Ink};
export type DepthReport={course:Course;view:number;tuning:PhysicsTuning;frames:ReportFrame[];end:Packed;searches:LaneSearch[]};

const blockKeys=['ground','ledgeHang','rollWall','dropFrom'] as const,wallKeys=['wall','coatWall'] as const;
export function packState(room:Room,p:State):Packed{
 const number=(b?:Block|null)=>b&&room.surfaces.findIndex(s=>s.block===b);
 const packed:Packed={...p};
 for(const key of blockKeys)packed[key]=number(p[key]);
 const wall=(w:State['wall']|undefined)=>w&&{b:number(w.b),face:w.face};
 for(const key of wallKeys)packed[key]=wall(p[key]);
 packed.rollInput={...p.rollInput,lip:wall(p.rollInput.lip)};
 return packed;
}
export function unpackState(room:Room,packed:Packed):State{
 const block=(n:unknown)=>typeof n==='number'?room.surfaces[n]?.block??null:n;
 const wall=(w:unknown)=>{const at=w as {b:number;face:string}|null|undefined;return at&&{b:block(at.b),face:at.face};};
 const p:Packed={...structuredClone(packed)};
 for(const key of blockKeys)p[key]=block(p[key]);
 for(const key of wallKeys)p[key]=wall(p[key]);
 const roll=p.rollInput as {lip:unknown};roll.lip=wall(roll.lip);
 return Object.assign(player(),p);
}
const readInk=(room:Room):Ink=>room.surfaces.map(({block:{ink,trail}})=>({ink:structuredClone(ink),
 trail:trail&&Object.fromEntries(Object.entries(trail).map(([face,cells])=>[face,[...cells]]))}));
function writeInk(room:Room,ink:Ink){
 for(const [i,{ink:cells,trail}] of ink.entries()){
  const block=room.surfaces[i].block;
  Object.assign(block.ink,structuredClone(cells));
  block.trail=trail&&Object.fromEntries(Object.entries(trail).map(([face,at])=>[face,new Set(at)]));
 }
}

export class StepRecorder{
 private frames:Frame[]=[];
 private room?:Room;
 private view=0;
 private revision=-1;
 private ink:Ink=[];
 searches:LaneSearch[]=[];
 clear(){this.frames=[];this.searches=[];this.revision=-1;}
 before(room:Room,p:State,moves:Moves){
  // Numbers and ink cells belong to one view of one room, so a turn starts again.
  if(room!==this.room||room.view!==this.view)this.clear();
  this.room=room;this.view=room.view;
  if(room.inkRevision!==this.revision){this.revision=room.inkRevision;this.ink=readInk(room);}
  this.frames.push({moves:{...moves},state:JSON.stringify(packState(room,p)),ink:this.ink});
  if(this.frames.length>KEPT)this.frames.shift();
 }
 after(room:Room,p:State){
  const frame=this.frames.at(-1);
  if(frame){frame.after=JSON.stringify(packState(room,p));frame.shielded=p.spawnInk;}
 }
 heard(search:LaneSearch){
  const last=this.searches.at(-1);
  // Holding still against a wall asks the same question every step.
  if(last&&JSON.stringify(last)===JSON.stringify(search))return;
  this.searches.push(search);
  if(this.searches.length>8)this.searches.shift();
 }
 report(course:Course,tuning:PhysicsTuning,room:Room,p:State):DepthReport{
  const frames=this.frames.map(({moves,shielded,state,ink},i):ReportFrame=>{
   const before=this.frames[i-1];
   return {moves,shielded,...(before?.after!==state?{state:JSON.parse(state)}:{}),...(before?.ink!==ink?{ink}:{})};
  });
  return {course,view:room.view,tuning:{...tuning},frames,end:packState(room,p),searches:this.searches};
 }
}
/** Plays a report again, and returns her state after each step. Crates and doors are not in it. */
export function replay(report:DepthReport,watch?:(room:Room,p:State)=>void){
 const room=new Room(report.course),states:Packed[]=[];
 while(room.view!==report.view)room.rotate(player(),1);
 let p=player();
 for(const {moves,shielded,state,ink} of report.frames){
  if(state)p=unpackState(room,state);
  if(ink)writeInk(room,ink);
  advanceRunner(room,p,moves,{tuning:report.tuning,ready:()=>{if(shielded!==undefined)p.spawnInk=shielded;}});
  watch?.(room,p);
  states.push(packState(room,p));
 }
 return states;
}

/** Whose ink is really at this spot, whatever the view shows. Close, but it ignores the ragged edges of a stroke. */
export function inkInLane(room:Room,block:Block,face:Face,at:number,z:number){
 const platform=room.surfaces.findIndex(s=>s.block===block);
 if(platform<0)return 0;
 const flat=face==='top'||face==='bottom',along=flat?block.x+at:block.y+at;
 for(const mark of [...room.splats].reverse()){
  const turn=((room.view-mark.view)%4+4)%4;
  if(mark.platform!==platform||!flat&&turn%2)continue;
  if((!flat&&turn===2?mark.face==='left'?'right':'left':mark.face)!==face)continue;
  const spot=quarterTurn(mark.x,mark.z,turn),sideways=flat&&turn%2;
  const across=sideways?mark.width:mark.radius,deep=sideways?mark.radius:mark.width;
  if(Math.abs(along-(flat?spot.x:mark.y))<=across&&Math.abs(z-spot.z)<=deep)return mark.owner;
 }
 const start=room.surfaces[platform].initial[face];
 return start[Math.max(0,Math.min(start.length-1,Math.floor(at/.4)))]??0;
}
