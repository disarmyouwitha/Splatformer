import * as T from 'three';
import {MToonMaterial} from '@pixiv/three-vrm-materials-mtoon';
import {plainTune,type InkTune} from './custom-inks';
import type {InkPalette} from './ink-palette';
import {inkMatchLighting,inkMatchUniforms} from './ink-match-look';

export const labInkFinishes=['Wet gloss','MToon','Liquid metal','Metallic flecks','Opal','Neon gel','Glitter','Molten rock','Holo foil',
 'Rose gold','Deep space','Plasma storm','Toxic slime'] as const;
export const inkFinishes=['Match look','Original',...labInkFinishes] as const;
export type InkFinish=typeof inkFinishes[number];
/** Styles with their own colour. Rival ink keeps its usual look beside them, so sides stay easy to tell apart. */
export const signatureInks:Partial<Record<InkFinish,InkPalette>>={
 'Glitter':{top:'#6db5ff',body:'#558dfd',dark:'#1d57bc',light:'#ecffff'},
 'Molten rock':{top:'#ff4a1c',body:'#c41f0e',dark:'#2a0b0a',light:'#ffd36b'},
 'Holo foil':{top:'#e3ecf7',body:'#a9b9d6',dark:'#56618a',light:'#ffffff'},
 'Rose gold':{top:'#f0a58f',body:'#c9796a',dark:'#5f2a26',light:'#ffe9dc'},
 'Deep space':{top:'#5b3df5',body:'#3a1fb8',dark:'#0b0726',light:'#ffd9fb'},
 'Plasma storm':{top:'#4f7dff',body:'#3a35c9',dark:'#0c0820',light:'#d6fbff'},
 'Toxic slime':{top:'#39ff14',body:'#17b80f',dark:'#063d0c',light:'#eaffb0'}
};
export const matchLookMode=labInkFinishes.length;

export const tuneUniforms=()=>setTune({inkTuneA:{value:new T.Vector4()},inkTuneB:{value:new T.Vector4()},inkTuneC:{value:new T.Vector4()},
 inkSecond:{value:new T.Color()}},plainTune);
export function setTune<U extends Record<string,T.IUniform>>(uniforms:U,t:InkTune){
 uniforms.inkTuneA.value.set(t.size,t.bumps,t.shine,t.edge);
 uniforms.inkTuneB.value.set(t.flecks,t.glitter,t.depth,t.bright);
 uniforms.inkTuneC.value.set(t.vivid,t.speed,t.blend,0);
 uniforms.inkSecond.value.set(t.second);
 return uniforms;
}
/** Whether the sliders are where the texture was designed. */
export const tuneIsPlain=(uniforms:Record<string,T.IUniform>)=>(['inkTuneA','inkTuneB',
 'inkTuneC'] as const).every(key=>uniforms[key].value.equals(plain[key].value));
const plain=tuneUniforms();

const glsl=(color:string)=>`vec3(${new T.Color(color).toArray().map(n=>n.toFixed(5))})`;
/** Styles painted in several fixed colours. They are drawn as designed, then turned to the picked colour. */
const turned=(['Molten rock','Deep space','Plasma storm','Toxic slime'] as const).map(style=>({mode:labInkFinishes.indexOf(style),
 home:signatureInks[style]!.top}));

export const liquidLighting=`
   uniform float inkTime;
   // Slider settings. A: size, bumps, shine, edge light. B: flecks, glitter, depth, brightness. C: strength, speed, second colour.
   uniform vec4 inkTuneA,inkTuneB,inkTuneC;
   uniform vec3 inkSecond;
   ${inkMatchLighting}
   float hash(vec3 p){
    p=fract(p*.1031);
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
   }

   float softNoise(vec3 p){
    vec3 cell=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    vec2 e=vec2(0.,1.);
    return mix(
     mix(mix(hash(cell),hash(cell+e.yxx),f.x),mix(hash(cell+e.xyx),hash(cell+e.yyx),f.x),f.y),
     mix(mix(hash(cell+e.xxy),hash(cell+e.yxy),f.x),mix(hash(cell+e.xyy),hash(cell+1.),f.x),f.y),f.z);
   }

   // Turn every hue the way that takes one colour to another, with its strength and brightness.
   vec3 recolor(vec3 col,vec3 from,vec3 to){
    vec3 grey=vec3(.57735);
    vec3 a=from-dot(from,vec3(1./3.)),b=to-dot(to,vec3(1./3.));
    float strongA=length(a),strongB=length(b);
    float bright=max(to.r,max(to.g,to.b)),was=max(from.r,max(from.g,from.b));
    if(strongB>.0001){
     float c=dot(a,b)/(strongA*strongB),s=dot(grey,cross(a,b))/(strongA*strongB);
     col=col*c+cross(grey,col)*s+grey*dot(grey,col)*(1.-c);
    }
    float strength=clamp((strongB/max(bright,.001))/(strongA/was),0.,1.25);
    float level=dot(col,vec3(1./3.));
    return max(vec3(0.),mix(vec3(level),col,strength))*clamp(bright/was,.3,1.);
   }

   // Set for each pixel from the ink's sliders.
   float clock,shine,flecks;

vec3 shadeTexture(vec3 ink,vec3 n,vec3 v,vec3 P,int mode){
    vec3 picked=ink,home=ink;
    ${turned.map(({mode,home})=>`if(mode==${mode})home=${glsl(home)};`).join('\n    ')}
    ink=home;
    float rim=pow(1.-max(0.,dot(n,v)),3.)*inkTuneA.w;
    float diffuse=dot(n,normalize(vec3(-.45,.8,.6)))*.5+.5;
    vec3 col=ink*(.23+diffuse*1.05)+ink*rim*.4;
    vec3 reflected=reflect(-v,n);
    float stripe=smoothstep(.93,.98,dot(reflected,normalize(vec3(-.4,.75,.5))))*shine;
    float glint=pow(max(0.,dot(reflected,normalize(vec3(.6,.7,-.3)))),30.)*shine;
    col+=vec3(1.,.92,.79)*(stripe*.85+glint*.68);
    col+=vec3(.35,.75,1.)*rim*.32;
    if(mode==2){
     // A dark studio reflected between two long softboxes.
     float band=smoothstep(.12,.17,reflected.y)*(1.-smoothstep(.32,.39,reflected.y));
     float strip=1.-smoothstep(.015,.07,abs(reflected.x+.38));
     col=ink*(.16+diffuse*.66+band*1.45)+vec3(.9,.96,1.)*(strip*.8*shine+stripe+glint)+rim*.42;
    }else if(mode==3){
     vec3 cell=P*65.;
     vec3 id=floor(cell);
     float speck=hash(id);
     float flash=pow(max(0.,dot(reflected,normalize(vec3(hash(id+1.)-.5,.5,hash(id+2.)-.5)))),5.);
     float flake=1.-smoothstep(.15,.38,length(fract(cell)-.5));
     col+=step(1.-.28*flecks,speck)*flake*(.42+flash*3.)*mix(vec3(1.,.72,.35),vec3(.55,.93,1.),hash(id+3.));
    }else if(mode==4){
     vec3 pearl=.5+.5*cos(vec3(0.,2.1,4.2)+6.*dot(n,v)+P.y*4.);
     col=ink*(.48+diffuse*.77)+pearl*(.14+.82*rim)+stripe*.76+glint;
    }else if(mode==5){
     col=ink*(.55+diffuse*1.1)+rim*vec3(.4,1.,.96)+vec3(1.)*smoothstep(.97,.995,glint+stripe);
    }else if(mode==6){
     // Bright, almost unlit ink. Thin banks go deep, wet ripples catch the sun,
     // and fine glitter is scattered through the film.
     // Tuned on blue. Other colours get the same steps from their own strongest channel.
     float blue=1.-smoothstep(.01,.06,distance(ink,vec3(.153,.462,1.)));
     vec3 k=clamp(ink/max(.001,max(ink.r,max(ink.g,ink.b))),0.,1.);
     vec3 shade=ink*mix(mix(vec3(.59),vec3(.98),smoothstep(.5,1.,k)),vec3(.60,.576,.98),blue);
     vec3 deep=ink*mix(mix(vec3(.11),vec3(.60),k*k),vec3(.11,.20,.60),blue);
     vec3 sheen=mix(pow(k,vec3(.46)),vec3(.42,.86,1.),blue);
     vec3 spark=mix(mix(sheen,vec3(1.),.45),vec3(.62,.95,1.),blue);
     // Bend the pattern so nothing lines up with the grid it is built on.
     vec3 bend=P+.42*(vec3(softNoise(P*1.9+61.),softNoise(P*1.9+73.),softNoise(P*1.9+87.))-.5);
     float broad=softNoise(bend*.62+3.);
     float light=smoothstep(.62,.98,diffuse+(broad-.5)*.85);
     col=mix(shade,ink,light);
     float bank=smoothstep(.62,.08,dot(n,v))*.62+smoothstep(.60,.92,softNoise(bend*1.3+21.)*.7+softNoise(bend*3.4+5.)*.3)*.6;
     col=mix(col,deep,min(bank,.85));
     vec3 film=bend*vec3(2.5,3.6,3.6);
     vec3 wave=vec3(softNoise(film),softNoise(film+17.),softNoise(film+41.))-.5;
     vec3 wet=reflect(-v,normalize(n+wave*1.05));
     float sun=dot(wet,normalize(vec3(-.3,.62,.72)));
     col=mix(col,sheen,min(1.,smoothstep(.955,.985,sun)*.55*shine));
     col=mix(col,mix(vec3(1.),vec3(.93,1.,1.),blue),min(1.,smoothstep(.985,.993,sun)*shine));
     // Curved wisps where one coat of ink has dried over another.
     float wisp=1.-smoothstep(.006,.03,abs(softNoise(bend*2.7+9.)-.5));
     col=mix(col,mix(sheen,vec3(.45,.92,1.),blue),wisp*smoothstep(.60,.78,softNoise(bend*1.6+30.))*.8);
     for(int size=0;size<2;size++){
      vec3 grid=bend*(size==0?47.:24.);
      vec3 id=floor(grid);
      float speck=1.-smoothstep(size==0?.40:.16,size==0?.66:.40,length(fract(grid)-.5));
      float twinkle=.25+.75*pow(.5+.5*sin(clock*(.8+hash(id+7.)*2.6)+hash(id+3.)*6.283),1.5);
      col=mix(col,spark,step(1.-(size==0?.045:.025)*flecks,hash(id))*speck*twinkle);
     }
    }else if(mode==7){
     // Black crust, split by seams that glow and breathe.
     vec3 q=P*1.5+.7*(vec3(softNoise(P*2.3+61.),softNoise(P*2.3+73.),softNoise(P*2.3+87.))-.5)+vec3(0.,clock*.035,0.);
     float body=softNoise(q)*.68+softNoise(q*2.7+5.)*.32;
     float seam=abs(body-.5);
     float breath=.78+.22*sin(clock*1.7+softNoise(P*.8)*12.);
     float grit=softNoise(P*21.);
     col=vec3(.026,.015,.017)*(.5+grit)*(.5+diffuse*1.3);
     col+=ink*pow(1.-smoothstep(0.,.17,seam),2.)*1.1*breath;
     col=mix(col,vec3(1.,.36,.035),(1.-smoothstep(.018,.05,seam))*breath);
     col=mix(col,vec3(1.,.86,.42),(1.-smoothstep(.004,.022,seam))*breath);
     col+=ink*rim*.55+vec3(.5,.4,.38)*stripe*.22;
     vec3 id=floor(P*17.);
     col+=vec3(1.,.42,.08)*step(1.-.015*flecks,hash(id))*(1.-smoothstep(.1,.42,length(fract(P*17.)-.5)))*(.5+.5*sin(clock*3.+hash(id+2.)*6.283));
    }else if(mode==8){
     // Crumpled foil: every shard tips its own way and throws its own colour.
     vec3 q=vec3(dot(P,vec3(.79,.53,.31)),dot(P,vec3(-.56,.74,.37)),dot(P,vec3(.23,-.41,.88)))*4.6;
     vec3 id=floor(q);
     vec3 tip=vec3(hash(id),hash(id+11.),hash(id+23.))-.5;
     vec3 facet=normalize(n+tip*.95);
     float hue=dot(facet,v)*1.7+dot(P,vec3(.17,.31,.13))+hash(id+5.)*.35+clock*.045;
     vec3 rainbow=.5+.5*cos(6.283*(hue+vec3(0.,.33,.67)));
     float lit=dot(facet,normalize(vec3(-.45,.8,.6)))*.5+.5;
     col=ink*mix(vec3(.62),rainbow*1.25+.08,.72)*(.32+lit*.92);
     float flash=pow(max(0.,dot(reflect(-v,facet),normalize(vec3(-.35,.7,.62)))),22.);
     col+=vec3(1.)*flash*shine*(.8+.4*sin(clock*2.+hash(id+31.)*6.283));
     col+=rainbow.gbr*rim*.4;
    }else if(mode==9){
     // A liquid mirror: dark floor, white-hot horizon and copper sky, all bent by the surface.
     vec3 bend=P*1.5+.6*(vec3(softNoise(P*2.1+61.),softNoise(P*2.1+73.),softNoise(P*2.1+87.))-.5);
     vec3 wave=vec3(softNoise(bend+vec3(0.,clock*.09,0.)),softNoise(bend+vec3(19.,clock*.07,0.)),softNoise(bend+37.))-.5;
     vec3 mirror=reflect(-v,normalize(n+wave*1.15));
     float y=mirror.y+.10*sin(mirror.x*5.);
     col=mix(ink*.045,ink*.5,smoothstep(-.75,-.12,y));
     col=mix(col,ink*vec3(1.,.62,.5)*.22,smoothstep(-.16,-.10,y)*(1.-smoothstep(-.05,.01,y)));
     col=mix(col,ink*1.12+vec3(.02),smoothstep(-.02,.05,y));
     col=mix(col,vec3(1.,.93,.86),min(1.,smoothstep(.17,.23,y)*(1.-smoothstep(.30,.44,y))*.95*shine));
     col=mix(col,ink*.62+vec3(.06,.02,.01),smoothstep(.55,.95,y));
     col+=vec3(1.)*shine*smoothstep(.965,.985,dot(mirror,normalize(vec3(-.4,.6,.7))));
    }else if(mode==10){
     // A window onto space: clouds drift just below the surface, stars sit far behind it.
     vec3 q=P*.75-v*.5;
     vec3 bend=1.4*(vec3(softNoise(q*1.3+vec3(11.,clock*.05,0.)),softNoise(q*1.3+vec3(29.,0.,clock*.04)),softNoise(q*1.3+47.))-.5);
     float cloud=softNoise(q*1.7+bend)*.62+softNoise(q*4.1+bend*2.)*.28+softNoise(q*9.+bend)*.10;
     float vein=softNoise(q*1.5-bend*1.3+80.);
     col=vec3(.006,.004,.022);
     col+=vec3(.30,.025,.55)*smoothstep(.40,.74,cloud);
     col+=vec3(1.,.09,.42)*pow(smoothstep(.50,.82,cloud),2.)*.95;
     col+=vec3(.02,.42,.80)*smoothstep(.54,.80,vein)*smoothstep(.34,.62,cloud)*.8;
     for(int layer=0;layer<3;layer++){
      float size=layer==0?5.:layer==1?10.:19.;
      vec3 grid=(P-v*(layer==0?.5:layer==1?1.1:1.9))*size;
      vec3 id=floor(grid);
      vec3 place=fract(grid)-.5-.4*(vec3(hash(id+3.),hash(id+5.),hash(id+9.))-.5);
      float twinkle=.56+.44*sin(clock*(1.+hash(id+7.)*3.)+hash(id+13.)*6.283);
      float near=length(place);
      float star=(1.-smoothstep(.05,.25,near))+(layer==0?.35*(1.-smoothstep(0.,.42,near)):0.);
      col+=mix(vec3(.65,.85,1.),vec3(1.,.82,.62),hash(id+19.))*step(1.-(layer==0?.16:.14)*flecks,hash(id))*star*twinkle*2.;
     }
     col+=vec3(.35,.12,.95)*rim*.6+vec3(.8,.85,1.)*stripe*.16;
    }else if(mode==11){
     // Storm-dark ink. Bolts crawl through it, and each one flickers on its own beat.
     vec3 q=P*1.15;
     float murk=softNoise(q*1.6+vec3(0.,clock*.12,0.));
     col=mix(vec3(.010,.006,.030),vec3(.075,.025,.21),murk*murk)*(.55+diffuse*.8);
     for(int bolt=0;bolt<3;bolt++){
      float seed=float(bolt)*37.;
      vec3 path=q*(1.+float(bolt)*.55)+seed;
      path+=.85*(vec3(softNoise(path*2.2+vec3(0.,clock*.55,0.)),softNoise(path*2.2+vec3(31.,0.,clock*.5)),softNoise(path*2.2+57.))-.5);
      path+=.16*(vec3(softNoise(path*9.+clock*2.),softNoise(path*9.+19.),softNoise(path*9.+43.))-.5);
      float line=abs(softNoise(path)-.5);
      float beat=floor(clock*(5.+float(bolt)*1.7)+hash(floor(q*.7)+seed)*9.);
      float power=.30+.95*step(.52,hash(vec3(beat,seed,1.)))+.35*sin(clock*23.+seed);
      power=max(.12,power)*smoothstep(.34,.60,softNoise(q*.9+seed+vec3(clock*.25,0.,0.)));
      col+=vec3(.20,.10,1.)*(1.-smoothstep(0.,.15,line))*power*.5;
      col+=vec3(.18,.62,1.)*(1.-smoothstep(0.,.045,line))*power;
      col+=vec3(.95,1.,1.)*(1.-smoothstep(.002,.014,line))*power*1.5;
     }
     col+=vec3(.25,.32,1.)*rim*.8+vec3(.7,.8,1.)*(stripe*.3+glint*.3);
    }else if(mode==12){
     // Slime lit from inside, with bubbles that swell as they rise.
     vec3 ooze=P*1.3+.5*vec3(softNoise(P*1.7+vec3(0.,clock*.22,0.)),softNoise(P*1.7+21.),softNoise(P*1.7+vec3(51.,-clock*.18,0.)));
     float glow=softNoise(ooze)*.65+softNoise(ooze*2.4+7.)*.35;
     col=mix(ink*vec3(.05,.10,.05),ink*.85,smoothstep(.26,.66,glow));
     col=mix(col,vec3(.62,1.,.06),smoothstep(.58,.80,glow)*(.72+.28*sin(clock*1.4+glow*9.)));
     for(int size=0;size<2;size++){
      float scale=size==0?2.6:5.2;
      vec3 grid=P*scale-vec3(0.,clock*(size==0?.42:.75),0.);
      grid.x+=.12*sin(clock*1.6+P.y*4.);
      vec3 id=floor(grid);
      vec3 place=fract(grid)-.5-.3*(vec3(hash(id+3.),hash(id+5.),hash(id+9.))-.5);
      float radius=.14+.17*hash(id+17.),away=length(place)/radius;
      float real=step(1.-.48*flecks,hash(id));
      col=mix(col,col*.62+ink*.12,real*(1.-smoothstep(.80,.92,away)));
      col+=vec3(.70,1.,.30)*real*smoothstep(.72,.92,away)*(1.-smoothstep(.96,1.08,away))*.85;
      col+=vec3(1.)*real*(1.-smoothstep(.10,.24,length(place/radius-vec3(-.36,.40,.36))));
     }
     col+=vec3(.55,1.,.25)*rim*.75+vec3(.95,1.,.8)*(stripe*.7+glint*.5);
    }

    if(${turned.map(({mode})=>'mode=='+mode).join('||')})return recolor(col,home,picked);
    if(mode==${matchLookMode})return shadeMatchingInk(vec4(ink,1.),n,v);
    // The flat projectile preview uses the same two-tone lighting for MToon.
    if(mode==1){
     col=ink*mix(.36,1.,smoothstep(.50,.60,diffuse))+vec3(.95,.85,.73)*rim*.3;
    }
    return col;
}

vec3 shadeLiquid(vec3 ink,vec3 n,vec3 v,vec3 P,int mode){
    clock=inkTime*inkTuneC.y;shine=inkTuneA.z;flecks=inkTuneB.x;
    P/=inkTuneA.x;
    if(inkTuneA.y>0.){
     vec3 q=P*3.1;
     n=normalize(n+inkTuneA.y*1.5*(vec3(softNoise(q),softNoise(q+17.),softNoise(q+41.))-.5));
    }
    vec3 col=shadeTexture(ink,n,v,P,mode);
    // The second colour swirls through the first and keeps its light and shade.
    if(inkTuneC.z>0.){
     vec3 bend=P*1.1+.9*(vec3(softNoise(P*1.7+13.),softNoise(P*1.7+29.),softNoise(P*1.7+53.))-.5);
     float swirl=smoothstep(.62-inkTuneC.z*.5,.78-inkTuneC.z*.5,softNoise(bend+vec3(0.,clock*.08,0.)));
     float level=clamp(dot(col,vec3(1./3.))/max(.05,dot(ink,vec3(1./3.))),0.,1.6);
     col=mix(col,inkSecond*level,swirl);
    }
    col=max(vec3(0.),mix(ink,col,inkTuneB.z));
    col=max(vec3(0.),mix(vec3(dot(col,vec3(.2126,.7152,.0722))),col,inkTuneC.x))*inkTuneB.w;
    if(inkTuneB.y>0.){
     vec3 grid=P*30.,id=floor(grid);
     float twinkle=.35+.65*(.5+.5*sin(clock*(1.+hash(id+7.)*3.)+hash(id+3.)*6.283));
     float speck=1.-smoothstep(.2,.45,length(fract(grid)-.5));
     col=mix(col,mix(ink,vec3(1.),.8),step(1.-.3*inkTuneB.y,hash(id+71.))*speck*twinkle);
    }
    return col;
}
`;

export function inkSurfaceMaterial(color:string){
 return new T.ShaderMaterial({
  uniforms:{...inkMatchUniforms,...tuneUniforms(),finish:{value:0},ink:{value:new T.Color(color)},flakeOrigin:{value:new T.Vector3()},
   flakeScale:{value:1}},
  vertexShader:`
   varying vec3 P;
   varying vec3 N;
   varying vec3 V;
   void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    P=position;N=normalMatrix*normal;
    V=isOrthographic?vec3(0.,0.,1.):-p.xyz;
    gl_Position=projectionMatrix*p;
   }`,
  fragmentShader:`
   uniform vec3 ink,flakeOrigin;
   uniform float flakeScale;
   uniform int finish;
   varying vec3 P,N,V;
   ${liquidLighting}
   void main(){
    vec3 col=shadeLiquid(ink,normalize(N),normalize(V),P*flakeScale+flakeOrigin,finish);
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
   }`
 });
}

export function inkToonMaterial(){
 return new MToonMaterial({shadingToonyFactor:.94,shadingShiftFactor:.08,
  parametricRimColorFactor:new T.Color('#ffeadb'),parametricRimFresnelPowerFactor:3,toneMapped:false});
}

export function setInkToonColor(material:ReturnType<typeof inkToonMaterial>,color:T.Color){
 material.color.copy(color);
 material.shadeColorFactor.copy(color).multiplyScalar(.36);
}
