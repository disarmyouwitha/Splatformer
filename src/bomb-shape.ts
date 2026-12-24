// Side projection of the pyramid and its feet, in gameplay units.
export const BOMB_REST_HEIGHT=.247;
export const bombRings=[
 {y:-.215,radius:.265},{y:-.185,radius:.310},{y:-.115,radius:.296},
 {y:.152,radius:.105},{y:.199,radius:.069},{y:.226,radius:.038}
];
export const bombCorners=[0,2*Math.PI/3,4*Math.PI/3];
const contacts=[
 ...bombRings.flatMap(({radius,y})=>bombCorners.map(angle=>[Math.sin(angle)*radius,y])),
 ...bombCorners.flatMap(angle=>[-1,1].flatMap(side=>[
  [Math.sin(angle)*.245+side*.057*Math.sin(Math.PI/3),-BOMB_REST_HEIGHT],
  [Math.sin(angle)*.245+side*.049*Math.sin(Math.PI/3),-.199]
 ])),
 [0,.272]
];

export function bombSupport(roll:number){
 const sin=Math.sin(roll),cos=Math.cos(roll);
 let x=0,y=Infinity;
 for(const [px,py] of contacts){
  const rotatedY=px*sin+py*cos;
  if(rotatedY<y){
   y=rotatedY;
   x=px*cos-py*sin;
  }
 }
 return {x,height:-y};
}

const turn=2*Math.PI;
const sideAngle=Math.atan2(.226+.185,(.038-.310)*Math.sin(2*Math.PI/3));
export function flatBombAngle(roll:number){
 const base=Math.round(roll/turn)*turn;
 const angle=roll-base;
 return Math.abs(angle)<sideAngle/2?base:base+Math.sign(angle)*sideAngle;
}
