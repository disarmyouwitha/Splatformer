/** What is being edited: the drawing, the tool in hand, the view and the selection. */
import * as T from 'three';
import {type Block,BLOCKS,type Spot,cellIndex,type Drawing,blankDrawing} from '../corner-blocks.ts';
import {markColors} from '../marker-colors.ts';
import {quarterTurn} from '../quarter-turn.ts';
import {type Platform,type SurfaceFace} from '../maps.ts';
import {type Placed} from '../placed-objects.ts';

export const ed:{drawing:Drawing;tool:Tool;/** What the block brush paints. */type:Block;flat:boolean;view:number;slice:number;cut:number;
 /** The meshes the pointer can hit. */
 picks:T.Mesh[];
 selected:Platform[];side:SurfaceFace;textureSource:Platform|undefined;
 /** Whether whole surfaces are edited, rather than single blocks. */
 surfaces:boolean;
 /** The chosen monster, by number, and the picked object. */
 chosen:number;picked:Placed|undefined;/** The spawn, checkpoint or drain that is picked. */marker:Marker|undefined;
 /** The level as last saved, and the draft kept in this browser. */
 published:string;draftText:string|null}={
 drawing:blankDrawing(),tool:'select',type:'stone',flat:false,view:0,slice:0,cut:99,picks:[],selected:[],side:'top',textureSource:undefined,
 surfaces:true,chosen:-1,picked:undefined,marker:undefined,published:'',draftText:null};

/** One of the flags and pipes on the floor, by its place in its list, or the label of a checkpoint. */
export type Marker={kind:'spawn'|'checkpoint'|'drain'|'label';index:number};
export const SIDES=['South','East','North','West'];
type Tool='select'|'block'|'spawn'|'checkpoint'|'monster'|'object'|'drain'|'erase';
export const MARKERS:readonly Tool[]=['spawn','checkpoint','monster','object','drain'];
export const MOST_MONSTERS=60;
export const MOST_DRAINS=20,MOST_CHECKPOINTS=12;
/** The tools, in the order of their number keys. */
export const TOOLS:Record<Tool,{label:string;help:string;color?:string}>={
 select:{label:'Select',help:'Click a shape. Shift-click to add more.'},
 block:{label:'Block',help:'Place blocks of the type below'},
 erase:{label:'Erase',help:'Remove blocks, or whole shapes'},
 spawn:{label:'Spawn',help:'Place the player’s starting point',color:markColors.spawn},
 checkpoint:{label:'Checkpoint',help:'Place a checkpoint. The last one is the exit. With none, the level is free play.',color:markColors.checkpoint},
 monster:{label:'Monster',help:'Place an enemy on a surface',color:markColors.monster},
 object:{label:'Object',help:'Place an egg, crate, door, or bomb target',color:markColors.object},
 drain:{label:'Sewer drain',help:'Drops monsters here when the player comes near',color:markColors.drain}
};
export const TOOL_KEYS=Object.keys(TOOLS) as Tool[];
export const BLOCK_KINDS=Object.keys(BLOCKS) as Block[];
export const $=<E extends HTMLElement>(id:string)=>document.getElementById(id) as E;

export const undo:string[]=[],redo:string[]=[];

export function deselect(){ed.chosen=-1;ed.picked=ed.marker=undefined;}

export function depthOf([i,,k]:Spot){return cellIndex(quarterTurn(i,k,ed.view).z);}

/** The exact platform filling a spot, or -1. */
export function pieceAt([i,j,k]:Spot){
 const x=i,y=j+.5,z=k;
 return ed.drawing.keep?.fixed?.findIndex(([left,top,width,height,,,mid,depth])=>
  x>=left&&x<=left+width&&y<=top&&y>=top-height&&Math.abs(z-(mid??0))<=(depth??6)/2)??-1;
}
