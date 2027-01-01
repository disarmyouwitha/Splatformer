// Block editor for Four Corners. It writes the game's own course data, so playtests run the real runner and ink.
import './corner-editor.css';
import {Compass} from './compass.ts';
import {fitCanvas} from './fit-canvas.ts';
import {moveCamera} from './editor/camera.ts';
import {monsters,heading,look,canvas,renderer,aimFlat,aimOrbit,scene} from './editor/view.ts';
import {ed} from './editor/state.ts';
import {gizmo} from './editor/surfaces.ts';
import {load} from './editor/saving.ts';
import './editor/build.ts';
import './editor/pointer.ts';
import './editor/panel.ts';

const compass=new Compass(document.getElementById('stage')!);
let before=performance.now();
function frame(now:number){
 moveCamera(Math.min(.05,(now-before)/1000));before=now;
 monsters.animate(now/1000,heading(),ed.flat?look.zoom/40:look.distance/60);
 compass.point(heading());
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(w&&h){
  fitCanvas(renderer);
  const camera=ed.flat?aimFlat(w/h):aimOrbit(w/h);
  gizmo.camera=camera;
  renderer.render(scene,camera);
 }
 requestAnimationFrame(frame);
}
void load();
requestAnimationFrame(frame);
