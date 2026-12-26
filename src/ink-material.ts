import * as T from 'three';
import {MToonMaterial} from '@pixiv/three-vrm-materials-mtoon';
import {inkMatchLighting,inkMatchUniforms} from './ink-match-look';

export const labInkFinishes=['Wet gloss','MToon','Liquid metal','Metallic flecks','Opal','Neon gel'] as const;
export const inkFinishes=['Match colors','Original',...labInkFinishes] as const;
export type InkFinish=typeof inkFinishes[number];
export const matchColorsMode=labInkFinishes.length;

export const liquidLighting=`
   ${inkMatchLighting}
   float hash(vec3 p){
    p=fract(p*.1031);
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
   }

vec3 shadeLiquid(vec3 ink,vec3 n,vec3 v,vec3 P,int mode){
    float rim=pow(1.-max(0.,dot(n,v)),3.);
    float diffuse=dot(n,normalize(vec3(-.45,.8,.6)))*.5+.5;
    vec3 col=ink*(.23+diffuse*1.05)+ink*rim*.4;
    vec3 reflected=reflect(-v,n);
    float stripe=smoothstep(.93,.98,dot(reflected,normalize(vec3(-.4,.75,.5))));
    float glint=pow(max(0.,dot(reflected,normalize(vec3(.6,.7,-.3)))),30.);
    col+=vec3(1.,.92,.79)*(stripe*.85+glint*.68);
    col+=vec3(.35,.75,1.)*rim*.32;
    if(mode==2){
     // A dark studio reflected between two long softboxes.
     float band=smoothstep(.12,.17,reflected.y)*(1.-smoothstep(.32,.39,reflected.y));
     float strip=1.-smoothstep(.015,.07,abs(reflected.x+.38));
     col=ink*(.16+diffuse*.66+band*1.45)+vec3(.9,.96,1.)*(strip*.8+stripe+glint)+rim*.42;
    }else if(mode==3){
     vec3 cell=P*65.;
     vec3 id=floor(cell);
     float speck=hash(id);
     float flash=pow(max(0.,dot(reflected,normalize(vec3(hash(id+1.)-.5,.5,hash(id+2.)-.5)))),5.);
     float flake=1.-smoothstep(.15,.38,length(fract(cell)-.5));
     col+=step(.72,speck)*flake*(.42+flash*3.)*mix(vec3(1.,.72,.35),vec3(.55,.93,1.),hash(id+3.));
    }else if(mode==4){
     vec3 pearl=.5+.5*cos(vec3(0.,2.1,4.2)+6.*dot(n,v)+P.y*4.);
     col=ink*(.48+diffuse*.77)+pearl*(.14+.82*rim)+stripe*.76+glint;
    }else if(mode==5){
     col=ink*(.55+diffuse*1.1)+rim*vec3(.4,1.,.96)+vec3(1.)*smoothstep(.97,.995,glint+stripe);
    }

    if(mode==${matchColorsMode})return shadeMatchingInk(vec4(ink,1.),n,v);
    // The flat projectile preview uses the same two-tone lighting for MToon.
    if(mode==1){
     col=ink*mix(.36,1.,smoothstep(.50,.60,diffuse))+vec3(.95,.85,.73)*rim*.3;
    }
    return col;
}
`;

export function inkSurfaceMaterial(color:string){
 return new T.ShaderMaterial({
  uniforms:{...inkMatchUniforms,finish:{value:0},ink:{value:new T.Color(color)},flakeOrigin:{value:new T.Vector3()},flakeScale:{value:1}},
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
