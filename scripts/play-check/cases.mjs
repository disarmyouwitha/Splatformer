// What the play check plays. Every level from its start, then spots a short random run would never reach.
import {existsSync,readFileSync} from 'node:fs';
import {courses,drainKinds} from '../../src/maps.ts';
import {cloneCourse,enemyDeck,validCourse} from '../../src/level-data.ts';

const saved=new URL('../../.world-data/',import.meta.url);
const levels=courses.map((course,i)=>{
 const file=new URL(i+'.json',saved);
 return cloneCourse(existsSync(file)?JSON.parse(readFileSync(file,'utf8')):course);
});
const title=i=>levels[i].name.replace(/^\d+ · /,'');
/** The campaign with one level changed. */
function changed(map,edit){
 const all=levels.map(cloneCourse);
 edit(all[map]);
 if(!validCourse(all[map]))throw new Error('The play check made a level the game would refuse: '+title(map));
 return {map,levels:all};
}
/** Start a few steps from a monster, on the platform it stands on. */
const beside=(map,index)=>changed(map,course=>{
 const enemy=course.enemies[index],deck=enemyDeck(course,enemy),[x,top,w]=course.platforms[deck];
 const spot=enemy.x-5>x+.6?enemy.x-5:Math.min(x+w-.6,enemy.x+5);
 course.start={x:spot,y:top,z:enemy.z??course.platforms[deck][6]??0};
});
/** One long floor with a wall at each end, and the monsters given. */
const arena=(enemies,drains)=>changed(0,course=>{
 course.platforms=[[-40,-6,80,1],[-34,0,68,2,null,null,0,6],[-36,9,2,11,null,null,0,6],[34,9,2,11,null,null,0,6],[-6,3.4,7,1,null,null,0,6]];
 course.start={x:0,y:0,z:0};
 course.puzzles=[{x:30,y:0,name:'01 / EXIT',tip:'The far end.'}];
 course.enemies=enemies.map((kind,i)=>({kind,x:(i%2?-1:1)*(6+Math.floor(i/2)*6),y:0,z:0,range:2.5}));
 if(drains)course.drains=drains.map((kind,i)=>({x:-15+i*6,y:0,z:0,kind,count:2}));
 delete course.crates;delete course.gate;delete course.eggs;
});
const atExit=map=>changed(map,course=>{
 const exit=course.puzzles.at(-1);
 course.start={x:exit.x,y:exit.y,...(exit.z===undefined?{}:{z:exit.z})};
 course.puzzles=[{x:exit.x,y:exit.y,...(exit.z===undefined?{}:{z:exit.z}),name:exit.name,tip:exit.tip}];
 delete course.gate;
});

export const cases=[
 ...levels.map((_,map)=>({name:'start: '+title(map),map,levels})),
 ...levels.flatMap((level,map)=>level.enemies.length?[...new Set([0,level.enemies.length-1])].map(i=>({name:`${level.enemies[i].kind} ${i}: `+title(map),...beside(map,i)})):[]),
 {name:'monsters: small',...arena(['smallfry','chum','cohock','drone','rival','smallfry'])},
 {name:'monsters: big',...arena(['scrapper','goldie','maws','sentry','lobber','boss']),draw:true},
 {name:'monsters: drains',...arena(['chum'],[...drainKinds])},
 {name:'key crate: Lockbox Depot',...changed(4,course=>{const crate=course.crates.find(c=>c.key);course.start={x:crate.x,y:crate.y,...(crate.z===undefined?{}:{z:crate.z})};})},
 {name:'exit: Spiral Test Chamber',...atExit(0),launch:true},
 {name:'exit: Four Corners',...atExit(8),launch:true},
 {name:'controller: Undercover Foundry',map:2,levels,pad:true},
 {name:'controller: monsters',...arena(['rival','chum','lobber']),pad:true},
 {name:'over the shoulder: Ink Canal',map:1,levels,shoulder:true}
];
