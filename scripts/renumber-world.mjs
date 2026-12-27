// Moves the levels saved on a server to the order of the campaign: its eight rooms, then the bonus level.
// The rooms used to be saved as 9 to 16, behind the side-scrolling levels, which leave the game.
// Run it once on a world directory after deploying the matching build, then run seed-world.mjs to fill the gaps.
import {copyFileSync,existsSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {BONUS,courses} from '../src/maps.ts';

const directory=process.argv[2];
if(!directory)throw new Error('Provide a world directory.');
const file=index=>join(directory,index+'.json');
const saved=new Map();
for(let index=0;index<17;index++)if(existsSync(file(index)))saved.set(index,JSON.parse(readFileSync(file(index),'utf8')));
// In the old order, no room comes ahead of the bonus level and no side-scroller comes after it.
for(const [index,course] of saved)if(index!==BONUS&&!!course.square!==index>BONUS)throw new Error(`Level ${index} is already in the new order. Nothing was changed.`);
const backup=join(directory,'before-renumbering');
if(existsSync(backup))throw new Error(`${backup} exists. Nothing was changed.`);
mkdirSync(backup);
for(const index of saved.keys())copyFileSync(file(index),join(backup,index+'.json'));
for(const index of saved.keys())if(index!==BONUS)rmSync(file(index));
for(const [index,course] of saved){
 if(index===BONUS)continue;
 if(index<BONUS){console.log(`${index} -> backup only  ${course.name}`);continue;}
 const place=index-BONUS-1;
 writeFileSync(file(place),JSON.stringify({...course,name:courses[place].name},null,2));
 console.log(`${index} -> ${place}  ${courses[place].name}`);
}
console.log('The old files are in '+backup);
