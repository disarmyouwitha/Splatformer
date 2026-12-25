import {fetchCharacterAsset} from './character-assets.ts';
import * as T from 'three';

const directory='/characters/inkling/motion/';
type Track=[string,'position'|'quaternion',number[],number[]];
export async function workshopNames():Promise<string[]>{
 const response=await fetchCharacterAsset(directory+'index.json');
 if(!response.ok)throw new Error('Workshop list unavailable');
 return response.json();
}

export async function loadWorkshopClip(name:string){
 const response=await fetchCharacterAsset(directory+encodeURIComponent(name)+'.clip');
 if(!response.ok||!response.body)throw new Error('Cannot load '+name);
 const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
 const [duration,tracks]:[number,Track[]]=await new Response(stream).json();
 return new T.AnimationClip(name,duration,tracks.map(([bone,property,ticks,values])=>{
  const times=ticks.map(tick=>tick/10000);
  const key=bone+'.'+property;
  return property==='quaternion'
   ?new T.QuaternionKeyframeTrack(key,times,values)
   :new T.VectorKeyframeTrack(key,times,values);
 }));
}
