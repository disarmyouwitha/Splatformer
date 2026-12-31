/** How long a super jump takes, and the path it follows. */
export const launchChargeTime=1.5;
export const launchLegTime=.68;
export const landingSettleTime=.26;
export function launchOffset(time:number,arriving:boolean){
 const t=Math.max(0,Math.min(1,time/launchLegTime));
 return {
  x:3.4*(arriving?t-1:t),
  y:7.6*(arriving?1-t*t:2*t-t*t),
  vx:3.4/launchLegTime,
  vy:(arriving?-t:1-t)*15.2/launchLegTime
 };
}
