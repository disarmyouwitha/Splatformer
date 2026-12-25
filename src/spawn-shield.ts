import * as T from 'three';

const radiusX=1.42, radiusY=1.16;
const color=0x8ff5ff;
let shieldAudio:AudioContext|undefined;

export class SpawnShield {
 readonly group=new T.Group();
 private readonly fill=new T.MeshBasicMaterial({color,transparent:true,opacity:0,depthWrite:false,toneMapped:false});
 private readonly rim=this.fill.clone();
 private readonly pulseMaterial=this.fill.clone();
 private readonly pulse=new T.Mesh(new T.RingGeometry(.79,1,32),this.pulseMaterial);
 private impact=0;
 private strength=0;
 private lastPing=-Infinity;
 readonly centerY:number;
 constructor(readonly x:number,readonly y:number){
  this.centerY=y+.56;
  this.group.position.set(x,this.centerY,2.7);
  const field=new T.Mesh(new T.CircleGeometry(1,64),this.fill);
  const rim=new T.Mesh(new T.RingGeometry(.974,1,64),this.rim);
  for(const mesh of [field,rim]){
   mesh.scale.set(radiusX,radiusY,1);
   this.group.add(mesh);
  }
  this.group.add(this.pulse);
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
 enableSound(){
  if(typeof AudioContext==='undefined')return;
  shieldAudio??=new AudioContext();
  void shieldAudio.resume().catch(()=>{});
 }
 ping(x:number,y:number,sound=true){
  this.impact=1;
  this.pulse.position.set(x-this.x,y-this.centerY,.025);
  const audio=shieldAudio;
  if(!sound||!audio||audio.state!=='running'||audio.currentTime-this.lastPing<.095)return;
  const time=this.lastPing=audio.currentTime;
  const tone=audio.createOscillator(),volume=audio.createGain();
  tone.type='sine';
  tone.frequency.setValueAtTime(1160,time);
  tone.frequency.exponentialRampToValueAtTime(620,time+.14);
  volume.gain.setValueAtTime(.085,time);
  volume.gain.exponentialRampToValueAtTime(.001,time+.16);
  tone.connect(volume).connect(audio.destination);
  tone.start(time);
  tone.stop(time+.17);
 }
 update(dt:number,protectedNow:boolean){
  this.strength+=(Number(protectedNow)-this.strength)*(1-Math.exp(-dt*16));
  this.impact=Math.max(0,this.impact-dt*3.5);
  this.fill.opacity=.07*this.strength+.14*this.impact;
  this.rim.opacity=.55*this.strength+.22*this.impact;
  this.pulseMaterial.opacity=.9*this.impact;
  this.pulse.scale.setScalar(.13+.37*(1-this.impact));
 }
 dispose(){
  this.group.traverse(node=>{if(node instanceof T.Mesh)node.geometry.dispose();});
  this.fill.dispose();this.rim.dispose();this.pulseMaterial.dispose();
  this.group.removeFromParent();
 }
}
