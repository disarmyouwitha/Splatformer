/** Every edit goes through here, so it can be undone and survives a reload. */
import {cellIndex} from '../corner-blocks.ts';
import {DRAFT} from './level.ts';
import {$,ed,undo,redo,unit} from './state.ts';

export const discard=$<HTMLButtonElement>('discard');

function keep(){
 ed.draftText=JSON.stringify(ed.drawing);
 discard.hidden=false;
 if($('status').textContent==='Restored your unsaved drawing.')$('status').textContent='';
 try{localStorage.setItem(DRAFT,ed.draftText);}catch{/* export still works */}
}
export function clearDraft(expected:string|null){
 if(localStorage.getItem(DRAFT)!==expected)throw new Error('The draft changed in another tab. Reload to check it.');
 localStorage.removeItem(DRAFT);
 ed.draftText=null;
 discard.hidden=true;
}
let redraw=()=>{};
/** Says how the whole editor is drawn again. */
export function onRedraw(draw:()=>void){redraw=draw;}
export function refresh(){redraw();}
/** Something to go back to with undo. */
export function remember(before=JSON.stringify(ed.drawing)){
 undo.push(before);if(undo.length>200)undo.shift();
 redo.length=0;
}
/** Save the draft and show it. */
export function update(){keep();refresh();}
/** An edit that undo can take back. */
export function change(edit:()=>void){remember();edit();update();}
export function step(from:string[],to:string[]){
 const text=from.pop();if(!text)return;
 ed.selected=[];
 to.push(JSON.stringify(ed.drawing));
 const depth=ed.slice*unit();
 ed.drawing=JSON.parse(text);ed.slice=cellIndex(depth,unit());update();
}
