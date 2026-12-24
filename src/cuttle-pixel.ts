import * as T from 'three';

export const CUTTLE_PIXEL_LAYER=1;
export const CUTTLE_SPRITE_HEIGHT=54;

const fragmentShader=`
 uniform sampler2D colors;
 uniform sampler2D depths;
 uniform vec2 cell;
 uniform vec2 offset;
 uniform float subjectDepth;
 varying vec2 uvScreen;

 vec2 contour(vec2 uv){
  float alpha=texture2D(colors,uv).a;
  float depth=alpha>.16?texture2D(depths,uv).r:1.;
  return vec2(alpha,depth);
 }
 vec3 palette(vec3 linearColor){
  vec3 display=sRGBTransferOETF(vec4(clamp(linearColor,0.,1.),1.)).rgb;
  float light=dot(display,vec3(.2126,.7152,.0722));
  display=clamp(mix(vec3(light),display,1.21),0.,1.);
  return sRGBTransferEOTF(vec4(floor(display*15.+.5)/15.,1.)).rgb;
 }
 void main(){
  vec2 pixelUV=uvScreen+offset;
  if(any(lessThan(pixelUV,vec2(0.)))||any(greaterThan(pixelUV,vec2(1.))))discard;
  vec4 base=texture2D(colors,pixelUV);
  float depth=texture2D(depths,pixelUV).r;
  if(base.a>.18){
   gl_FragColor=vec4(palette(base.rgb/max(base.a,.18)),base.a);
  }else{
   vec2 l=contour(pixelUV-vec2(cell.x,0.));
   vec2 r=contour(pixelUV+vec2(cell.x,0.));
   vec2 u=contour(pixelUV+vec2(0.,cell.y));
   vec2 d=contour(pixelUV-vec2(0.,cell.y));
   float edge=max(max(l.x,r.x),max(u.x,d.x));
   if(edge<=.27)discard;
   depth=min(min(l.y,r.y),min(u.y,d.y));
   gl_FragColor=vec4(.018,.008,.024,edge);
  }
  gl_FragDepth=depth<1.?depth:subjectDepth;
  #include <colorspace_fragment>
 }
`;

/** Rasterize the character at sprite resolution and composite at scene depth. */
export class CuttlePixelPass{
 private readonly size=new T.Vector2();
 private readonly anchor=new T.Vector3(0,.5,1.95);
 private readonly clear=new T.Color();
 private readonly screen=new T.Scene();
 private readonly screenCamera=new T.Camera();
 private readonly pixelCamera=new T.OrthographicCamera();
 private readonly cameraPlaneOrigin=new T.Vector3();
 private readonly cameraInverse=new T.Quaternion();
 private readonly target=new T.WebGLRenderTarget(1,1,{
  minFilter:T.NearestFilter,magFilter:T.NearestFilter,
  depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
 });
 private readonly material=new T.ShaderMaterial({
  uniforms:{
   colors:{value:this.target.texture},depths:{value:this.target.depthTexture},
   cell:{value:new T.Vector2()},offset:{value:new T.Vector2()},subjectDepth:{value:0}
  },
  vertexShader:`varying vec2 uvScreen;
   void main(){uvScreen=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader,depthTest:true,depthWrite:false,transparent:true,toneMapped:false
 });
 constructor(){
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),this.material);
  quad.frustumCulled=false;
  this.screen.add(quad);
 }
 render(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.OrthographicCamera,spriteHeight=CUTTLE_SPRITE_HEIGHT){
  renderer.getDrawingBufferSize(this.size);
  const density=spriteHeight/1.49;
  const height=Math.max(1,Math.round((camera.top-camera.bottom)*density));
  const width=Math.max(1,Math.round(height*this.size.x/Math.max(1,this.size.y)));
  if(width!==this.target.width||height!==this.target.height)this.target.setSize(width,height);
  this.material.uniforms.cell.value.set(1/width,1/height);
  const background=scene.background;
  const alpha=renderer.getClearAlpha(),autoclear=renderer.autoClear;
  renderer.getClearColor(this.clear);
  this.pixelCamera.copy(camera,false);
  // Align the low-resolution samples to world pixels even while the camera pans.
  const viewWidth=camera.right-camera.left,viewHeight=camera.top-camera.bottom;
  const dx=viewWidth/width,dy=viewHeight/height;
  const origin=this.cameraPlaneOrigin.copy(camera.position).applyQuaternion(this.cameraInverse.copy(camera.quaternion).invert());
  const deltaX=Math.round(origin.x/dx)*dx-origin.x,deltaY=Math.round(origin.y/dy)*dy-origin.y;
  this.pixelCamera.translateX(deltaX);
  this.pixelCamera.translateY(deltaY);
  this.pixelCamera.layers.set(CUTTLE_PIXEL_LAYER);
  this.material.uniforms.offset.value.set(-deltaX/viewWidth,-deltaY/viewHeight);
  scene.background=null;
  renderer.setClearColor(0,0);
  renderer.setRenderTarget(this.target);
  renderer.render(scene,this.pixelCamera);
  this.material.uniforms.subjectDepth.value=(this.anchor.set(camera.position.x,.5,1.95).project(camera).z+1)/2;
  renderer.setRenderTarget(null);
  renderer.setClearColor(this.clear,alpha);
  scene.background=background;
  renderer.render(scene,camera);
  renderer.autoClear=false;
  renderer.render(this.screen,this.screenCamera);
  renderer.autoClear=autoclear;
 }
}
