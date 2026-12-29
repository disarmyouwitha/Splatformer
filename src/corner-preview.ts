// The four small pictures in the block editor: what the player sees from each side.
import {quarterTurn} from './quarter-turn.ts';
import {FRIENDLY_INK,HOSTILE_INK} from './ink-palette.ts';
import {BLOCKS,cellWidth,blockHeight,keptDrains,keptEnemies,spotKey,spotOf,supported,type Drawing,type Spot} from './corner-blocks.ts';

export const markColors={spawn:'#62ead3',checkpoint:'#ffce77',exit:'#ff6f91',monster:'#b26cff',drain:'#adf44e',object:'#ffc12e'} as const;
/** The last checkpoint is the exit, and has its own color. */
export const checkpointColor=(drawing:Drawing,index:number)=>index===drawing.checkpoints.length-1?markColors.exit:markColors.checkpoint;

/** Draw the room flattened, as each quarter turn shows it. All four share one scale. */
export function drawPreviews(canvases:readonly HTMLCanvasElement[],drawing:Drawing){
 const unit=cellWidth(drawing);
 const cells=Object.entries(drawing.cells).map(([key,type])=>({spot:spotOf(key),type}));
 const pieces=drawing.keep?.fixed??[];
 const reach=2+Math.max(8*unit,
  ...cells.flatMap(({spot:[i,,k]})=>[Math.abs(i)*unit,Math.abs(k)*unit]),
  ...pieces.flatMap(([left,,width,,,,z,depth])=>[Math.abs(left),Math.abs(left+width),Math.abs(z??0)+(depth??6)/2]));
 const low=Math.min(-1,...cells.map(c=>c.spot[1]),...pieces.map(([,top,,height])=>top-height));
 const high=Math.max(10,...cells.map(c=>c.spot[1]+3),...pieces.map(([,top])=>top+2));
 for(const [view,out] of canvases.entries())drawView(out,view);

 function drawView(out:HTMLCanvasElement,view:number){
  const g=out.getContext('2d')!;
  const scale=Math.min(out.width/(reach*2),out.height/(high-low));
  const across=(u:number)=>out.width/2+u*scale,down=(y:number)=>out.height/2-(y-(low+high)/2)*scale;
  const flatten=([i,,k]:Spot)=>quarterTurn(unit*i,unit*k,view);
  const dot=(u:number,y:number,color:string,radius:number)=>{
   g.fillStyle=color;g.beginPath();g.arc(across(u),down(y),radius,0,7);g.fill();
  };
  const mark=(spot:Spot,color:string)=>dot(flatten(spot).x,spot[1]+1.8,color,4);

  g.fillStyle='#243a48';g.fillRect(0,0,out.width,out.height);
  for(const {spot,type} of [...cells].sort((a,b)=>flatten(a.spot).z-flatten(b.spot).z)){
   const [i,j,k]=spot,top=down(j+1),left=across(flatten(spot).x-unit/2),width=unit*scale,edge=Math.max(2,scale*.2);
   g.globalAlpha=type==='glass'?.35:type==='ghost'?.45:1;
   g.fillStyle=BLOCKS[type].color;g.fillRect(left,top,width+.5,blockHeight(type)*scale+.5);
   g.fillStyle=type==='hostile'?HOSTILE_INK.top:FRIENDLY_INK.top;
   if((type==='floor'||type==='hostile'||type==='wall')&&!drawing.cells[spotKey([i,j+1,k])])g.fillRect(left,top,width,edge);
   if(type==='wall'||type==='floor'){
    // Only the sides with no block against them.
    const open=(way:number)=>{const step=quarterTurn(way,0,4-view);return !drawing.cells[spotKey([i+step.x,j,k+step.z])];};
    if(open(-1))g.fillRect(left,top,edge,scale);
    if(open(1))g.fillRect(left+width-edge,top,edge,scale);
   }
   g.globalAlpha=1;
  }
  for(const [left,top,width,height,coat,,z,depth] of pieces){
   // Exact platforms, seen from the front or behind, or end on from the sides.
   const span=view%2?depth??6:width,centre=quarterTurn(left+width/2,z??0,view).x,start=across(centre-span/2);
   g.fillStyle=coat==='hostile'?HOSTILE_INK.top:'#8d99a8';
   g.fillRect(start,down(top),across(centre+span/2)-start,down(top-height)-down(top));
  }
  if(supported(drawing,drawing.spawn))mark(drawing.spawn,markColors.spawn);
  for(const {at} of keptDrains(drawing))mark(at,markColors.drain);
  for(const {x,y,z=0} of keptEnemies(drawing))dot(quarterTurn(x,z,view).x,y+.8,markColors.monster,3);
  drawing.checkpoints.forEach((spot,n)=>mark(spot,checkpointColor(drawing,n)));
 }
}
