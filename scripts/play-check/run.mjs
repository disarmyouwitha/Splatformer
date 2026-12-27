// Plays the real game with scripted controls and compares every moment with a saved recording.
//   npm run play-check             compare with the recording
//   npm run play-check -- --record save a new recording, after a change that is meant to be seen
//   npm run play-check -- foundry  only the runs with this in their name
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {existsSync,mkdtempSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {availableParallelism,tmpdir} from 'node:os';
import {extname,join,resolve,sep} from 'node:path';
import {build} from 'vite';
import {cases} from './cases.mjs';

const root=resolve(import.meta.dirname,'../..'),assets=join(root,'public'),recording=join(import.meta.dirname,'recording.json');
const args=process.argv.slice(2),record=args.includes('--record'),only=args.find(a=>!a.startsWith('--'));
const FRAMES=900,EVERY=10;
// Leaves room for whatever else the computer is doing.
const AT_ONCE=Math.max(2,Math.min(6,availableParallelism()-2));
const browser=[process.env.CHROME,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(path=>path&&existsSync(path));
if(!browser)throw new Error('No Chrome or Edge found. Set CHROME to its path.');
const temporary=mkdtempSync(join(tmpdir(),'play-check-')),site=join(temporary,'site');

await build({root,logLevel:'error',publicDir:false,
 build:{outDir:site,minify:false,rollupOptions:{input:{game:join(root,'index.html')}}},
 plugins:[{name:'play-check',enforce:'pre',transform(code,id){
  if(!/three[\\/]build[\\/]three\.(core|module)\.js/.test(id))return;
  // Names for new objects must not use up the game's random numbers.
  let next=code.replaceAll('Math.random() * 0xffffffff','(globalThis.__uuid=(globalThis.__uuid??0)+1)');
  if(id.includes('three.module.js')){
   next=next.replace('this.render = function ( scene, camera ) {','this.render = function ( scene, camera ) { if ( globalThis.__playCheckDraw?.( scene, camera ) === false ) return;');
   if(next===code)throw new Error('three.js changed: the play check cannot watch its scene.');
  }
  return next;
 }}]});

const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.wasm':'application/wasm'};
const driver=readFileSync(join(import.meta.dirname,'driver.js'),'utf8');
const wanted=cases.map((c,i)=>({...c,seed:101+i*13})).filter(c=>!only||c.name.toLowerCase().includes(only.toLowerCase())),results=[];
// The run that draws takes longest, so it goes first.
const waiting=[...wanted].sort((a,b)=>!!b.draw-!!a.draw);
/** One browser that plays runs until none are left. Starting a browser is slow, so it keeps its window. */
function worker(number){
 return new Promise(done=>{
  let current,child,timer;
  const address=()=>`/?map=${current.map}&run=${encodeURIComponent(current.name)}`;
  const stop=()=>{clearTimeout(timer);child?.kill();server.close();server.closeAllConnections();done();};
  /** Move on to the next run. Says where it is, or nothing at the end. */
  const next=()=>{
   clearTimeout(timer);
   current=waiting.shift();
   if(!current)return '';
   timer=setTimeout(()=>{results.push({name:current.name,errors:['No answer within 90 seconds.']});stop();},90000);
   return address();
  };
  const server=createServer((request,response)=>{
   const path=decodeURIComponent(new URL(request.url,'http://localhost').pathname);
   if(path==='/play-check-result'){
    let body='';request.on('data',part=>body+=part);
    request.on('end',()=>{
     results.push({name:current.name,...JSON.parse(body)});
     if(process.env.VERBOSE)console.log(`  ${((Date.now()-started)/1000).toFixed(1)}s`,number,current.name,results.at(-1).loading,results.at(-1).seconds);
     const onward=next();
     response.end(onward,()=>{if(!onward)stop();});
    });
    return;
   }
   const level=path.match(/^\/world\/(\d+)\.json$/);
   if(level){
    response.setHeader('Content-Type','application/json');response.setHeader('Cache-Control','no-store');
    return response.end(JSON.stringify(current.levels[level[1]]));
   }
   const file=[site,assets].map(folder=>join(folder,path==='/'?'index.html':path)).find(f=>[site,assets].some(folder=>f.startsWith(folder+sep))&&existsSync(f)&&statSync(f).isFile());
   if(!file){response.statusCode=404;return response.end();}
   response.setHeader('Content-Type',types[extname(file)]??'application/octet-stream');
   response.setHeader('Cache-Control',path==='/'?'no-store':'max-age=3600');
   if(path!=='/')return response.end(readFileSync(file));
   const {seed,pad,launch,shoulder,draw}=current;
   response.end(readFileSync(file,'utf8').replace('<head>',()=>`<head><script data-run='${JSON.stringify({frames:FRAMES,every:EVERY,seed,pad,launch,shoulder,draw})}'>${driver}</script>`));
  });
  server.listen(0,'127.0.0.1',()=>{
   const first=next();
   if(!first)return stop();
   child=spawn(browser,['--headless=new','--no-first-run','--no-default-browser-check','--disable-extensions','--mute-audio','--hide-scrollbars','--force-device-scale-factor=1','--window-size=1280,720',
    '--disable-background-timer-throttling','--disable-renderer-backgrounding','--user-data-dir='+join(temporary,'browser-'+number),`http://127.0.0.1:${server.address().port}${first}`],{stdio:'ignore'});
   child.on('error',error=>{results.push({name:current.name,errors:[String(error)]});stop();});
  });
 });
}
const started=Date.now();
if(process.env.VERBOSE)console.log('built');
await Promise.all(Array.from({length:Math.min(AT_ONCE,wanted.length)},(_,i)=>worker(i)));
try{rmSync(temporary,{recursive:true,force:true,maxRetries:8,retryDelay:250});}catch{/* the browser can hold on to its files for a moment */}

const saved=existsSync(recording)?JSON.parse(readFileSync(recording,'utf8')):{};
let bad=0;
for(const {name} of wanted){
 const result=results.find(r=>r.name===name)??{errors:['It was not played.']},before=saved[name];
 let verdict='same';
 if(result.errors?.length)verdict='ERROR: '+result.errors.slice(0,3).join(' | ');
 else if(!record&&!before)verdict='NOT RECORDED YET';
 else if(!record){
  const at=result.samples.findIndex((s,i)=>s!==before.samples[i]);
  if(at>=0||result.samples.length!==before.samples.length){
   const [now,then]=[result.samples[at]??'',before.samples[at]??''].map(s=>s.split(' '));
   const parts=['things on screen','number of things','camera','text and bars'].filter((_,i)=>now[i]!==then[i]);
   verdict=`DIFFERENT from frame ${(at+1)*EVERY}: ${parts.join(', ')}`+(result.size!==before.size?` (window ${before.size} -> ${result.size})`:'');
  }
 }
 if(verdict!=='same')bad++;
 else if(record)verdict='recorded';
 console.log(name.padEnd(34),verdict.padEnd(10),`${result.seconds??'?'}s`,process.env.VERBOSE?(result.messages??[]).join(' / '):'');
}
if(record&&!bad){
 for(const {name,size,samples} of results)saved[name]={size,samples};
 const names=new Set(cases.map(c=>c.name));
 writeFileSync(recording,JSON.stringify(Object.fromEntries(Object.entries(saved).filter(([name])=>names.has(name)).sort()),null,1)+'\n');
}
console.log(bad?`${bad} of ${wanted.length} runs need a look.`:`All ${wanted.length} runs ${record?'recorded':'match the recording'}, in ${Math.round((Date.now()-started)/1000)}s.`);
process.exitCode=bad?1:0;
