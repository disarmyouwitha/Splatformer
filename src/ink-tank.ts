import * as T from 'three';

// The supplied reservoir has an Empty morph with a fixed bottom edge.
export function setTankLevel(root:T.Object3D,percent:number){
 const ink=root.getObjectByName('Ink_Back_low__M_Ink');
 if(!(ink instanceof T.Mesh)||!ink.morphTargetInfluences)return;
 ink.morphTargetInfluences[0]=1-T.MathUtils.clamp(percent/100,0,1);
 ink.visible=percent>0;
}

/** Color a separate tank's ink, or give it back its own. */
export function tintTank(root:T.Object3D,color?:string){
 const ink=root.getObjectByName('Ink_Back_low__M_Ink');
 if(!(ink instanceof T.Mesh)||!(ink.material instanceof T.MeshStandardMaterial))return;
 const own=ink.userData.ownColor??=ink.material.color.clone();
 ink.material.color.set(color??own);
}
