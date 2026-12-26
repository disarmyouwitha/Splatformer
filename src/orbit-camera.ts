import type {Camera} from 'three';

export function placeOrbitCamera(camera:Camera,x:number,y:number,radius:number,orbit:number,tilt:number,z=0){
 const horizontal=radius*Math.cos(tilt);
 const sinOrbit=Math.sin(orbit),cosOrbit=Math.cos(orbit),sinTilt=Math.sin(tilt);
 camera.position.set(x+horizontal*sinOrbit,y+radius*sinTilt,z+horizontal*cosOrbit);
 // Use the tangent to the tilt circle so the view stays continuous at the poles.
 camera.up.set(-sinOrbit*sinTilt,Math.cos(tilt),-cosOrbit*sinTilt);
 camera.lookAt(x,y,z);
 camera.updateMatrixWorld();
}
