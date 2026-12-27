import test from 'node:test';
import assert from 'node:assert/strict';
import {inkPalette,paintedParts,readRunnerColors} from '../src/runner-colors.ts';
import {FRIENDLY_INK} from '../src/ink-palette.ts';

test('saved colors drop anything that is not a color for a known part',()=>{
 assert.deepEqual(readRunnerColors('{"ink":"#12ab9f","hair":"red","hat":"#ffffff"}'),{ink:'#12ab9f'});
 for(const bad of [null,'','nope','null','[]'])assert.deepEqual(readRunnerColors(bad),{});
});
test('hair, squid and tank match the ink until they are picked',()=>{
 assert.equal(paintedParts({},FRIENDLY_INK.top).hair,undefined,'orange ink leaves the original textures alone');
 const parts=paintedParts({hair:'#ffffff'},'#2040ff');
 assert.deepEqual([parts.hair,parts.squid,parts.tank,parts.eyes],['#ffffff','#2040ff','#2040ff',undefined]);
});
test('a picked ink gets darker and lighter shades of itself',()=>{
 assert.deepEqual(inkPalette('#6496c8'),{top:'#6496c8',body:'#527ba4',dark:'#283c50',light:'#d4e2f0'});
});
