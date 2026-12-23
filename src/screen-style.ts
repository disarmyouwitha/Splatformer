import * as T from 'three';
export const screenStyles=['poster','manga','pixel','riso','noir','neon','storybook'] as const;
export type ScreenStyle=typeof screenStyles[number];
export type GameStyle='anime'|'poster'|'pixel'|'manga'|'sprite'|'inkling';
export const gameStyles:GameStyle[]=['anime','poster','pixel','manga','sprite','inkling'];
export const styleNames:Record<GameStyle,string>={anime:'Anime / MToon',poster:'Graphic Ink',pixel:'Pixel Sprite',manga:'Manga',sprite:'Illustrated 2D',inkling:'FriendAlias 2D'};
export const isScreen=(s:string):s is ScreenStyle=>(screenStyles as readonly string[]).includes(s);
/** Shared scene-space to image-space renderer. In lab mode the character is rendered against a clean graphic background;
 * in world mode geometry, ink, particles and backdrop all receive the same treatment. */
export class ScreenStyles {
 private target=new T.WebGLRenderTarget(1,1,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:true});
 private scene=new T.Scene();
 private camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
 private material=new T.ShaderMaterial({
  uniforms:{image:{value:this.target.texture},texel:{value:new T.Vector2(1,1)},resolution:{value:new T.Vector2(1,1)},kind:{value:0},world:{value:false}},
  vertexShader:`varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`
 varying vec2 uv0;uniform sampler2D image;uniform vec2 texel,resolution;uniform int kind;uniform bool world;
 float lum(vec3 x){return dot(x,vec3(.2126,.7152,.0722));}
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 void main(){
  vec4 src=texture2D(image,uv0);
  vec4 a=texture2D(image,uv0+vec2(texel.x,0.)),b=texture2D(image,uv0-vec2(texel.x,0.));
  vec4 c=texture2D(image,uv0+vec2(0.,texel.y)),d=texture2D(image,uv0-vec2(0.,texel.y));
  float edge=max(max(a.a,b.a),max(c.a,d.a))-min(min(a.a,b.a),min(c.a,d.a));
  float contrast=max(length(a.rgb-b.rgb),length(c.rgb-d.rgb));
  vec3 paper=vec3(.91,.863,.74),ink=vec3(.023,.015,.027);
  vec3 bg=kind==1||kind==3||kind==6?paper:kind==2?vec3(.052,.075,.12):kind==4?vec3(.055,.045,.06):kind==5?vec3(.009,.016,.046):vec3(.12,.20,.235);
  vec3 rgb=src.rgb;float v=lum(rgb);
  if(kind==0){
    vec3 g=sqrt(max(rgb,0.));g=floor(g*5.+.5)/5.;rgb=g*g;
    rgb=mix(rgb,ink,smoothstep(.22,.65,contrast)*.84);
  } else if(kind==1){
    // Printed manga: bright paper, high-contrast contours, dot tones and crosshatched shadow.
    float dots=length(fract(gl_FragCoord.xy/4.5)-.5);
    float tone=step(.30,dots);
    float slash=step(.24,fract((gl_FragCoord.x+gl_FragCoord.y)/6.));
    rgb=v<.045?ink:v<.17?mix(ink,paper,tone*.82):v<.40?mix(ink,paper,.64+.36*tone):paper;
    if(world){
     // Keep paint channels visually distinguishable even without hue.
     bool own=src.g>src.r*1.30&&src.g>src.b*1.02&&src.g>.19;
     bool foe=src.r>src.g*1.30&&src.r>src.b*1.4&&src.r>.24;
     if(own)rgb=mix(ink,paper,.10+.12*tone);
     if(foe)rgb=mix(ink,paper,.30+.70*slash);
    }
    rgb=mix(rgb,ink,smoothstep(.16,.55,contrast)*.86);
  } else if(kind==2){
    vec3 g=sqrt(max(rgb,0.));g=floor(g*5.+.5)/5.;rgb=g*g;
  } else if(kind==3){
    // Two spot inks: cobalt + hot coral on warm stock, with misregistered print dots.
    float dots=step(.32,length(fract(gl_FragCoord.xy/4.)-.5));
    vec3 blue=vec3(.018,.04,.23),coral=vec3(.88,.095,.14);
    float warm=smoothstep(-.04,.17,src.r-src.b);
    rgb=mix(blue,coral,warm);rgb=mix(rgb,paper,smoothstep(.05,.6,v)*(.75+.25*dots));
    rgb=mix(rgb,blue,smoothstep(.25,.75,contrast)*.7);
    rgb*=.97+.06*hash(floor(gl_FragCoord.xy));
  } else if(kind==4){
    // Hard chiaroscuro, black silhouette, ivory edge lights.
    rgb=mix(vec3(.008,.009,.014),vec3(.94,.91,.77),smoothstep(.23,.30,v));
    rgb=mix(rgb,vec3(.42,.39,.44),smoothstep(.12,.21,v)*(1.-smoothstep(.26,.34,v))*.8);
    rgb=mix(rgb,vec3(.9,.87,.73),smoothstep(.35,.75,contrast)*.6);
  } else if(kind==5){
    vec3 line=mix(vec3(.015,.8,.85),vec3(.93,.035,.48),smoothstep(-.03,.2,src.r-src.g));
    rgb=mix(vec3(.014,.023,.075),line,smoothstep(.12,.6,contrast)*.85+smoothstep(.15,.8,v)*.15);
    ink=vec3(.13,.94,.92);
  } else {
    // Soft painted colors with warm paper grain; deliberately avoids the heavy black contour.
    vec3 pastel=mix(rgb,paper,.24);rgb=mix(pastel,vec3(.38,.27,.38),smoothstep(.45,.95,contrast)*.35);
    rgb+=(hash(floor(gl_FragCoord.xy))-.5)*.065;
  }
  vec3 result=mix(bg,rgb,src.a);
  if(kind!=2&&kind!=6)result=mix(result,ink,smoothstep(.13,.72,edge)*.95);
  else if(kind==2&&edge>.25&&src.a<.2)result=ink;
  vec2 p=(uv0-.5);float vignette=world?1.:1.-.12*dot(p,p);
  gl_FragColor=vec4(result*vignette,1.);
  #include <colorspace_fragment>
 }`,depthWrite:false,depthTest:false
 });
 constructor(){this.scene.add(new T.Mesh(new T.PlaneGeometry(2,2),this.material));}
 draw(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,kind:ScreenStyle,w:number,h:number,world=false){
  const height=Math.max(1,kind==='pixel'?Math.min(world?270:180,h):Math.min(900,h)),width=Math.max(1,Math.round(height*w/Math.max(1,h)));
  if(width!==this.target.width||height!==this.target.height)this.target.setSize(width,height);
  this.material.uniforms.texel.value.set(1/width,1/height);
  this.material.uniforms.resolution.value.set(w,h);this.material.uniforms.kind.value=screenStyles.indexOf(kind);this.material.uniforms.world.value=world;
  const bg=scene.background,clear=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha();
  if(!world)scene.background=null;
  renderer.setRenderTarget(this.target);renderer.setClearColor(0,world?1:0);renderer.clear();renderer.render(scene,camera);
  renderer.setRenderTarget(null);scene.background=bg;renderer.setClearColor(clear,alpha);
  renderer.render(this.scene,this.camera);
 }
}
