import * as T from 'three';
import {MToonMaterial} from '@pixiv/three-vrm-materials-mtoon';
import {FlatColors} from './flat-colors.ts';
import {defaultCuttleLook,flatPreset,modelDitherPreset,renderLooks} from './render-looks.ts';

export const keyDirection=new T.Vector3(.24,.70,.62).normalize();
export const shadeColor=new T.Color(.52,.40,.56);
export const bandLight=`
 uniform vec3 cuttleKey;
 uniform vec3 cuttleShade;
 uniform vec4 cuttleEffects;
 uniform vec3 cuttleAccent;
`;
export const inklingDither=`
 if(inklingDitherStrength>0.){
  vec2 pattern=mod(floor(gl_FragCoord.xy/2.),4.);
  float threshold=fract(dot(mod(pattern,2.),vec2(.50,.75))+dot(floor(pattern/2.),vec2(.125,.1875)))-.5;
  vec3 rgb=sRGBTransferOETF(vec4(clamp(col,0.,1.),1.)).rgb;
  rgb=clamp(floor(rgb*7.+.5+threshold*inklingDitherStrength)/7.,0.,1.);
  col=sRGBTransferEOTF(vec4(rgb,1.)).rgb;
 }
`;
export const bandColor=`
  float band = clamp((dot(normal, cuttleKey) + 0.115) / 0.20, 0.0, 1.0);
  col = diffuseColor.rgb * mix(cuttleShade, vec3(1.0), band);
  float cuttleRim = smoothstep(.49,.94,1.-abs(normal.z))*smoothstep(-.50,.66,dot(normal,normalize(vec3(-.72,.60,-.16))));
  float gloss = smoothstep(.88,.973,dot(normal,normalize(vec3(-.38,.49,1.))));
  float underside = max(0.,dot(normal,normalize(vec3(-.45,-.82,.32))));
  float ink = smoothstep(.09,.26,diffuseColor.r-diffuseColor.g)*smoothstep(.08,.29,diffuseColor.r-diffuseColor.b);
  col += cuttleRim*cuttleEffects.x*vec3(.78,.35,.25);
  col += gloss*cuttleEffects.y*mix(.20,.63,ink);
  col += underside*cuttleEffects.z*vec3(.45,.05,.15);
  col += (ink*.75+cuttleRim*.64)*cuttleEffects.w*cuttleAccent;
`;

export function monochromeMode(preset?:number){
 const look=renderLooks[preset??-1];
 return look&&'monochrome' in look?look.monochrome:0;
}
export const monochromeFinish=`
 if(modelMonochrome>0.){
  float gray=dot(clamp(col,0.,1.),vec3(.2126,.7152,.0722));
  if(modelMonochrome>1.5){
   float shade=smoothstep(.12,.69,gray);
   float stroke=1.-smoothstep(.18,.34,fract((gl_FragCoord.x+gl_FragCoord.y)*.155));
   float hatch=stroke*(1.-smoothstep(.34,.68,shade));
   float ink=smoothstep(.045,.24,shade)*mix(.83,1.,shade);
   gray=mix(.006,max(.12,ink-hatch*.52),smoothstep(.025,.19,shade));
  }
  col=vec3(gray);
 }
`;

type ModelLookSettings=typeof defaultCuttleLook&{
 preset?:number;dither?:number;rim?:number;gloss?:number;bounce?:number;
};

// Attach to foreground meshes individually. The scene background and HUD
// never enter the ordered dither shader.
export class ModelLook{
 private readonly key={value:keyDirection.clone()};
 private readonly shade={value:shadeColor.clone()};
 private readonly effects={value:new T.Vector4()};
 readonly dither={value:0};
 readonly monochrome={value:0};
 private readonly outlineTint={value:new T.Color('#442638')};
 private readonly width={value:defaultCuttleLook.outline*.67};
 private readonly surfaces=new WeakSet<T.Mesh>();
 private readonly materials=new WeakMap<T.Material,T.Material>();
 private readonly outlines=new WeakMap<T.Material,T.Material>();
 private readonly opaqueOutline=this.outline();
 private readonly noOutline=new T.MeshBasicMaterial({visible:false});
 private readonly flat=new FlatColors();
 private wireframe=false;

 setLook(look:ModelLookSettings,wireframe=false){
  this.key.value.copy(keyDirection).applyAxisAngle(new T.Vector3(0,1,0),T.MathUtils.degToRad(look.keyAngle));
  this.shade.value.setRGB(1,1,1).lerp(shadeColor,look.shade);
  this.effects.value.set(look.rim??0,look.gloss??0,look.bounce??0,0);
  this.monochrome.value=monochromeMode(look.preset);
  this.outlineTint.value.set(this.monochrome.value?'#141414':'#442638');
  this.dither.value=modelDitherPreset(look.preset)?look.dither??0:0;
  this.width.value=wireframe?0:look.outline*.67;
  this.wireframe=wireframe;
  this.flat.set(flatPreset(look.preset));
 }

 private surface(source:T.Material){
  const existing=this.materials.get(source);
  if(existing)return existing;
  if(!(source instanceof T.MeshBasicMaterial||source instanceof T.MeshStandardMaterial))return source;
  const material=source instanceof T.MeshStandardMaterial?source.clone():new T.MeshStandardMaterial({
   name:source.name,color:source.color.clone(),map:source.map,side:source.side,alphaTest:source.alphaTest,
   opacity:source.opacity,transparent:source.transparent,depthWrite:source.depthWrite,vertexColors:source.vertexColors
  });
  material.toneMapped=false;
  material.customProgramCacheKey=()=> 'shared-model-look-v1';
  material.onBeforeRender=()=>{material.wireframe=this.wireframe;};
  material.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,{
    cuttleKey:this.key,cuttleShade:this.shade,cuttleEffects:this.effects,cuttleAccent:{value:new T.Color(0)},
    inklingDitherStrength:this.dither,modelMonochrome:this.monochrome
   });
   shader.fragmentShader=bandLight+'uniform float inklingDitherStrength;\nuniform float modelMonochrome;\n'+shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `vec3 col;
     ${bandColor}
     col+=totalEmissiveRadiance;
     ${inklingDither}
     ${monochromeFinish}
     outgoingLight=col;
     #include <opaque_fragment>`
   );
  };
  this.materials.set(source,material);
  this.flat.add(material);
  return material;
 }

 private outline(source?:T.MeshStandardMaterial){
  const material=new MToonMaterial({
   ...(source?.map&&{map:source.map}),alphaTest:source?.alphaTest??0,
   side:T.BackSide,isOutline:true,outlineWidthMode:'worldCoordinates',
   outlineColorFactor:new T.Color('#442638'),outlineLightingMixFactor:0,toneMapped:false
  });
  material.uniforms.outlineWidthFactor=this.width;
  Object.assign(material.uniforms,{modelOutlineWidth:this.width,outlineColorFactor:this.outlineTint});
  material.fragmentShader='uniform float modelOutlineWidth;\n'+material.fragmentShader.replace(
   'void main() {','void main() { if(modelOutlineWidth<=0.) discard;'
  );
  return material;
 }
 private outlineFor(surface:T.Material){
  if(!(surface instanceof T.MeshStandardMaterial)||(surface.transparent&&!surface.alphaTest))return this.noOutline;
  if(!surface.alphaTest)return this.opaqueOutline;
  let outline=this.outlines.get(surface);
  if(!outline){outline=this.outline(surface);this.outlines.set(surface,outline);}
  return outline;
 }

 attach(root:T.Object3D){
  const meshes:T.Mesh[]=[];
  root.traverse(node=>{
   if(node instanceof T.Mesh&&!this.surfaces.has(node))meshes.push(node);
  });
  for(const mesh of meshes){
   this.surfaces.add(mesh);
   const materials=Array.isArray(mesh.material)?mesh.material.map(m=>this.surface(m)):this.surface(mesh.material);
   mesh.material=materials;
   const outlines=Array.isArray(materials)?materials.map(m=>this.outlineFor(m)):this.outlineFor(materials);
   if(outlines===this.noOutline)continue;
   const shell=mesh instanceof T.SkinnedMesh?new T.SkinnedMesh(mesh.geometry,outlines):new T.Mesh(mesh.geometry,outlines);
   if(shell instanceof T.SkinnedMesh&&mesh instanceof T.SkinnedMesh){
    shell.bindMode=mesh.bindMode;
    shell.bind(mesh.skeleton,mesh.bindMatrix);
   }
   shell.morphTargetInfluences=mesh.morphTargetInfluences;
   shell.morphTargetDictionary=mesh.morphTargetDictionary;
   this.surfaces.add(shell);
   shell.frustumCulled=false;
   shell.name='Model look outline';
   mesh.add(shell);
  }
 }
}
