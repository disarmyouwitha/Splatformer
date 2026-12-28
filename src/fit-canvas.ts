import type {WebGLRenderer} from 'three';

/** Match the drawing size to the size the page gives the canvas. */
export function fitCanvas(renderer:WebGLRenderer){
 const canvas=renderer.domElement,ratio=renderer.getPixelRatio(),{clientWidth:width,clientHeight:height}=canvas;
 if(canvas.width!==Math.floor(width*ratio)||canvas.height!==Math.floor(height*ratio))renderer.setSize(width,height,false);
}
