import * as T from 'three';
export const basic=(c:number)=>new T.MeshBasicMaterial({color:c});
export function texture(canvas:HTMLCanvasElement){
 const t=new T.CanvasTexture(canvas);
 t.colorSpace=T.SRGBColorSpace;
 t.anisotropy=4;
 return t;
}
