declare const __CHARACTER_VERSIONS__:Record<string,string>;

export function fetchCharacterAsset(path:string){
 const version=typeof __CHARACTER_VERSIONS__==='undefined'?undefined:__CHARACTER_VERSIONS__[path];
 // Development and direct Node imports use the original, unversioned path.
 return version?fetch(path+'?v='+version,{cache:'force-cache'}):fetch(path);
}
