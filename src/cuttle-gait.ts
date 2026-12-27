import {MathUtils,Vector3} from 'three';

const {clamp}=MathUtils;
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
