// Compares how every level behaves with a saved recording. Add --record to save a new one.
import {spawn} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {build} from 'esbuild';

const here=import.meta.dirname,recording=join(here,'recording.txt'),PARTS=3;
const temporary=mkdtempSync(join(tmpdir(),'level-check-')),bundle=join(temporary,'sim.mjs');
await build({entryPoints:[join(here,'sim.ts')],bundle:true,platform:'node',format:'esm',outfile:bundle,nodePaths:[resolve(here,'../../node_modules')],logLevel:'error'});
const outputs=await Promise.all(Array.from({length:PARTS},(_,part)=>new Promise((done,fail)=>{
 let text='';
 const child=spawn(process.execPath,[bundle,String(part)],{stdio:['ignore','pipe','inherit']});
 child.stdout.on('data',chunk=>text+=chunk);
 child.on('close',code=>code?fail(new Error('The level run failed.')):done(text));
})));
rmSync(temporary,{recursive:true,force:true});
const now=outputs.join('').trim().split('\n').sort();
if(process.argv.includes('--record')){
 writeFileSync(recording,now.join('\n')+'\n');
 console.log(`Recorded ${now.length} runs.`);
}else{
 const before=existsSync(recording)?readFileSync(recording,'utf8').trim().split(/\r?\n/):[];
 const changed=now.filter(line=>!before.includes(line)).map(line=>line.split(' ')[0]);
 console.log(changed.length?'DIFFERENT: '+changed.join(', '):before.length===now.length?`All ${now.length} level runs match the recording.`:'The number of runs changed.');
 process.exitCode=changed.length||before.length!==now.length?1:0;
}
