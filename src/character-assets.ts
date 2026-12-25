declare const __CHARACTER_VERSIONS__:Record<string,string>;

export async function fetchCharacterAsset(path:string){
 const version=typeof __CHARACTER_VERSIONS__==='undefined'?undefined:__CHARACTER_VERSIONS__[path];
 // Development and direct Node imports use the original, unversioned path.
 if(!version)return fetch(path);
 const url=path+'?v='+version;
 const request=()=>fetch(url,{cache:'force-cache'});
 // Chromium can skip large GLBs in its HTTP cache. Keep the shared pose
 // rig in Cache Storage, with only the current version on this device.
 if(path!=='/characters/cuttle/cuttle.glb'||typeof caches==='undefined')return request();
 let cache:Cache;
 try{
  cache=await caches.open('splatformer-pose-rig');
  const saved=await cache.match(url);
  if(saved)return saved;
 }catch{return request();}
 const response=await request();
 if(response.ok){
  try{
   await cache.put(url,response.clone());
   for(const old of await cache.keys()){
    if(old.url!==new URL(url,location.href).href)await cache.delete(old);
   }
  }catch{
   // Storage may be unavailable or full. The network response is still usable.
  }
 }
 return response;
}
