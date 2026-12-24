export const RIFLE_CHARGE_SECONDS=.85;
export const RIFLE_RECOIL_SECONDS=.17;

export class RifleCharge{
 private held=false;
 level=0;

 update(dt:number,held:boolean,enabled:boolean){
  if(!enabled){this.cancel();return null;}
  if(held){
   this.held=true;
   this.level=Math.min(1,this.level+dt/RIFLE_CHARGE_SECONDS);
   return null;
  }
  if(!this.held)return null;
  const power=this.level;
  this.cancel();
  return power;
 }

 cancel(){this.held=false;this.level=0;}
}

export function rifleShot(charge:number){
 const power=.25+.75*charge;
 return {range:8+27*power,damage:Math.round(2+8*power),inkCost:7+11*power,radius:.65+.85*power};
}

/** First intersection with a target box, expressed as distance along a normalized ray. */
export function rifleTargetDistance(
 x:number,y:number,dx:number,dy:number,range:number,
 left:number,bottom:number,right:number,top:number
){
 let entry=0,exit=range;
 for(const [origin,dir,min,max] of [[x,dx,left,right],[y,dy,bottom,top]]){
  if(Math.abs(dir)<1e-7){
   if(origin<min||origin>max)return null;
   continue;
  }
  const a=(min-origin)/dir,b=(max-origin)/dir;
  entry=Math.max(entry,Math.min(a,b));
  exit=Math.min(exit,Math.max(a,b));
  if(entry>exit)return null;
 }
 return entry;
}
