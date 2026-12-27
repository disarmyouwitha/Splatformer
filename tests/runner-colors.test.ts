import test from 'node:test';
import assert from 'node:assert/strict';
import {inkPalette,paintedParts,pickColor,pickedColor,readRunnerColors,type RunnerColors} from '../src/runner-colors.ts';
import {FRIENDLY_INK} from '../src/ink-palette.ts';

test('saved colors drop anything that is not a color for a known part',()=>{
 assert.deepEqual(readRunnerColors('{"ink":"#12ab9f","eyes":"red","hair":"#ffffff","hat":"#ffffff"}'),{ink:'#12ab9f'});
 for(const bad of [null,'','nope','null','[]'])assert.deepEqual(readRunnerColors(bad),{});
});
test('one ink color paints the hair, squid and tank too',()=>{
 assert.equal(paintedParts({},FRIENDLY_INK.top).hair,undefined,'orange ink leaves the original textures alone');
 const parts=paintedParts({eyes:'#ffffff'},'#2040ff');
 assert.deepEqual([parts.ink,parts.hair,parts.squid,parts.tank,parts.eyes,parts.skin],['#2040ff','#2040ff','#2040ff','#2040ff','#ffffff',undefined]);
});
test('a style with its own color keeps its own pick, apart from the general one',()=>{
 const colors:RunnerColors={ink:'#2040ff'};
 assert.equal(pickedColor(colors,'Holo foil'),undefined);
 pickColor(colors,'#ff00aa','Holo foil');
 assert.deepEqual([pickedColor(colors,'Holo foil'),pickedColor(colors,'Molten rock'),pickedColor(colors)],['#ff00aa',undefined,'#2040ff']);
 const saved=readRunnerColors(JSON.stringify(colors));
 assert.deepEqual(saved,colors);
 assert.ok(!('styleInks' in paintedParts(saved,'#ff00aa')));
 pickColor(saved,undefined,'Holo foil');
 assert.equal(pickedColor(saved,'Holo foil'),undefined);
 assert.deepEqual(readRunnerColors('{"styleInks":{"Holo foil":"red"}}'),{});
});
test('a picked ink gets darker and lighter shades of itself',()=>{
 assert.deepEqual(inkPalette('#6496c8'),{top:'#6496c8',body:'#527ba4',dark:'#283c50',light:'#d4e2f0'});
});
