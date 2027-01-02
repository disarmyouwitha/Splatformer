import {spotKey,upgradeDraft,type Block,type Drawing} from '../src/corner-blocks.ts';

/** Four Corners rebuilt in blocks. It is laid out in 2 m steps, with the tower centres 12 m out. */
export function starterDrawing():Drawing{
 const cells:Drawing['cells']={};
 const fill=(type:Block,i0:number,i1:number,j0:number,j1:number,k0:number,k1:number)=>{
  for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++)for(let k=k0;k<=k1;k++)cells[spotKey([i,j,k])]=type;
 };
 fill('floor',-7,7,-1,-1,-7,7);
 fill('stone',-7,-5,0,7,5,7);    // near left
 fill('stone',-7,-5,0,8,-7,-5);  // far left
 fill('stone',5,7,0,10,-7,-5);   // far right
 fill('wall',5,7,0,6,5,7);       // near right, ready to swim for practice
 fill('ledge',-2,-1,0,0,6,6);
 fill('ledge',-4,-3,1,1,6,6);
 fill('steel',0,1,0,2,-7,-7);
 return upgradeDraft({cells,spawn:[0,-1,6],checkpoints:[[-6,7,6],[-6,8,-6],[6,10,-6]]});
}
