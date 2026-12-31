/** Which level is being played: opening one, the super jump to the next, and the end of the campaign. */
import {landingSettleTime,launchLegTime,launchOffset} from '../launch-timing.ts';
import {BONUS,courses,nextCampaignCourse,type Course} from '../maps.ts';
import {updateContacts} from './contacts.ts';
import {spawnEnemy} from './enemies.ts';
import {course,exitGoal,placePlayer,room,setLevel} from './level.ts';
import {releaseRunner,respawn} from './respawn.ts';
import {announce,burst,game,p,toast} from './state.ts';
import {clearProjectiles} from './weapons.ts';

let levels:readonly Course[]=courses;
/** The page may have newer levels than the ones built in. */
export function setLevels(list:readonly Course[]){levels=list;}

/** Opens a level from its file, with her at the start. */
function openLevel(index:number){
 game.courseIndex=index;
 game.checkpoint=game.deaths=game.elapsed=game.launchCharge=0;
 setLevel(levels[index]);
 const {x,y,z}=room.start;
 placePlayer(x,y,z);
 updateContacts();
 game.enemies=course().enemies.map(spawn=>spawnEnemy(spawn));
 clearProjectiles();
 announce({type:'opened'});
}
/** Starts a level afresh. */
export function startLevel(index=game.courseIndex){
 game.launch=null;game.complete=false;
 openLevel(index);
 respawn();
}
/** The level is beaten: she jumps off the exit pad. */
export function startLaunch(){
 const exit=exitGoal();
 if(!exit)return;
 const {x,y}=exit,next=nextCampaignCourse(levels,game.courseIndex);
 game.launch={x,y,time:0,arriving:false};
 announce({type:'launch'});
 burst(x,y+.18);
 game.checkpoint=course().puzzles.length;
 releaseRunner();clearProjectiles();
 toast(game.courseIndex===BONUS?'BONUS LEVEL CLEARED':next<0||next===BONUS?'CAMPAIGN CLEARED':'COURSE CLEARED — SQUID JUMP!');
}
/** Flies her out of one level and into the next. */
export function updateLaunch(dt:number){
 const {launch}=game;
 if(!launch)return;
 launch.time+=dt;
 const {x,y,vx,vy}=launchOffset(launch.time,launch.arriving);
 p.x=launch.x+x;p.y=launch.y+y;
 p.vx=vx;p.vy=vy;
 p.fluid=true;p.facing=1;
 p.ground=null;p.wall=null;
 if(launch.time<launchLegTime)return;
 if(launch.arriving){
  p.fluid=false;
  p.vx=p.vy=0;
  if(launch.time<launchLegTime+landingSettleTime)return;
  game.launch=null;
  game.invuln=.6;
  releaseRunner();
  announce({type:'landed'});
  toast(game.courseIndex===BONUS?'BONUS LEVEL · '+course().name.replace(/^\d+ · /,''):course().name);
  return;
 }
 const next=nextCampaignCourse(levels,game.courseIndex);
 if(next<0){
  game.launch=null;
  game.complete=true;game.active=false;
  announce({type:'finished'});
  return;
 }
 openLevel(next);
 const {start}=room;
 game.launch={x:start.x,y:start.y,time:0,arriving:true};
 placePlayer(start.x-3.4,start.y+7.6,start.z);
 p.fluid=true;
 announce({type:'arriving'});
}
