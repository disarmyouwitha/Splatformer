// The outline of one ink stroke: a ragged blot, with a few loose drops around the larger ones.
const grain=(n:number)=>.5+.5*Math.sin(n*127.1+31.7);
export type Fan={u:number;v:number;ru:number;rv:number;sides:number;seed:number};

/** The body first, then its drops. `u` runs along the face and `v` across it, from the middle of the stroke. */
export function strokeFans({id,radius,width,trail}:{id:number;radius:number;width:number;trail:boolean}):Fan[]{
 const seed=id*4.7,fans:Fan[]=[{u:0,v:0,ru:radius,rv:width,sides:21,seed}];
 if(trail||radius<.25)return fans;
 for(let i=0;i<4;i++){
  const angle=i*Math.PI/2+grain(seed+i)*1.2;
  const offset=1.02+grain(seed+i+4)*.26;
  const size=.07+grain(seed+i+8)*.1;
  fans.push({u:Math.cos(angle)*offset*radius,v:Math.sin(angle)*offset*width,ru:size,rv:size*.8,sides:9,seed:seed+i});
 }
 return fans;
}
/** How far each corner of a fan reaches, as a share of its size. Always between .6 and 1.14. */
export function fanReach({sides,seed}:Fan){
 return Float64Array.from({length:sides},(_,i)=>.73+.28*grain(seed+i)+.13*Math.sin(i*Math.PI*2/sides*5+seed));
}
