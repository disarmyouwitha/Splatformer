import {MathUtils} from 'three';

export function squidJumpPose(input:{grounded:boolean;vy:number;vx:number;landingDistance?:number}){
 const {grounded,vy,vx,landingDistance}=input;
 const speed=MathUtils.clamp(Math.abs(vx)/9,0,1);
 const settle=grounded?1:vy<0?1-MathUtils.smoothstep(landingDistance??Infinity,0,.36):0;
 const rise=MathUtils.smoothstep(vy,0,9);
 const dive=MathUtils.smoothstep(-vy,0,8);
 // The head leads the jump. The tail lags behind at the crest, then curls
 // upward as the mantle tips down. A fast swim keeps the arc shallower.
 const pitch=(.46*rise-.65*dive)*(1-.27*speed)*(1-settle);
 const tail=(.52*rise+.84*(1-rise)*(1-dive)-.50*dive)*(1-settle);
 return {pitch,tail,settle};
}
