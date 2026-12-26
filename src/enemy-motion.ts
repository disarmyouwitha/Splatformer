import type {EnemyKind} from './maps.ts';

export function bossCannons(hp:number,maxHp:number){
 return hp>maxHp*2/3?2:hp>maxHp/3?1:0;
}
export function bossArtStage(hp:number,maxHp:number){
 const guns=bossCannons(hp,maxHp);
 return guns===2?0:guns===1?1:hp>maxHp*.15?2:3;
}

export function enemyMuzzle(kind:EnemyKind,width:number,height:number,direction:number,slot=0){
 const x=kind==='boss'&&slot===2?.06:.46;
 const y=kind==='rival'?.66:kind==='sentry'?.39:kind==='lobber'?.73:kind==='boss'?(slot===0?.74:slot===1?.59:.60):.53;
 return {x:width*x*direction,y:height*y};
}

const clamp=(value:number)=>Math.max(0,Math.min(1,value));
/** Deform the illustrated sprite around its chassis and joints. Coordinates are in sprite units (-.5 to .5). */
export function enemyVertex(kind:EnemyKind,x:number,y:number,time:number,aim:number,recoil:number,slot:number,moving:boolean){
 let px=x,py=y;
 if(kind==='boss'){
  const lower=clamp((-y-.025)/.44);
  const cadence=time*5.2+Math.abs(x)*7+(x>0?Math.PI:0);
  if(moving){
   px+=Math.sin(cadence)*lower*.055;
   py+=Math.max(0,Math.cos(cadence))*lower*.052;
  }
  if(slot<2){
   const gunY=slot===0?.24:.085;
   const gun=clamp((-x-.09)/.27)*clamp(1-Math.abs(y-gunY)/.11);
   px+=gun*recoil*.10;
  }else{
   const core=clamp(1-Math.abs(x-.02)*4)*clamp(1-Math.abs(y-.12)*4);
   px+=x*core*recoil*.12;py+=y*core*recoil*.12;
  }
 }else if(kind==='sentry'){
  const jointX=.15,jointY=.055,upper=clamp((y-jointY)/.14);
  const angle=-Math.max(-.33,Math.min(.33,aim))*.78;
  const dx=x-jointX,dy=y-jointY;
  px+=(dx*Math.cos(angle)-dy*Math.sin(angle)-dx+recoil*.055)*upper;
  py+=(dx*Math.sin(angle)+dy*Math.cos(angle)-dy)*upper;
 }else if(kind==='lobber'){
  const barrel=clamp((-x-.06)/.32);
  px+=barrel*recoil*.12;
  py+=barrel*recoil*.07;
  const flame=clamp((-y-.31)/.19);
  px+=Math.sin(time*17)*flame*.025;
  py+=Math.sin(time*23)*flame*.045;
 }else if(kind==='rival'){
  // A small secondary hair and gun recoil motion complements the drawn poses.
  const hair=clamp((y-.2)/.25);
  px+=Math.sin(time*9)*hair*.016;
  px+=clamp((-x-.10)/.30)*recoil*.03;
 }else{
  px+=recoil*.06*clamp((-x+.2)/.45);
 }
 return {x:px,y:py};
}
