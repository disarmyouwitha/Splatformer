// Runs before the game in the play check. It owns the clock, the randomness and the controls,
// and fingerprints what is on screen. It knows nothing of the game's code, only its page and its 3D scene.
(()=>{
 const {frames,every,seed,pad:usesPad,launch,shoulder,draw}=JSON.parse(document.currentScript.dataset.run);
 const generator=start=>()=>{start=start+0x6D2B79F5|0;let t=Math.imul(start^start>>>15,1|start);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
 localStorage.clear();
 let clock=1000,queue=[],scene=null,camera=null;
 performance.now=()=>clock;
 window.requestAnimationFrame=callback=>queue.push(callback);
 Math.random=generator(seed);
 const errors=[];
 addEventListener('error',e=>errors.push(e.message||'A file failed to load: '+(e.target?.src??'')));
 addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
 HTMLMediaElement.prototype.play=()=>Promise.resolve();
 const gamepad={id:'Play check pad',index:0,connected:true,mapping:'standard',timestamp:0,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0}))};
 navigator.getGamepads=()=>usesPad?[gamepad]:[];
 // A shader that no longer compiles is only logged.
 const log=console.error;console.error=(...parts)=>{errors.push(parts.map(String).join(' ').slice(0,300));log(...parts);};
 // The build asks here before each draw. Drawing is slow and nothing compares pixels,
 // so only a few frames of one run are drawn, to catch shaders that no longer work.
 let drawing=false;
 window.__playCheckDraw=(s,c)=>{
  if(s.isScene&&s.children.length>5){scene=s;camera=c;}
  if(!drawing){s.updateMatrixWorld();if(!c.parent)c.updateMatrixWorld();}
  return drawing;
 };

 const el=id=>document.getElementById(id);
 const key=(type,code)=>document.body.dispatchEvent(new KeyboardEvent(type,{code,key:code,bubbles:true,cancelable:true}));
 const held=new Set();
 const hold=(code,on)=>{if(on===held.has(code))return;on?held.add(code):held.delete(code);key(on?'keydown':'keyup',code);};
 const canvas=()=>document.querySelector('#game canvas');
 const mouse=(type,x,y,buttons,button=0)=>canvas().dispatchEvent(new MouseEvent(type,{clientX:x,clientY:y,buttons,button,bubbles:true,cancelable:true}));
 const choose=(id,pick)=>{const s=el(id);if(!s||!s.options.length)return;s.selectedIndex=Math.floor(pick*s.options.length);s.dispatchEvent(new Event('change',{bubbles:true}));};

 const rnd=generator(seed*7+1);
 let left=0,direction=1,buttons=0;
 function controls(frame){
  if(shoulder&&frame===5)el('square-shoulder')?.click();
  // Hold swim on the exit pad until the runner is off to the next level.
  if(launch&&frame<330){hold('ShiftLeft',frame>30);return;}
  if(left--<=0){
   left=12+Math.floor(rnd()*34);
   if(rnd()<.22)direction*=-1;
   const move=rnd()<.86?direction:0,swim=rnd()<.42,jump=rnd()<.45,up=rnd()<.4,fire=!swim&&rnd()<.7,bomb=rnd()<.14;
   const angle=rnd()*6.283;
   if(usesPad){
    const press=(i,on)=>{gamepad.buttons[i]={pressed:on,touched:on,value:on?1:0};};
    gamepad.axes=[move*.95,up?-.9:0,rnd()<.6?Math.cos(angle):0,rnd()<.6?Math.sin(angle):0];
    press(0,jump);press(6,swim);press(7,fire);press(5,bomb);press(4,rnd()<.05);
    press(2,rnd()<.06);press(1,rnd()<.06);press(3,rnd()<.04);press(12,rnd()<.15);press(13,rnd()<.15);
    gamepad.timestamp=clock;
   }else{
    hold('KeyD',move>0);hold('KeyA',move<0);hold('KeyW',up);hold('KeyS',!up&&rnd()<.08);
    hold('ShiftLeft',swim);hold('Space',jump);hold('KeyE',bomb);
    const x=innerWidth/2+Math.cos(angle)*innerWidth*.3,y=innerHeight/2+Math.sin(angle)*innerHeight*.25;
    mouse('mousemove',x,y,buttons);
    const next=fire?1:0;
    if(next!==buttons){buttons=next;mouse(next?'mousedown':'mouseup',x,y,next);}
    if(rnd()<.10)key('keydown',rnd()<.5?'KeyQ':'KeyF');
   }
  }
  // Now and then: another view, look, ink, weapon, or a short pause.
  if(frame%170===169)el(['square-top','square-angle','square-side'][Math.floor(rnd()*3)])?.click();
  if(frame%170===30)el('square-side')?.click();
  if(frame%410===200)choose('inkFinish',rnd());
  if(frame%410===300)choose('gameLook',rnd());
  if(frame%530===400)choose('gameWeapon',rnd());
  if(frame%610===590)el('pause')?.click();
  if(frame%610===600||el('overlay')&&!el('overlay').hidden&&frame%610<590)el('start')?.click();
 }

 const bits=new Float32Array(1),raw=new Int32Array(bits.buffer);
 const mix=(h,n)=>{h=Math.imul(h^n,0x5bd1e995);return h^h>>>15;};
 // A tenth of a millimetre: far below anything visible, far above rounding noise.
 const number=(h,n)=>mix(h,Math.round(n*1e4)|0);
 const text=(h,s)=>{for(let i=0;i<s.length;i++)h=mix(h,s.charCodeAt(i));return h;};
 const hex=h=>(h>>>0).toString(16).padStart(8,'0');
 function drawn(){
  // Sums do not depend on the order things were added to the scene.
  let sum=0,count=0;
  scene.traverseVisible(o=>{
   let h=17;count++;
   for(const n of o.matrixWorld.elements)h=number(h,n);
   const g=o.geometry,p=g?.attributes?.position;
   if(p){
    const range=Math.min(g.drawRange.count,g.index?.count??p.count);
    h=mix(h,range);
    const step=Math.max(1,Math.floor(p.array.length/60));
    for(let i=0;i<p.array.length;i+=step)h=number(h,p.array[i]);
   }
   if(o.isInstancedMesh){h=mix(h,o.count);for(let i=0;i<o.count*16;i+=5)h=number(h,o.instanceMatrix.array[i]);}
   for(const m of [o.material].flat()){
    if(!m)continue;
    if(m.color)h=number(number(number(h,m.color.r),m.color.g),m.color.b);
    h=number(h,m.opacity??1);
    const u=m.uniforms;
    if(u)for(const name of ['ink','finish','inkFinish','count','muzzleAmount']){const v=u[name]?.value;if(typeof v==='number')h=number(h,v);else if(v?.isColor)h=number(number(number(h,v.r),v.g),v.b);}
   }
   sum=sum+h|0;
  });
  return [hex(sum),count];
 }
 function page(){
  let h=5;
  for(const node of document.querySelectorAll('#game *')){
   if(node.closest('#padstatus'))continue;
   for(const child of node.childNodes)if(child.nodeType===3)h=text(h,child.data.trim());
   if(node.hidden)h=mix(h,1);
   if(node.style?.width)h=text(h,node.style.width);
   if(node.style?.backgroundColor)h=text(h,node.style.backgroundColor);
   if('value' in node&&typeof node.value==='string')h=text(h,node.value);
  }
  return hex(h);
 }
 const real=window.setTimeout.bind(window),wait=ms=>new Promise(r=>real(r,ms));
 // Time stands still while a model or picture loads, so it always arrives on the same frame.
 let loads=0,pending=0,settled=0;
 const track=promise=>{loads++;pending++;const end=()=>{pending--;};promise.then(end,end);return promise;};
 const fetchFile=window.fetch.bind(window),bitmap=window.createImageBitmap.bind(window);
 window.fetch=(...parts)=>track(fetchFile(...parts).then(async response=>
  new Response(await response.arrayBuffer(),{status:response.status,statusText:response.statusText,headers:response.headers})));
 window.createImageBitmap=(...parts)=>track(bitmap(...parts));
 const source=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
 Object.defineProperty(HTMLImageElement.prototype,'src',{...source,set(value){
  track(new Promise(done=>{this.addEventListener('load',done,{once:true});this.addEventListener('error',done,{once:true});}));
  source.set.call(this,value);
 }});
 async function settle(){
  while(settled!==loads||pending){settled=loads;while(pending)await wait(2);await wait(12);}
 }
 const report=async result=>{
  const next=await (await fetchFile('/play-check-result',{method:'POST',body:JSON.stringify(result)})).text();
  if(next)location.href=next;
 };
 const opened=Date.now();
 async function run(){
  for(let i=0;i<600&&(!el('start')||el('start').disabled||!queue.length);i++)await wait(50);
  if(!el('start')||el('start').disabled)return report({errors:['The game never became ready.',...errors]});
  await wait(100);await settle();
  Math.random=generator(seed);const loading=(Date.now()-opened)/1000;
  const samples=[],seen=new Set(),started=Date.now();
  el('start').click();
  for(let frame=0;frame<frames;frame++){
   clock+=1000/60;drawing=!!draw&&frame%100===99;
   controls(frame);
   const due=queue;queue=[];
   for(const callback of due)callback(clock);
   if(!queue.length){errors.push('The game loop stopped at frame '+frame);break;}
   const toast=el('toast')?.textContent;if(toast)seen.add(toast);
   if(frame%every===every-1){
    const [hash,count]=drawn();
    let view=3;for(const n of [...camera.matrixWorld.elements,...camera.projectionMatrix.elements])view=number(view,n);
    samples.push([hash,count,hex(view),page()].join(' '));
   }
   if(settled!==loads)await settle();else if(frame%60===59)await wait(0);
  }
  report({size:innerWidth+'x'+innerHeight,samples,messages:[...seen],errors,loading,seconds:(Date.now()-started)/1000});
 }
 addEventListener('load',()=>run().catch(e=>report({errors:[String(e?.stack??e),...errors]})));
})();
