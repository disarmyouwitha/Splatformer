/** The buttons and lists beside the view. */
import {BLOCKS,type Block,fromCourse,toCourse,type Drawing,starterDrawing} from '../corner-blocks.ts';
import {enemyStats} from '../enemy-stats.ts';
import {objectKinds} from '../placed-objects.ts';
import {drainKinds} from '../maps.ts';
import {validCourse} from '../level-data.ts';
import {previewCourse} from '../world.ts';
import {drawnCourse} from './saving.ts';
import {MAP} from './level.ts';
import {TOOLS,OTHER_TOOLS,ed,$,cubeBlocks,depthOf,undo,redo} from './state.ts';
import {refresh,change,step} from './draft.ts';
import {setFlat} from './camera.ts';

for(const [n,t] of TOOLS.entries()){
 const {label,help='',color}=t in BLOCKS?BLOCKS[t as Block]:OTHER_TOOLS[t as keyof typeof OTHER_TOOLS];
 const button=document.createElement('button');
 button.dataset.tool=t;button.title=help;
 button.textContent=(n<9?n+1+' ':'')+label;
 if(color)button.style.setProperty('--swatch',color);
 button.onclick=()=>{ed.tool=t;refresh();};
 $('tools').append(button);
}
for(const [kind,{name}] of Object.entries(enemyStats))$<HTMLSelectElement>('monster-kind').add(new Option(name,kind,kind==='smallfry',
 kind==='smallfry'));
for(const [kind,name] of Object.entries(objectKinds))$<HTMLSelectElement>('object-kind').add(new Option(name,kind));
for(const kind of drainKinds)$<HTMLSelectElement>('drain-kind').add(new Option(kind[0].toUpperCase()+kind.slice(1),kind));
cubeBlocks.onchange=()=>{
 const width=cubeBlocks.checked?1:2;
 const next=Object.keys(ed.drawing.cells).length||ed.drawing.keep?.fixed?.length
  ?fromCourse(toCourse(ed.drawing),width,true)
  :{...ed.drawing,blockSize:width===1?1 as const:undefined};
 if(!next){
  $('status').textContent='Put the spawn on a surface before changing the block size.';
  cubeBlocks.checked=ed.drawing.blockSize===1;
  return;
 }
 change(()=>{ed.drawing=next;ed.selected=[];if(ed.flat)ed.slice=depthOf(ed.drawing.spawn);});
};
for(let v=0;v<4;v++)$('preview'+v).onclick=()=>setFlat(v);
$('free').onclick=()=>{ed.flat=false;refresh();};
$('undo').onclick=()=>step(undo,redo);
$('redo').onclick=()=>step(redo,undo);
$<HTMLInputElement>('cut').oninput=e=>{const v=Number((e.target as HTMLInputElement).value);ed.cut=v>=16?99:v;refresh();};
/** Start again from another drawing, keeping the monsters and objects. */
function startOver(question:string,next:Drawing){
 if(!confirm(question))return;
 change(()=>{
  ed.selected=[];
  const keep=ed.drawing.keep&&{...ed.drawing.keep,fixed:[]};
  const blockSize=ed.drawing.blockSize;
  ed.drawing=blockSize&&Object.keys(next.cells).length?fromCourse(toCourse({...next,keep}),blockSize,true)??next
   :{...next,keep,blockSize};
 });
}
$('clear').onclick=()=>startOver('Remove every block? Undo brings them back until you reload.',
 {cells:{},spawn:[0,-1,0],checkpoints:[]});
$('fresh').onclick=()=>startOver('Replace the drawing with the starter towers? Undo brings it back until you reload.',starterDrawing());
$('export').onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify(drawnCourse(),null,2)],{type:'application/json'}));
 Object.assign(document.createElement('a'),{href:url,download:'four-corners.json'}).click();URL.revokeObjectURL(url);
};
$<HTMLInputElement>('import').onchange=async e=>{
 const input=e.target as HTMLInputElement,file=input.files?.[0];if(!file)return;
 try{
  const data=JSON.parse(await file.text());
  const next=validCourse(data)?fromCourse(data):undefined;
  if(!next)throw new Error('That file was not built with this editor.');
  change(()=>{ed.drawing=next;});
 }catch(error){alert('Could not import: '+(error as Error).message);}
 input.value='';
};

const stopPlaying=()=>{$('playtest').hidden=true;$<HTMLIFrameElement>('game').src='about:blank';};
$('play').onclick=()=>{
 const game=$<HTMLIFrameElement>('game');
 $('playtest').hidden=false;game.src=previewCourse(MAP,drawnCourse());
 game.onload=()=>game.contentWindow?.focus();
};
$('stop').onclick=stopPlaying;
