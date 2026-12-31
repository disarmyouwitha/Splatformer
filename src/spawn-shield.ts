import * as T from 'three';
import {shieldHeight,shieldWidth,type Shield} from './sim/shield.ts';
import {inklingDither,monochromeFinish,type ModelLook} from './model-look.ts';

const color=0x8ff5ff;

export function protectionBubble(look?:ModelLook,cutAt:number|null=null){
 const level={value:0},flicker={value:0};
 const shell=new T.ShaderMaterial({
   uniforms:{level,impact:flicker,inklingDitherStrength:look?.dither??{value:0},modelMonochrome:look?.monochrome??{value:0}},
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
    uniform float modelMonochrome;
    varying vec3 shieldNormal;
    varying vec3 dome;
    void main(){
     vec3 n=normalize(shieldNormal);
     float rim=pow(1.-max(0.,n.z),2.25);
     float glint=pow(max(0.,dot(n,normalize(vec3(-.46,.69,.56)))),16.);
     float seam=${cutAt===null?'0.':'1.-smoothstep(.01,.065,abs(dome.y+.47))'};
     vec3 col=mix(vec3(.065,.36,.49),vec3(.64,.96,1.),clamp(rim+glint*.62+impact*.5,0.,1.));
     float alpha=(.037+rim*.66+glint*.20+seam*.38)*level+impact*.21;
     ${inklingDither}
     ${monochromeFinish}
     gl_FragColor=vec4(col,alpha);
     #include <colorspace_fragment>
    }
   `
  });
 const arc=cutAt===null?Math.PI:Math.acos(cutAt);
 const mesh=new T.Mesh(new T.SphereGeometry(1,48,28,0,Math.PI*2,0,arc),shell);
 return {mesh,level,flicker};
}

export class ShieldView{
 readonly group=new T.Group();
 private readonly shield:Shield;
 private readonly dome:ReturnType<typeof protectionBubble>;
 private readonly pulseMaterial=new T.MeshBasicMaterial({color,transparent:true,opacity:0,depthWrite:false,toneMapped:false});
 private readonly pulse=new T.Mesh(new T.RingGeometry(.79,1,32),this.pulseMaterial);
 private impact=0;
 private strength=0;
 constructor(shield:Shield,look?:ModelLook){
  this.shield=shield;
  this.dome=protectionBubble(look,-.56/shieldHeight);
  const dome=this.dome.mesh;
  dome.scale.set(shieldWidth,shieldHeight,.97);
  this.group.add(dome,this.pulse);
 }
 flash(x:number,y:number){
  this.impact=1;
  this.pulse.position.set(x-this.shield.x,y-this.shield.centerY,1.02);
 }
 update(dt:number,protectedNow:boolean){
  this.group.position.set(this.shield.x,this.shield.centerY,this.shield.z);
  this.strength+=(Number(protectedNow)-this.strength)*(1-Math.exp(-dt*16));
  this.impact=Math.max(0,this.impact-dt*3.5);
  this.dome.level.value=this.strength;
  this.dome.flicker.value=this.impact;
  this.pulseMaterial.opacity=.9*this.impact;
  this.pulse.scale.setScalar(.13+.37*(1-this.impact));
 }
 dispose(){
  this.group.traverse(node=>{if(node instanceof T.Mesh)node.geometry.dispose();});
  this.dome.mesh.material.dispose();this.pulseMaterial.dispose();
  this.group.removeFromParent();
 }
}
