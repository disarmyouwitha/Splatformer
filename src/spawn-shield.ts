import * as T from 'three';
import {inklingDither,type ModelLook} from './model-look.ts';

const radiusX=1.42, radiusY=1.16;
const color=0x8ff5ff;

export class SpawnShield {
 readonly group=new T.Group();
 private readonly shell:T.ShaderMaterial;
 private readonly level={value:0};
 private readonly flicker={value:0};
 private readonly pulseMaterial=new T.MeshBasicMaterial({color,transparent:true,opacity:0,depthWrite:false,toneMapped:false});
 private readonly pulse=new T.Mesh(new T.RingGeometry(.79,1,32),this.pulseMaterial);
 private impact=0;
 private strength=0;
 readonly centerY:number;
 constructor(readonly x:number,readonly y:number,look?:ModelLook){
  this.centerY=y+.56;
  this.group.position.set(x,this.centerY,1.77);
  this.shell=new T.ShaderMaterial({
   uniforms:{level:this.level,impact:this.flicker,inklingDitherStrength:look?.dither??{value:0}},
   transparent:true,depthWrite:false,toneMapped:false,
   vertexShader:`
    varying vec3 shieldNormal;
    varying vec3 dome;
    void main(){
     dome=position;
     shieldNormal=normalMatrix*normal;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }
   `,
   fragmentShader:`
    uniform float level;
    uniform float impact;
    uniform float inklingDitherStrength;
    varying vec3 shieldNormal;
    varying vec3 dome;
    void main(){
     vec3 n=normalize(shieldNormal);
     float rim=pow(1.-max(0.,n.z),2.25);
     float glint=pow(max(0.,dot(n,normalize(vec3(-.46,.69,.56)))),16.);
     float seam=1.-smoothstep(.01,.065,abs(dome.y+.47));
     vec3 col=mix(vec3(.065,.36,.49),vec3(.64,.96,1.),clamp(rim+glint*.62+impact*.5,0.,1.));
     float alpha=(.037+rim*.66+glint*.20+seam*.38)*level+impact*.21;
     ${inklingDither}
     gl_FragColor=vec4(col,alpha);
     #include <colorspace_fragment>
    }
   `
  });
  const dome=new T.Mesh(new T.SphereGeometry(1,48,28,0,Math.PI*2,0,Math.acos(-.56/radiusY)),this.shell);
  dome.scale.set(radiusX,radiusY,.97);
  this.group.add(dome,this.pulse);
 }
 contains(x:number,y:number){
  return ((x-this.x)/radiusX)**2+((y-this.centerY)/radiusY)**2<1;
 }
 enemyBoundary(x:number,y:number,halfWidth:number){
  const section=1-((y-this.centerY)/radiusY)**2;
  if(section<=0)return x;
  const limit=radiusX*Math.sqrt(section)+halfWidth;
  const dx=x-this.x;
  return Math.abs(dx)<limit?this.x+(Math.sign(dx)||1)*limit:x;
 }
 intercept(x:number,y:number,nx:number,ny:number){
  const ox=(x-this.x)/radiusX,oy=(y-this.centerY)/radiusY;
  const dx=(nx-x)/radiusX,dy=(ny-y)/radiusY;
  const a=dx*dx+dy*dy;
  const b=ox*dx+oy*dy,c=ox*ox+oy*oy-1;
  const discriminant=b*b-a*c;
  if(a===0||discriminant<0)return null;
  const t=c<0?0:(-b-Math.sqrt(discriminant))/a;
  if(t<0||t>1)return null;
  const px=T.MathUtils.lerp(x,nx,t),py=T.MathUtils.lerp(y,ny,t);
  const normal=new T.Vector2((px-this.x)/radiusX**2,(py-this.centerY)/radiusY**2).normalize();
  if(c<0)normal.set(x-nx,y-ny).normalize();
  return {t,x:px,y:py,normal};
 }
 flash(x:number,y:number){
  this.impact=1;
  this.pulse.position.set(x-this.x,y-this.centerY,1.02);
 }
 update(dt:number,protectedNow:boolean){
  this.strength+=(Number(protectedNow)-this.strength)*(1-Math.exp(-dt*16));
  this.impact=Math.max(0,this.impact-dt*3.5);
  this.level.value=this.strength;
  this.flicker.value=this.impact;
  this.pulseMaterial.opacity=.9*this.impact;
  this.pulse.scale.setScalar(.13+.37*(1-this.impact));
 }
 dispose(){
  this.group.traverse(node=>{if(node instanceof T.Mesh)node.geometry.dispose();});
  this.shell.dispose();this.pulseMaterial.dispose();
  this.group.removeFromParent();
 }
}
