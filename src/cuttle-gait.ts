import {MathUtils,Vector3} from 'three';

const {clamp,lerp}=MathUtils;
const cycle=(phase:number)=>((phase%1)+1)%1;

/** Contact, loaded stance, toe-off, swing clearance, and reach for contact. */
export function runFoot(phase:number,speed:number,sprint=0){
 const stance=lerp(.43,.36,sprint);
 const p=cycle(phase),drive=clamp(speed/8,0,1);
 const reach=lerp(.14,.24,drive)+sprint*.105,trail=lerp(.15,.26,drive)+sprint*.12;
 if(p<stance){
  const t=p/stance;
  return {forward:lerp(reach,-trail,t),lift:0,pitch:.48*t*t*t,grounded:true};
 }
 const t=(p-stance)/(1-stance);
 const recovery=Math.sin(Math.PI*t);
 const carry=t*t*(3-2*t);
 return {
  forward:lerp(-trail,reach,carry)-recovery*.045,
  lift:recovery**1.4*(lerp(.139,.195,drive)+.125*sprint),
  pitch:.48*(1-t)**2-(.36+.20*sprint)*recovery,
  grounded:false
 };
}

export function runPelvis(phase:number,speed:number,sprint=0){
 const drive=clamp(speed/8,0,1);
 return lerp(.649,.633,drive)-(.016+.025*sprint)*Math.sin(phase*Math.PI*4)-.024*sprint;
}

/** Position the knee forward of the hip-to-ankle line and keep both bone lengths. */
export function solveKnee(hip:Vector3,target:Vector3,upper:number,lower:number){
 return solveLimb(hip,target,upper,lower,new Vector3(0,0,1));
}

/** Solve a two-bone chain toward a target using the supplied bend direction. */
export function solveLimb(hip:Vector3,target:Vector3,upper:number,lower:number,bendDirection:Vector3){
 const axis=target.clone().sub(hip);
 const distance=clamp(axis.length(),Math.abs(upper-lower)+.001,upper+lower-.005);
 axis.normalize();
 const ankle=hip.clone().addScaledVector(axis,distance);
 const pole=bendDirection.clone().addScaledVector(axis,-axis.dot(bendDirection)).normalize();
 const along=(upper*upper-lower*lower+distance*distance)/(2*distance);
 const bend=Math.sqrt(Math.max(0,upper*upper-along*along));
 return {ankle,knee:hip.clone().addScaledVector(axis,along).addScaledVector(pole,bend)};
}
