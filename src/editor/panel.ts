/** The buttons and lists beside the view. */
import {BLOCKS,type Block,fromCourse,retype,type Drawing,starterDrawing} from '../corner-blocks.ts';
import {enemyStats} from '../enemy-stats.ts';
import {objectKinds} from '../placed-objects.ts';
import {drainKinds} from '../maps.ts';
import {validCourse} from '../level-data.ts';
import {previewCourse} from '../world.ts';
import {drawnCourse} from './saving.ts';
import {MAP} from './level.ts';
import {TOOLS,TOOL_KEYS,BLOCK_KINDS,MARKERS,ed,$,undo,redo} from './state.ts';
import {refresh,change,step} from './draft.ts';
import {setFlat} from './camera.ts';

for(const [n,tool] of TOOL_KEYS.entries()){
 const {label,help,color}=TOOLS[tool],button=document.createElement('button');
 button.dataset.tool=tool;button.title=help;
 button.textContent=n+1+' '+label;
 if(color)button.style.setProperty('--swatch',color);
 button.onclick=()=>{ed.tool=tool;refresh();};
 $(MARKERS.includes(tool)?'markers':'tools').append(button);
}
const typePicker=$<HTMLSelectElement>('type');
for(const type of BLOCK_KINDS)typePicker.add(new Option(BLOCKS[type].label,type));
/** Sets what the brush paints, or changes the shapes that are selected. */
typePicker.onchange=()=>{
 const type=typePicker.value as Block;
 ed.type=type;
 if(ed.selected.length){
  change(()=>{ed.selected=retype(ed.drawing,ed.selected,type);});
 }else refresh();
 typePicker.blur();
};
for(const [kind,{name}] of Object.entries(enemyStats))$<HTMLSelectElement>('monster-kind').add(new Option(name,kind,kind==='smallfry',
 kind==='smallfry'));
for(const [kind,name] of Object.entries(objectKinds))$<HTMLSelectElement>('object-kind').add(new Option(name,kind));
$<HTMLSelectElement>('object-kind').add(new Option('Key (in a crate)','key'),1);
for(const kind of drainKinds)$<HTMLSelectElement>('drain-kind').add(new Option(kind[0].toUpperCase()+kind.slice(1),kind));
$('flat').onclick=()=>{if(!ed.flat)return setFlat(ed.view);ed.flat=false;refresh();};
$('undo').onclick=()=>step(undo,redo);
$('redo').onclick=()=>step(redo,undo);
$<HTMLInputElement>('cut').oninput=e=>{const v=Number((e.target as HTMLInputElement).value);ed.cut=v>=16?99:v;refresh();};
/** Start again from another drawing, keeping the monsters and objects. */
function startOver(question:string,next:Drawing){
 if(!confirm(question))return;
 change(()=>{
  ed.selected=[];
  const keep=ed.drawing.keep&&{...ed.drawing.keep,fixed:[]};
  ed.drawing={...next,keep};
 });
}
$('clear').onclick=()=>startOver('Remove every block? Undo brings them back until you reload.',
 {blockSize:1,cells:{},spawn:[.5,-1,.5],checkpoints:[]});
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
