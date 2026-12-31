import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

/** Files the rules are made of. None of them may lead to Three.js or to the page. */
const rules=['runner-step','bomb-depth','fez-depth','depth-report','weapon-pose','sprite-frames'];

test('the rules never reach Three.js',()=>{
 const seen=new Set<string>();
 const follow=(file:URL,path:string[])=>{
  if(seen.has(file.href))return;
  seen.add(file.href);
  for(const [line,from] of readFileSync(file,'utf8').matchAll(/^(?:import|export)\b[^;]*?from\s*'([^']+)'/gm)){
   // Types are gone by the time the game runs.
   if(/^(?:import|export)\s+type\b/.test(line))continue;
   assert.ok(from.startsWith('.'),`${[...path,from].join(' → ')}`);
   const next=new URL(/\.(ts|json)$/.test(from)?from:from+'.ts',file);
   if(next.href.endsWith('.ts'))follow(next,[...path,from]);
  }
 };
 for(const name of rules)follow(new URL(`../src/${name}.ts`,import.meta.url),[name]);
});
