import test from 'node:test';
import assert from 'node:assert/strict';
import {freeInkName,isPlain,plainTune,readCustomInks,readTune} from '../src/custom-inks.ts';

const finishes=['Match look','Glitter'] as const;
const ink={name:'Berry',finish:'Glitter',color:'#aa33cc',tune:{...plainTune,shine:1.5}};

test('a saved ink comes back as it was',()=>{
 assert.deepEqual(readCustomInks(JSON.stringify([ink]),finishes),[ink]);
});
test('broken saved inks are dropped without losing the good ones',()=>{
 const bad=[null,4,{...ink,finish:'Gone'},{...ink,name:' '},{...ink,name:'Glitter'},{...ink,color:'red'},ink,{...ink,color:'#000000'}];
 assert.deepEqual(readCustomInks(JSON.stringify(bad),finishes),[ink]);
 for(const stored of [null,'','nope','{}'])assert.deepEqual(readCustomInks(stored,finishes),[]);
});
test('slider settings stay in range and missing ones keep the original look',()=>{
 const tune=readTune({size:99,shine:'2',bumps:-4,second:'blue'});
 assert.deepEqual(tune,{...plainTune,size:2.5});
 assert.ok(isPlain(readTune(undefined))&&!isPlain(tune));
});
test('a taken name gets a number',()=>{
 assert.equal(freeInkName('  Berry ',['Berry','Berry 2']),'Berry 3');
 assert.equal(freeInkName('',[]),'My ink');
 const long='x'.repeat(40);
 assert.equal(freeInkName(long,[freeInkName(long,[])]).length,24);
});
