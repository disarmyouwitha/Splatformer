import {inkShader,inkUniforms} from './ink-finish';
import * as T from 'three';
import type {InkFlight} from './ink-flight';
import {FRIENDLY_INK,type InkPalette} from './ink-palette';

// The paint simulation supplies one position and velocity per shot. Render the
// moving ink as a narrow, tapered liquid jet with a short-lived muzzle splash.
const MAX_SHOTS=32;
export type MuzzleSplash={x:number;y:number;dx:number;dy:number;amount:number};

const vertexShader=`
 varying vec2 world;
 void main(){
  vec4 pos=modelMatrix*vec4(position,1.);
  world=pos.xy;
  gl_Position=projectionMatrix*viewMatrix*pos;
 }
`;
const fragmentShader=inkShader+`
 uniform vec4 shots[${MAX_SHOTS}];
 uniform int count;
 uniform vec4 muzzle;
 uniform float muzzleAmount;
 uniform vec3 inkEdge;
 uniform vec3 inkBody;
 uniform vec3 inkLight;
 uniform float inkGlow;
 varying vec2 world;

 float merge(float a,float b,float k){
  float h=max(k-abs(a-b),0.)/k;
  return min(a,b)-h*h*k*.25;
 }
 float tapered(vec2 p,vec2 a,vec2 b,float r0,float r1){
  vec2 ab=b-a;
  float t=clamp(dot(p-a,ab)/max(dot(ab,ab),.0001),0.,1.);
  return length(p-a-ab*t)-mix(r0,r1,t);
 }
 void main(){
  float d=99.;
  float shine=0.;
  for(int i=0;i<${MAX_SHOTS};i++){
   if(i>=count)break;
   vec4 g=shots[i];
   float speed=length(g.zw);
   vec2 direction=speed>.01?g.zw/speed:vec2(1.,0.);
   vec2 delta=world-g.xy;
   vec2 local=vec2(dot(delta,direction),dot(delta,vec2(-direction.y,direction.x)));
   // Fast shots are sharp and stretched, falling ones contract into droplets.
   float lengthBehind=.10+min(.53,speed*.023);
   float thickness=.065+min(.018,speed*.0008);
   float shape=tapered(local,vec2(-lengthBehind,0.),vec2(.035,0.),.008,thickness);
   float lobe=tapered(local,vec2(-lengthBehind*.65,-.04),vec2(-.06,.028),.007,.04);
   shape=merge(shape,lobe,.045);
   vec2 shineOffset=vec2((local.x+.12)/.20,(local.y-.025)/.032);
   shine=max(shine,exp(-dot(shineOffset,shineOffset))*(1.-smoothstep(-.015,.005,shape)));
   d=merge(d,shape,.035);
  }
  if(muzzleAmount>0.){
   vec2 direction=muzzle.zw;
   vec2 delta=world-muzzle.xy;
   vec2 local=vec2(dot(delta,direction),dot(delta,vec2(-direction.y,direction.x)));
   float reach=.27+.37*(1.-muzzleAmount);
   float fan=.10+.09*(1.-muzzleAmount);
   float center=tapered(local,vec2(0.,0.),vec2(reach,0.),.065,.009);
   float upper=tapered(local,vec2(.01,.015),vec2(reach*.82,fan),.045,.005);
   float lower=tapered(local,vec2(.01,-.015),vec2(reach*.7,-fan*.85),.045,.005);
   float splash=merge(merge(center,upper,.04),lower,.04);
   splash+=.023*(1.-muzzleAmount);
   d=merge(d,splash,.035);
  }
  float aa=max(fwidth(d),.006);
  float alpha=1.-smoothstep(0.,aa,d);
  if(alpha<.01)discard;
  float inner=1.-smoothstep(-.032,-.006,d);
  vec3 color=mix(inkEdge,inkBody,inner);
  color=mix(color,inkLight,shine*.6);
  color=mix(color,inkLight,.36*inkGlow);
  color=finishInk(sRGBTransferEOTF(vec4(color,1.)).rgb,world);
  gl_FragColor=sRGBTransferOETF(vec4(color,alpha));
 }
`;

export class InkStream{
 readonly mesh:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>;
 private edge=new T.Color();
 private body=new T.Color();
 private light=new T.Color();
 private shots=Array.from({length:MAX_SHOTS},()=>new T.Vector4());
 constructor(glow={value:0}){
  this.mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
   vertexShader,fragmentShader,
   uniforms:{...inkUniforms,inkGlow:glow,shots:{value:this.shots},count:{value:0},muzzle:{value:new T.Vector4()},muzzleAmount:{value:0},
    inkEdge:{value:this.edge},inkBody:{value:this.body},inkLight:{value:this.light}},
   transparent:true,depthWrite:false,toneMapped:false
  }));
  this.mesh.visible=false;
  this.mesh.frustumCulled=false;
  this.mesh.renderOrder=2;
  this.setPalette(FRIENDLY_INK);
 }
 setPalette(palette:InkPalette){
  // The shader writes these colors directly as display RGB.
  this.edge.set(palette.body).convertLinearToSRGB();
  this.body.set(palette.top).convertLinearToSRGB();
  this.light.set(palette.light).convertLinearToSRGB();
 }
 update(shots:readonly InkFlight[],cx:number,cy:number,viewWidth:number,viewHeight:number,muzzle:MuzzleSplash|null){
  let count=0,minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const s of shots){
   if(count===MAX_SHOTS)break;
   if(Math.abs(s.x-cx)>viewWidth/2+1.5||Math.abs(s.y-cy)>viewHeight/2+1.5)continue;
   this.shots[count++].set(s.x,s.y,s.vx,s.vy);
   minX=Math.min(minX,s.x);minY=Math.min(minY,s.y);
   maxX=Math.max(maxX,s.x);maxY=Math.max(maxY,s.y);
  }
  if(muzzle){
   this.mesh.material.uniforms.muzzle.value.set(muzzle.x,muzzle.y,muzzle.dx,muzzle.dy);
   minX=Math.min(minX,muzzle.x);minY=Math.min(minY,muzzle.y);
   maxX=Math.max(maxX,muzzle.x);maxY=Math.max(maxY,muzzle.y);
  }
  this.mesh.material.uniforms.muzzleAmount.value=muzzle?.amount??0;
  this.mesh.material.uniforms.count.value=count;
  this.mesh.visible=count>0||!!muzzle;
  if(!this.mesh.visible)return;
  const margin=.9;
  this.mesh.position.set((minX+maxX)/2,(minY+maxY)/2,2.05);
  this.mesh.scale.set(maxX-minX+2*margin,maxY-minY+2*margin,1);
 }
}
