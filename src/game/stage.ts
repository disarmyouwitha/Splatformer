/** The renderer, the scene, its lights and everything that stands in it for good. */
import {SupportSilhouette} from '../support-silhouette';
import {RaivoSpawn} from '../raivo-spawn';
import {ChamberBackdrop} from '../chamber-art';
import * as T from 'three';
import {avatar,cube} from '../actors';
import {BombPreview} from '../bomb-preview';
import {DamageVeil} from '../damage-fx';
import {basic} from '../art';
import {ModelLook} from '../model-look';
import {el} from './page';

export const canvas=el('view') as HTMLCanvasElement;
export const deathEffect=new RaivoSpawn(canvas);
export const damageVeil=new DamageVeil(el('damage-veil') as HTMLCanvasElement);
export const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,stencil:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));
renderer.outputColorSpace=T.SRGBColorSpace;
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.05;
export const modelLook=new ModelLook();
export const scene=new T.Scene();
export const silhouette=new SupportSilhouette();
scene.add(silhouette.group);
scene.background=new T.Color(0x293d50);
export const sideCamera=new T.OrthographicCamera(-14,14,8,-8,.1,140);
export const overviewCamera=new T.OrthographicCamera(-14,14,8,-8,.1,140);
const ambient=new T.HemisphereLight(0xd7ecff,0x405074,2.3);
scene.add(ambient);
const key=new T.DirectionalLight(0xffe4bd,3.2);
key.position.set(-9,15,12);
scene.add(key);
const rim=new T.DirectionalLight(0x70ebff,2.3);
rim.position.set(5,6,-9);
scene.add(rim);
const bg=new T.Group();
scene.add(bg);
export function batch(g:T.Group){
 const sets=new Map<string,T.Mesh[]>();
 for(const child of [...g.children]){
  if(!(child instanceof T.Mesh)||Array.isArray(child.material))continue;
  const k=child.geometry.uuid+child.material.uuid;
  const a=sets.get(k)||[];
  a.push(child);
  sets.set(k,a);
 }
 for(const a of sets.values()){
  if(a.length<2)continue;
  const inst=new T.InstancedMesh(a[0].geometry,a[0].material,a.length);
  a.forEach((m,i)=>{m.updateMatrix();inst.setMatrixAt(i,m.matrix);g.remove(m);});
  inst.computeBoundingSphere();
  g.add(inst);
 }
}
export const teal=basic(0x17d8b9),trim=basic(0x2e253e);
const stripe=basic(0xf4d05a);
export const chamber=new ChamberBackdrop();
bg.add(chamber.root);
export const surveyWater=new T.Mesh(new T.PlaneGeometry(260,260),new T.ShaderMaterial({
 vertexShader:`varying vec2 deck;void main(){deck=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec2 deck;void main(){
  float bands=.5+.5*sin(deck.x*.62+deck.y*.32+sin(deck.y*.55)*.8);
  float ripples=pow(.5+.5*sin(deck.y*2.35+deck.x*1.4+sin(deck.x*.74)),18.);
  float light=max(0.,1.-length(deck)*.022);
  gl_FragColor=vec4(vec3(.075,.16,.21)+light*.04+bands*.017+ripples*.023,1.);
 }`
}));
surveyWater.rotation.x=-Math.PI/2;
surveyWater.visible=false;
scene.add(surveyWater);
export const floorHaz=cube(basic(0x142837),48,-5.3,-1,130,.4,10);
scene.add(floorHaz);
export const hazard=new T.Group();
scene.add(hazard);
for(let i=0;i<48;i++){const x=i*2.7-12;const s=cube(stripe,x,-5.04,3,.95,.025,.36);s.rotation.y=.45;hazard.add(s);}
batch(hazard);
export const actors=avatar(true);
/** Things built in the world, as the first view sees it. Turning the room turns this. */
export const world=new T.Group();
scene.add(world);
/** Things placed for the view being shown. */
export const group=new T.Group();
scene.add(group);
scene.add(actors.group);
export const bombPreview=new BombPreview();
bombPreview.group.position.z=-3.3;
scene.add(bombPreview.group);
