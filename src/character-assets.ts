declare const __CHARACTER_VERSIONS__:Record<string,string>;

export async function fetchCharacterAsset(path:string){
 const version=typeof __CHARACTER_VERSIONS__==='undefined'?undefined:__CHARACTER_VERSIONS__[path];
 // Development and direct Node imports use the original, unversioned path.
 if(!version)return fetch(path);
 // Retire the dedicated cache used by the former 21 MiB character model.
 if(path==='/characters/inkling/Inkling-Weapons.glb'&&typeof caches!=='undefined'){
  void caches.delete('splatformer-pose-rig').catch(()=>{});
 }
 const url=path+'?v='+version;
 return fetch(url,{cache:'force-cache'});
}
