import {createHash} from 'node:crypto';
import {readdirSync} from 'node:fs';
import {defineConfig} from 'vite';
import {resolve} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync,existsSync,renameSync} from 'node:fs';
import {courses} from './src/maps.ts';
import {courseProblem,validCourse} from './src/level-data.ts';

// Public assets keep their original paths for external tools. Version each
// file independently so a changed animation doesn't invalidate every model.
function characterVersions(){
 const versions:Record<string,string>={};
 for(const folder of ['inkling','inkling/motion','enemies']){
  const directory='characters/'+folder;
  for(const name of readdirSync(resolve(import.meta.dirname,'public',directory))){
   if(!/\.(glb|clip|json)$/.test(name))continue;
   const path='/'+directory+'/'+name;
   const bytes=readFileSync(resolve(import.meta.dirname,'public'+path));
   versions[path]=createHash('sha256').update(bytes).digest('hex').slice(0,16);
  }
 }
 return versions;
}

export default defineConfig(({command})=>({
 define:{__CHARACTER_VERSIONS__:JSON.stringify(command==='build'?characterVersions():{})},
 server:{fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.world-data/**']}},
 plugins:[{
  name:'local-world-files',
  configureServer(server){
   // Production uses the web server's native PUT support.
   const dir=resolve(import.meta.dirname,'.world-data');
   server.middlewares.use(async(req,res,next)=>{
    const match=req.url?.match(/^\/world\/(0|[1-9]\d*)\.json$/);
    if(!match||Number(match[1])>=courses.length)return next();
    const file=resolve(dir,match[1]+'.json');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Content-Type','application/json');
    if(req.method==='GET')return res.end(existsSync(file)?readFileSync(file):JSON.stringify(courses[Number(match[1])]));
    if(req.method!=='PUT'||!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress??'')||
       req.headers.origin!=='http://'+req.headers.host){res.statusCode=403;return res.end();}
    try{
     let body='';
     for await(const chunk of req){body+=chunk;if(body.length>262144)throw new Error('Too large');}
     const data=JSON.parse(body);
     if(!validCourse(data)||courseProblem(data))throw new Error('Bad course');
     mkdirSync(dir,{recursive:true});
     writeFileSync(file+'.tmp',body);renameSync(file+'.tmp',file);
     res.statusCode=204;
    }catch{res.statusCode=400;}
    res.end();
   });
  }
 }],
 build:{rollupOptions:{input:{game:resolve(import.meta.dirname,'index.html'),renderLab:resolve(import.meta.dirname,'render-lab.html'),levelEditor:resolve(import.meta.dirname,'level-editor.html'),cornerEditor:resolve(import.meta.dirname,'corner-editor.html')}}}
}));
