import assert from 'node:assert/strict';
import test from 'node:test';
import {flatten} from '../src/flat-colors.ts';
import {flatPreset,presetLook,renderLooks} from '../src/render-looks.ts';

test('a texture is left with a few solid colors, without specks, and keeps its outline',()=>{
 const size=64,pixels=new Uint8ClampedArray(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  // Shaded red on the left and shaded blue on the right, a few stray green dots, and a corner that does not show.
  const shade=(x*7+y*13)%24,i=(y*size+x)*4,left=x<size/2;
  pixels.set((x+y*size)%997===500?[20,220,20,255]:left?[200+shade,40,30,255]:[30,50,190+shade,255],i);
  if(x<4&&y<4)pixels[i+3]=0;
 }
 const clear=pixels.filter((_,i)=>i%4===3).filter(a=>!a).length;
 flatten(pixels,size,size);
 const colors=new Set<string>();
 for(let i=0;i<pixels.length;i+=4)colors.add(pixels.slice(i,i+3).join());
 assert.equal(colors.size,2,[...colors].join(' | '));
 assert.equal(pixels.filter((_,i)=>i%4===3).filter(a=>!a).length,clear);
 const at=(x:number,y:number)=>pixels.slice((y*size+x)*4,(y*size+x)*4+3);
 assert.ok(at(10,30)[0]>190&&at(50,30)[2]>180);
});
test('Flat Color is a look of its own, without shading or outlines, and the others stay where they were',()=>{
 const index=renderLooks.findIndex(({name})=>name==='Flat Color'),{shade,outline}=presetLook(index);
 assert.deepEqual([shade,outline],[0,0]);
 assert.deepEqual(renderLooks.map((_,i)=>flatPreset(i)),renderLooks.map((_,i)=>i===index));
 assert.equal(renderLooks[0].name,'Base (Flat)');assert.equal(renderLooks[1].name,'Cel + Outline');
});
