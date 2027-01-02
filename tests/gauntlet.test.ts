import test from 'node:test';
import assert from 'node:assert/strict';
import type {Course} from '../src/maps.ts';
import {player} from '../src/physics.ts';
import {DEFAULT_PHYSICS} from '../src/physics-tuning.ts';
import {Room} from '../src/room.ts';
import {bodyHeight,ceilingPush,clearTrack,hiderOf} from '../src/runner-depth.ts';
import {advanceRunner} from '../src/runner-step.ts';

/** The same numbers every time, so a failure can be played again. */
function dice(seed:number){
 const next=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 return {next,below:(n:number)=>Math.floor(next()*n)};
}
/** A floor, with boxes, ledges and towers of whole blocks on and above it. */
function world({next,below}:ReturnType<typeof dice>){
 const boxes=Array.from({length:4+below(8)},()=>{
  const width=1+below(5),height=1+below(4),depth=1+below(4);
  return [-7+below(14),(next()<.5?0:below(5))+height,width,height,null,null,-5+below(10)+depth%2/2,depth,{topOnly:next()<.5}];
 });
 return new Room({name:'Gauntlet',square:true,start:{x:0,y:0},puzzles:[],enemies:[],
  platforms:[[-6,0,12,1,null,null,0,4+below(6)],...boxes]} as unknown as Course);
}

test('catching a top-only edge with Up never takes her to its hidden side, in the air either',()=>{
 for(const air of [false,true])for(const covered of [false,true]){
  // A painted ledge at head height, so she shows with her head in it. A box stands right beyond it.
  const room=new Room({name:'Edge',square:true,start:{x:0,y:0},puzzles:[],enemies:[],platforms:[[-6,0,12,1,null,null,0,12],
   [0,2,1,1.6,null,null,0,2,{topOnly:true}],...(covered?[[1,2,2,2,null,null,0,2,{topOnly:true}]]:[])]} as unknown as Course);
  for(const face of ['left','right'] as const)room.surfaces[1].block.ink[face].fill(1);
  const p=player(.6,air?.05:0);p.fluid=true;p.ground=air?null:room.surfaces[0].block;
  advanceRunner(room,p,{move:0,up:true,climbUp:true,down:false,drop:false,fluid:true,jump:false,jumpPressed:false,jumpReleased:false});
  assert.ok(Math.abs(p.x-(covered?.6:1.39))<.01,`in the air ${air}, covered ${covered}: ${p.x}`);
 }
});

/** Worlds that once broke a rule: a silhouette changing depth, or a climb that ended standing on air. */
const seeds=[[100090,100099,100160,100182,100213,300013],[100001,100007,100011,100013,100025,100073]];
for(const fezDepth of [0,1])for(const seed of seeds[fezDepth])test(`random worlds, walls, rolls and turns never break the depth rules, with FEZ depth ${fezDepth?'on':'off'}, from ${seed}`,()=>{
 const roll=dice(seed),{next,below}=roll,fez=!!fezDepth,tuning={...DEFAULT_PHYSICS,fezDepth};
 for(let run=0;run<12;run++){
  const room=world(roll);
  for(let i=below(4);i>0;i--)room.rotate(player(),1);
  const from=room.surfaces[below(room.surfaces.length)],p=player(from.block.x+next()*from.block.w,from.block.y+from.block.h);
  p.z=from.back+Math.min(.39,from.depth/2)+next()*Math.max(0,from.depth-.78);p.ground=from.block;
  if(!clearTrack(room,p,from,p.x,p.z)||hiderOf(room,p,bodyHeight(p),true)||ceilingPush(room,p,[])!==undefined)continue;
  for(const {block,z} of room.surfaces)for(const face of ['left','right','top'] as const)
   if(next()<.4)room.splat(block,face,(face==='top'?block.w:block.h)/2,z,9,9,1);
  let hidden=0,off=0,move=0,fluid=false,jump=false,down=false,up=false;
  for(let i=0;i<500&&p.y>-4;i++){
   const at=i%40;
   if(!at){const d=next();move=below(3)-1;fluid=next()<.5;jump=next()<.5;down=d<.15;up=d>.6;}
   if(next()<.006){room.rotate(p,next()<.5?1:-1);hidden=off=0;}
   const {z}=p,silhouette=!!p.turned&&!!hiderOf(room,p,bodyHeight(p),fez),held=jump&&at>4&&at<36;
   advanceRunner(room,p,{move,up,climbUp:up,down,drop:down,fluid,jump:held,jumpPressed:jump&&at===5,jumpReleased:jump&&at===36,
    surgeHeld:held,surgeReleased:jump&&at===36},{tuning});
   const where=`run ${run}, step ${i}: ${p.x}, ${p.y}, ${p.z}`,hider=hiderOf(room,p,bodyHeight(p),fez),floor=room.surfaceOf(p.ground);
   assert.ok([p.x,p.y,p.z,p.vx,p.vy].every(Number.isFinite),where);
   if(silhouette&&hider&&p.turned)assert.equal(p.z,z,'a silhouette keeps her depth, '+where);
   // The step she lands or rounds a corner on may still be settling.
   hidden=floor&&hider&&!p.turned?hidden+1:0;off=floor&&!room.containsDepth(floor,p.z)?off+1:0;
   assert.ok(hidden<3,'hidden without a turn, '+where);assert.ok(off<3,'standing on air, '+where);
  }
 }
});
