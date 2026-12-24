// Run against the Vite development server, then pass the output to pack-cuttle.py.
// Usage: node scripts/bake-cuttle.mjs OUTPUT_DIR [VITE_URL]
// The browser driver can be supplied by setting CUTTLE_PLAYWRIGHT to its module path.
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const [output,base='http://localhost:5184']=process.argv.slice(2);
if(!output)throw new Error('Supply an output directory.');
const {chromium}=await import(process.env.CUTTLE_PLAYWRIGHT??'playwright');
const browser=await chromium.launch({
 executablePath:process.env.CUTTLE_CHROMIUM,
 args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
});
try{
 const page=await browser.newPage();
 page.on('pageerror',error=>console.error(error));
 await page.route('**/cuttle-bake',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Cuttle sprite bake</title>'}));
 await page.goto(base+'/cuttle-bake');
 const frames=await page.evaluate(async()=>{
  const modulePath='/src/cuttle-live.ts';
  const source=await (await fetch(modulePath)).text();
  const threePath=source.match(/import \* as T from "([^"]+)"/)[1];
  const [T,{fetchLiveCuttle}]=await Promise.all([import(threePath),import(modulePath)]);
  const rig=await fetchLiveCuttle();
  const scene=new T.Scene();
  scene.add(rig.group,rig.fluidGroup,rig.morphGroup);
  const view=2.24;
  const camera=new T.OrthographicCamera(-view/2,view/2,view/2,-view/2,.1,10);
  camera.position.set(0,.76,6.62);
  camera.lookAt(0,.76,1.62);
  camera.updateMatrixWorld();
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(224,224);
  const dt=1/120;
  const neutral={dt,vx:0,vy:0,grounded:true,facing:1,aimX:1,aimY:0,aiming:false,shooting:false};
  const results=[];
  function capture(row,index,muzzle=false){
   renderer.render(scene,camera);
   const spins=row==='roll'||row==='launch';
   const point=muzzle?rig.muzzle(1):null;
   const pivot=[.5,.5+(.76-(spins?.40:0))/view];
   results.push({
    name:row+'-'+index,
    png:renderer.domElement.toDataURL().split(',')[1],
    meta:{view,pivot,muzzle:point?[.5+point.x/view,.5+(.76-point.y)/view]:null}
   });
  }
  function hide(){
   rig.group.visible=rig.fluidGroup.visible=rig.morphGroup.visible=false;
  }
  for(let i=0;i<10;i++){
   for(let j=0;j<16;j++)rig.show({row:'idle',index:0},neutral);
   capture('idle',i,true);
  }
  for(const [name,speed,shooting] of [['walk',2.5,false],['run',6.4,false],['walkshoot',2.5,true],['runshoot',6.4,true]]){
   const row=shooting?'walkshoot':'walk';
   const cycle=1/(1.65+(3.7-1.65)*speed/9);
   for(let j=0;j<40;j++)rig.show({row,index:0},{...neutral,vx:speed,shooting});
   for(let i=0;i<8;i++){
    const input={...neutral,dt:cycle/8,vx:speed,shooting,recoil:shooting?Math.max(0,Math.cos(i*Math.PI/2)):0};
    rig.show({row,index:i},input);
    capture(name,i,true);
   }
  }
  for(let i=0;i<5;i++){
   const input={...neutral,shooting:true,recoil:1-i/4};
   for(let j=0;j<8;j++)rig.show({row:'shoot',index:i},input);
   capture('shoot',i,true);
  }
  let step=0;
  for(const [index,last] of [0,6,15,25,39,54].entries()){
   for(;step<=last;step++)rig.show({row:'jump',index},{...neutral,grounded:false,vy:10.1-step*22*dt});
   capture('jump',index,true);
  }
  for(let i=0;i<2;i++){
   for(let j=0;j<22;j++)rig.show({row:'fall',index:i},{...neutral,grounded:false,vy:i===0?-8:-11,landingDistance:i===0?2:.12});
   capture('fall',i,true);
  }
  for(const [i,ticks] of [8,8,9].entries()){
   for(let j=0;j<ticks;j++)rig.show({row:'land',index:i},neutral);
   capture('land',i,true);
  }
  for(let i=0;i<6;i++){
   for(let j=0;j<8;j++)rig.show({row:'bomb',index:i},neutral);
   capture('bomb',i);
  }
  for(let i=0;i<4;i++){
   hide();
   for(let j=0;j<8;j++)rig.showMorph(neutral,(i+.45)/4,true);
   capture('morph',i);
  }
  hide();
  for(let i=0;i<4;i++){
   for(let j=0;j<6;j++)rig.showSquid({...neutral,vx:6},null,0);
   capture('swim',i);
  }
  for(const row of ['roll','launch']){
   for(let i=0;i<8;i++){
    rig.showSquid({...neutral,vx:8},i*.8/8,Math.PI/2,row==='launch');
    capture(row,i);
   }
  }
  rig.dispose();
  renderer.dispose();
  return results;
 });
 await mkdir(output,{recursive:true});
 const metadata={};
 for(const {name,png,meta} of frames){
  await writeFile(join(output,'mtoon-'+name+'.png'),Buffer.from(png,'base64'));
  metadata[name]=meta;
 }
 await writeFile(join(output,'mtoon-projection.json'),JSON.stringify(metadata));
 console.log('Baked '+frames.length+' live rig frames.');
}finally{await browser.close();}
