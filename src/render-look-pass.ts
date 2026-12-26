import * as T from 'three';
import {modelDitherPreset,type SavedLook} from './render-looks';

const fragmentShader=`
 uniform sampler2D colors;
 uniform sampler2D depths;
 uniform vec2 texel;
 uniform float ao;
 uniform float beams;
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
  vec2 uv=uvScreen;
  vec3 col=texture2D(colors,uv).rgb;
  float depth=texture2D(depths,uv).r;
  if(ao>0.&&depth<.999)col*=1.-shadow(uv,depth)*ao*.85;
  if(beams>0.){
   float background=depth>.999?1.:.20;
   col+=beams*background*(shaft(uv,.28,.13,.105)*vec3(.42,.215,.081)+shaft(uv,.72,-.21,.12)*vec3(.39,.135,.22));
  }
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
 }
`;

function depthStencilTexture(){
 const texture=new T.DepthTexture(1,1,T.UnsignedInt248Type);
 texture.format=T.DepthStencilFormat;
 return texture;
}

export class RenderLookPass{
 private readonly target=new T.WebGLRenderTarget(1,1,{
  minFilter:T.NearestFilter,magFilter:T.NearestFilter,
  stencilBuffer:true,
  depthTexture:depthStencilTexture()
 });
 private readonly size=new T.Vector2();
 private readonly screen=new T.Scene();
 private readonly camera=new T.Camera();
 private readonly uniforms={
  colors:{value:this.target.texture},depths:{value:this.target.depthTexture},
  texel:{value:new T.Vector2()},
  ao:{value:0},beams:{value:0},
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
  if(modelDitherPreset(look.preset)||!look.ao&&!look.beams){renderer.render(scene,camera);return;}
  const {x:w,y:h}=renderer.getDrawingBufferSize(this.size);
  if(!w||!h)return;
  if(w!==this.target.width||h!==this.target.height)this.target.setSize(w,h);
  this.uniforms.texel.value.set(1/w,1/h);
  this.uniforms.ao.value=look.ao;
  this.uniforms.beams.value=look.beams;
  renderer.setRenderTarget(this.target);
  renderer.render(scene,camera);
  renderer.setRenderTarget(null);
  renderer.render(this.screen,this.camera);
 }
}
