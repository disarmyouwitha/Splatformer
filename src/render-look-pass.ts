import * as T from 'three';
import {inklingOnly,type SavedLook} from './render-looks';

const fragmentShader=`
 uniform sampler2D colors;
 uniform sampler2D depths;
 uniform vec2 texel;
 uniform vec2 grid;
 uniform float ao;
 uniform float beams;
 uniform float pixels;
 uniform float dither;
 uniform float glow;
 varying vec2 uvScreen;
 float shadow(vec2 uv,float depth){
  float sum=0.;
  for(int i=0;i<12;i++){
   float n=float(i),angle=n*2.39996;
   vec2 offset=vec2(cos(angle),sin(angle))*texel*(3.+n*.75);
   float delta=depth-texture2D(depths,uv+offset).r;
   sum+=smoothstep(.0009,.004,delta)*(1.-smoothstep(.013,.037,delta));
  }
  return sum/12.;
 }
 float shaft(vec2 uv,float origin,float lean,float width){
  float x=abs(uv.x-origin-lean*(1.-uv.y));
  return (1.-smoothstep(width*.32,width,x))*pow(uv.y,.65);
 }
 void main(){
  vec2 cell=floor(uvScreen*grid);
  vec2 uv=pixels>0.? (cell+.5)/grid:uvScreen;
  vec3 col=texture2D(colors,uv).rgb;
  float depth=texture2D(depths,uv).r;
  if(ao>0.&&depth<.999)col*=1.-shadow(uv,depth)*ao*.85;
  if(beams>0.){
   float background=depth>.999?1.:.20;
   col+=beams*background*(shaft(uv,.28,.13,.105)*vec3(.42,.215,.081)+shaft(uv,.72,-.21,.12)*vec3(.39,.135,.22));
  }
  if(glow>0.){
   float halo=0.;
   for(int i=0;i<8;i++){
    float a=float(i)*.7854;
    vec3 tap=texture2D(colors,uv+vec2(cos(a),sin(a))*texel*7.).rgb;
    halo+=smoothstep(.11,.54,tap.r-max(tap.g,tap.b*.80));
   }
   col+=vec3(1.,.024,.24)*halo*.035*glow;
  }
  if(pixels>0.||dither>0.){
   vec3 rgb=sRGBTransferOETF(vec4(clamp(col,0.,1.),1.)).rgb;
   vec2 pattern=mod(pixels>0.?cell:floor(gl_FragCoord.xy/2.),4.);
   float threshold=fract(dot(mod(pattern,2.),vec2(.50,.75))+dot(floor(pattern/2.),vec2(.125,.1875)))-.5;
   float steps=dither>0.?7.:pixels<80.?10.:17.;
   rgb=clamp(floor(rgb*steps+.5+threshold*dither)/steps,0.,1.);
   col=sRGBTransferEOTF(vec4(rgb,1.)).rgb;
  }
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
 }
`;

export class RenderLookPass{
 private readonly target=new T.WebGLRenderTarget(1,1,{
  minFilter:T.NearestFilter,magFilter:T.NearestFilter,
  depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
 });
 private readonly size=new T.Vector2();
 private readonly screen=new T.Scene();
 private readonly camera=new T.Camera();
 private readonly uniforms={
  colors:{value:this.target.texture},depths:{value:this.target.depthTexture},
  texel:{value:new T.Vector2()},grid:{value:new T.Vector2()},
  ao:{value:0},beams:{value:0},pixels:{value:0},dither:{value:0},glow:{value:0}
 };
 constructor(){
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
   uniforms:this.uniforms,depthTest:false,depthWrite:false,toneMapped:false,
   vertexShader:'varying vec2 uvScreen;void main(){uvScreen=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader
  }));
  quad.frustumCulled=false;
  this.screen.add(quad);
 }
 render(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,look:SavedLook){
  if(inklingOnly(look.preset)||!look.ao&&!look.beams&&!look.pixels&&!look.dither&&!look.glow){renderer.render(scene,camera);return;}
  const {x:w,y:h}=renderer.getDrawingBufferSize(this.size);
  if(!w||!h)return;
  if(w!==this.target.width||h!==this.target.height)this.target.setSize(w,h);
  this.uniforms.texel.value.set(1/w,1/h);
  const cells=look.pixels||h;
  this.uniforms.grid.value.set(Math.max(1,Math.round(cells*w/h)),cells);
  this.uniforms.ao.value=look.ao;
  this.uniforms.beams.value=look.beams;
  this.uniforms.pixels.value=look.pixels;
  this.uniforms.dither.value=look.dither;
  this.uniforms.glow.value=look.glow;
  renderer.setRenderTarget(this.target);
  renderer.render(scene,camera);
  renderer.setRenderTarget(null);
  renderer.render(this.screen,this.camera);
 }
}
