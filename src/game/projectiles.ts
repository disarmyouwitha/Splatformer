/** How shots and bombs look, and the line that shows where a bomb would go. */
import * as T from 'three';
import {BOMB_COST} from '../bomb';
import {moveBomb} from '../bomb-depth';
import {inkEffect} from '../chamber-art';
import {bombSolids} from '../sim/contacts';
import {room} from '../sim/level';
import {game,p,type Shot,type Thrown} from '../sim/state';
import {directBombHit,shownSpeed} from '../sim/weapons';
import {SplatBombModel} from '../splat-bomb-model';
import {cameraView,drawDepth} from './camera';
import {friendlyPalette} from './paint';
import {bombPreview,modelLook,scene} from './stage';

const drops=new Map<Shot,T.Mesh>(),bombs=new Map<Thrown,SplatBombModel>();
/** Takes away whatever is no longer in the air. Her own ink is drawn as a stream, in `paint.ts`. */
export function drawProjectiles(){
 for(const [shot,mesh] of drops)if(!game.shots.includes(shot)){
  scene.remove(mesh);mesh.geometry.dispose();(mesh.material as T.Material).dispose();drops.delete(shot);
 }
 for(const [bomb,model] of bombs)if(!game.bombs.includes(bomb)){model.dispose();bombs.delete(bomb);}
 for(const shot of game.shots){
  if(!shot.enemy)continue;
  let mesh=drops.get(shot);
  if(!mesh){drops.set(shot,mesh=inkEffect(true,'drop',.43,.25));scene.add(mesh);}
  mesh.position.set(shot.x,shot.y,shot.z);mesh.rotation.z=Math.atan2(shot.vy,shownSpeed(shot));
 }
 for(const b of game.bombs){
  let model=bombs.get(b);
  if(!model){bombs.set(b,model=new SplatBombModel(friendlyPalette,modelLook));scene.add(model.group);}
  model.update(b.x,b.y,b.roll,b.landed,b.fuse,b.onSurface);
  model.group.position.z=cameraView!=='side'?b.z:drawDepth();
 }
 bombPreview.group.position.z=drawDepth()-3.3;
 if(game.active&&!game.launch&&!p.dead&&game.bombPlan)
  bombPreview.show(game.bombPlan,b=>moveBomb(room,b,bombSolids),p.ink>=BOMB_COST,directBombHit,friendlyPalette);
 else bombPreview.hide();
}
