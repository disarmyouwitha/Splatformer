/** What is being edited: the drawing, the tool in hand, the view and the selection. */
import * as T from 'three';
import {type Block,BLOCKS,cellWidth,type Spot,cellIndex,type Drawing,starterDrawing} from '../corner-blocks.ts';
import {markColors} from '../corner-preview.ts';
import {quarterTurn} from '../quarter-turn.ts';
import {type Platform,type SurfaceFace} from '../maps.ts';
import {type Placed} from '../placed-objects.ts';

export const ed:{drawing:Drawing;tool:Tool;flat:boolean;view:number;slice:number;cut:number;
 /** The meshes the pointer can hit. */
 picks:T.Mesh[];
 selected:Platform[];side:SurfaceFace;textureSource:Platform|undefined;
 /** Whether whole surfaces are edited, rather than single blocks. */
 surfaces:boolean;
 /** The chosen monster, by number, and the picked object. */
 chosen:number;picked:Placed|undefined;
 /** The level as last saved, and the draft kept in this browser. */
 published:string;draftText:string|null}={
 drawing:starterDrawing(),tool:'select',flat:false,view:0,slice:0,cut:99,picks:[],selected:[],side:'top',textureSource:undefined,
 surfaces:true,chosen:-1,picked:undefined,published:'',draftText:null};

export const SIDES=['South','East','North','West'];
type Tool=Block|'select'|'spawn'|'checkpoint'|'monster'|'object'|'drain'|'erase';
export const MARKERS:readonly Tool[]=['spawn','checkpoint','monster','object','drain'];
export const MOST_MONSTERS=60;
export const MOST_DRAINS=20,MOST_CHECKPOINTS=3;
/** The brushes that are not blocks. */
export const OTHER_TOOLS:Record<Exclude<Tool,Block>,{label:string;help?:string;color?:string}>={
 spawn:{label:'Spawn',help:'Place the player’s starting point'},
 checkpoint:{label:'Checkpoint',help:'Place a checkpoint. The last checkpoint is the exit.'},
 monster:{label:'Monster',help:'Place an enemy on a surface',color:markColors.monster},
 object:{label:'Object',help:'Place an egg, crate, door, or bomb target',color:markColors.object},
 drain:{label:'Sewer drain',help:'drops monsters here after a turn',color:markColors.drain},
 select:{label:'Select',help:'Click a face. Shift-click to add shapes.'},
 erase:{label:'Erase',help:'Remove blocks or whole surfaces, depending on the editor mode'}
};
export const BLOCK_KINDS=Object.keys(BLOCKS) as Block[];
export const TOOLS:Tool[]=[...BLOCK_KINDS,...Object.keys(OTHER_TOOLS) as (keyof typeof OTHER_TOOLS)[]];
export const $=<E extends HTMLElement>(id:string)=>document.getElementById(id) as E;

export const unit=()=>cellWidth(ed.drawing);
export const cubeBlocks=$<HTMLInputElement>('cube-blocks');

export const undo:string[]=[],redo:string[]=[];

export function deselect(){ed.chosen=-1;ed.picked=undefined;}

export function depthOf([i,,k]:Spot){return cellIndex(quarterTurn(i,k,ed.view).z*unit(),unit());}

/** The exact platform filling a spot, or -1. */
export function pieceAt([i,j,k]:Spot){
 const x=unit()*i,y=j+.5,z=unit()*k;
 return ed.drawing.keep?.fixed?.findIndex(([left,top,width,height,,,mid,depth])=>
  x>=left&&x<=left+width&&y<=top&&y>=top-height&&Math.abs(z-(mid??0))<=(depth??6)/2)??-1;
}
