import {mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {courses} from '../src/maps.ts';

const directory=process.argv[2];
if(!directory)throw new Error('Provide a world directory.');
mkdirSync(directory,{recursive:true});
courses.forEach((course,index)=>{
 const path=join(directory,index+'.json');
 if(!existsSync(path))writeFileSync(path,JSON.stringify(course,null,2),{flag:'wx'});
});
