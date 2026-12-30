import * as T from 'three';
import {DEFAULT_PHYSICS} from './physics-tuning.ts';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MToonMaterial} from '@pixiv/three-vrm-materials-mtoon';
import {characterInk,type InkPalette} from './ink-palette.ts';
import type {RunnerPaint} from './runner-colors.ts';
import {fetchCharacterAsset} from './character-assets.ts';
import {InklingTransform} from './inkling-transform.ts';
import {CuttleMorph} from './cuttle-morph.ts';
import type {CuttleWeapon} from './cuttle-weapons.ts';
import {setTankLevel} from './ink-tank.ts';
import {SplatBombModel,loadSplatBomb} from './splat-bomb-model.ts';
import {defaultCuttleLook,modelDitherPreset} from './render-looks.ts';
import {ModelLook,bandLight,bandColor,inklingDither,keyDirection,shadeColor,monochromeMode,monochromeFinish} from './model-look.ts';
import type {InklingFrame} from './inkling-motion.ts';

export type CuttleFrame=InklingFrame|{row:'bomb';index:number};
import {loadWorkshopClip} from './inkling-workshop.ts';
import {NativeInklingMotion,loadNativePoses,poseRanges as ranges} from './inkling-native.ts';
import {InklingRig} from './inkling-rig.ts';
import {squidJumpPose} from './squid-jump.ts';
import type {RigMotionInput} from './inkling-rig.ts';

type PoseRow=CuttleFrame['row'];
const isAirbornePose=(row:PoseRow|undefined)=>row==='jump'||row==='fall'||row==='land';


// The push-off is quick. The stretched poses last longer before the legs tuck.
const jumpBeats=[0,.105,.32,.53,.76,1];
function jumpIndex(progress:number){
 const next=jumpBeats.findIndex(time=>time>progress);
 if(next<0)return jumpBeats.length-1;
 return next-1+(progress-jumpBeats[next-1])/(jumpBeats[next]-jumpBeats[next-1]);
}

const squidAxis=new T.Vector3(0,1,0),screenNormal=new T.Vector3(0,0,1),squidWave=new T.Vector3(1,0,0);
// The mounted squid points along +Y. Align it to world +X before rolling
// around its length so the tilt slider never steers it across the platform.
const squidSwim=new T.Quaternion().setFromAxisAngle(screenNormal,-Math.PI/2);
const modelScale=1.09;
type CuttleLook=typeof defaultCuttleLook&{preset?:number;dither?:number;rim?:number;gloss?:number;bounce?:number;glow?:number};
const orangeAccent=new T.Color('#ff7122').multiplyScalar(.5);
const inklingWeaponColors:Record<string,T.Color>={
 'Sprayer coral enamel':new T.Color('#2454a2'),
 'Sprayer rose reservoir':new T.Color('#ff922e'),
 'Sprayer plum':new T.Color('#223764'),
 'Sprayer blackberry grip':new T.Color('#172644'),
 'Rifle rose cell':new T.Color('#ff922e')
};

// Which picked colour each surface of the Inkling takes. 'ink' repaints its bright
// texels, 'cloth' its plain ones, 'skin' all of them, and 'flat' has no texture.
type Dye={part:keyof RunnerPaint;kind:'ink'|'cloth'|'skin'|'flat';own?:string};
const dyes:Record<string,Dye>={
 'Orange tentacles':{part:'hair',kind:'ink'},'Orange brows':{part:'hair',kind:'flat'},
 'Amber eyes':{part:'eyes',kind:'ink'},'Tank ink':{part:'tank',kind:'flat'},
 'Orange ink':{part:'squid',kind:'ink'},Ink:{part:'squid',kind:'flat'},
 Body:{part:'skin',kind:'skin',own:'#e6a588'},Face:{part:'skin',kind:'skin',own:'#e6a588'},
  'Face.001':{part:'skin',kind:'skin',own:'#e6a588'},
 Shirt:{part:'shirt',kind:'cloth',own:'#c5bdb0'},Shorts:{part:'shorts',kind:'cloth',own:'#1c1c1c'},
 Sneaker:{part:'shoes',kind:'ink'},'Sneaker.001':{part:'shoes',kind:'ink'}
};
const dyeKinds={ink:1,cloth:2,skin:3,flat:0};
const dyeColor=`
 if(dyed>.5){
  vec3 own=diffuseColor.rgb;
  float most=max(own.r,max(own.g,own.b)),least=min(own.r,min(own.g,own.b));
  float vivid=smoothstep(.35,.60,(most-least)/max(.001,most));
  if(dyed<1.5)diffuseColor.rgb=mix(own,dye*(most*.85+own.g*.9),vivid);
  else diffuseColor.rgb=mix(own,own*dye/dyeOwn,dyed<2.5?1.-vivid:1.);
 }
`;
const softColor=`
  vec3 n=normalize(normal);
  vec3 light=normalize(cuttleKey);
  float diffuse=dot(n,light)*.5+.5;
  float falloff=mix(.59,1.08,diffuse);
  vec3 fill=mix(vec3(.83,.85,.94),vec3(1.04,1.,.96),diffuse);
  col=diffuseColor.rgb*mix(vec3(1.),fill*falloff,1.-cuttleShade.r);
  float shine=pow(max(0.,dot(n,normalize(light+vec3(0.,0.,1.)))),32.);
  float edge=pow(1.-abs(n.z),3.);
  col+=shine*(.055+.32*cuttleEffects.y);
  col+=edge*(.025+.3*cuttleEffects.x)*vec3(.85,.9,1.);
  col+=max(0.,-n.y)*cuttleEffects.z*vec3(.17,.05,.06);
  col+=(edge*.6+smoothstep(.03,.28,diffuseColor.r-diffuseColor.b)*.28)*cuttleEffects.w*cuttleAccent;
`;


type WeaponModel={
 mesh:T.Group; muzzle:T.Object3D; grips:{wrist:T.Object3D;palm:T.Object3D}[];
};
function weaponModel(mesh:T.Group,prefix=''):WeaponModel{
 const muzzle=mesh.getObjectByName(prefix+'GunMuzzle');
 const grips=['Support','Trigger'].map(name=>({
  wrist:mesh.getObjectByName(prefix+name+'Wrist')!,
  palm:mesh.getObjectByName(prefix+name+'Palm')!
 }));
 if(!muzzle||grips.some(({wrist,palm})=>!wrist||!palm))
  throw new Error('The ink weapon is missing its grip or muzzle joints.');
 return {mesh,muzzle,grips};
}

export class LiveCuttle{
 private readonly gun:T.Object3D;
 private readonly bomb:T.Object3D;
 private readonly heldBomb:SplatBombModel;
 private readonly accessoryLook=new ModelLook();
 private readonly materials=new Map<T.Material,MToonMaterial>();
 private readonly outlines=new Map<MToonMaterial,MToonMaterial>();
 private readonly outlineShells:T.Mesh[]=[];
 private readonly key={value:keyDirection.clone()};
 private readonly shade={value:shadeColor.clone()};
 private readonly dither={value:0};
 private readonly monochrome={value:0};
 private readonly effects={value:new T.Vector4()};
 private readonly accent={value:orangeAccent.clone()};
 private readonly coatInk={value:new T.Color(1,.19,.018)};
 private readonly dyed:{dye:Dye;material:MToonMaterial;original:T.Color;amount:{value:number};color:{value:T.Color}}[]=[];
 private colors?:{ink:InkPalette;parts:RunnerPaint};
 private readonly weapons:Record<CuttleWeapon,WeaponModel>;
 private weapon:CuttleWeapon='blaster';
 private presentationScale=1;
 private previewModels?:Record<CuttleWeapon,T.Object3D>;
 private readonly muzzlePoint=new T.Vector3();
 private readonly pitchRotation=new T.Quaternion();
 private poseBlendDuration=0;
 private bombWindup=0;
 private aimPitch=0;
 private preview:T.Object3D|undefined;
 private rowTime=0;
 private jumpSpeed=0;
 private landingBrace=0;
 private lastRow:PoseRow|undefined;
 readonly group=new T.Group();
 readonly fluidGroup=new T.Group();
 private transform?:InklingTransform;
 private readonly coat={value:0};
 private readonly morph=new CuttleMorph();
 readonly morphGroup=this.morph.group;
 private native?:NativeInklingMotion;
 private swimPhase=0;
 private ledgeBend=0;
 private ledgeVelocity=0;
 private readonly mantleJoints:{bone:T.Bone;rest:T.Quaternion}[]=[];
 private readonly tailPoint=new T.Vector3();
 private swimPitch=0;
 private tailBend=0;
 private readonly bendAxis=new T.Vector3();
 private readonly parentRotation=new T.Quaternion();
 private readonly spin=new T.Quaternion();
 private readonly model:T.Group;
 private inkling?:InklingRig;
 private inklingRun?:T.AnimationClip;
 private inklingDamageWalk?:T.AnimationClip;
 private readonly chargedEyes={value:0};
 private inklingLoad?:Promise<void>;
 constructor(model:T.Group,sprayer:T.Group){
  this.model=model;
  this.gun=model.getObjectByName('Ink_sprayer')??model.getObjectByName('Ink sprayer')!;
  this.bomb=model.getObjectByName('Held_bomb')??model.getObjectByName('Held bomb')!;
  if(!this.gun||!this.bomb)throw new Error('The weapon asset is missing its weapon rig.');
  const rifle=this.gun.getObjectByName('Ink_rifle') as T.Group|undefined;
  if(!rifle)throw new Error('The weapon asset is missing the ink rifle.');
  this.gun.clear();
  this.gun.add(rifle);
  this.gun.add(sprayer);
  this.weapons={blaster:weaponModel(sprayer),rifle:weaponModel(rifle,'Rifle')};
  this.setWeapon('blaster');

  const surfaces:T.Mesh[]=[];
  model.traverse(object=>{if(object instanceof T.Mesh)surfaces.push(object);});
  for(const surface of surfaces)this.styleSurface(surface);
  // Keep the animated attachment point. The handheld and flying bomb use
  // the same pyramid, at different scales.
  this.heldBomb=new SplatBombModel(undefined,this.accessoryLook);
  this.heldBomb.group.scale.setScalar(.35);
  this.heldBomb.group.rotation.y=.39;
  this.heldBomb.group.position.set(0,.015,.02);
  this.bomb.add(this.heldBomb.group);
  this.fluidGroup.position.z=1.62;
  this.fluidGroup.visible=false;
  this.setCharacterAngle(DEFAULT_PHYSICS.characterAngle);
  model.scale.setScalar(modelScale);
  this.group.position.z=1.62;
  this.group.add(model);this.group.visible=false;
  this.applyInkPalette();
 }
 private styleSurface(surface:T.Mesh,inkling=false){
   if(surface.material instanceof T.Material && surface.material.name==='Tank glass'){
    const glass=surface.material as T.MeshStandardMaterial;
    glass.transparent=true;
    glass.opacity=.12;
    glass.depthWrite=false;
    this.accessoryLook.attach(surface);
    return;
   }
   const convert=(source:T.Material)=>{
    const existing=this.materials.get(source);
    if(existing)return existing;
    if(!(source instanceof T.MeshStandardMaterial))throw new Error('Expected a glTF surface material.');
    const material=new MToonMaterial({
     color:source.color.clone(),
     ...(source.map&&{map:source.map}),side:source.side,alphaTest:source.alphaTest,
     transparent:source.transparent,toneMapped:false
    });
    material.name=source.name;
    // Keep the renderer's light uniforms bound for lit scenes. The final
    // color uses the same independent key and shadow band as the 2D bake.
    Object.assign(material.uniforms,
     {cuttleKey:this.key,cuttleShade:this.shade,cuttleEffects:this.effects,cuttleAccent:inkling?this.accent:{value:new T.Color(0)}});
    material.fragmentShader=bandLight
     +material.fragmentShader.replace('  #if defined( OUTLINE )\n    col',
     (surface.name.includes('__M_')?softColor:bandColor)+'  #if defined( OUTLINE )\n    col');
    if(source.name==='Squid eyes'){
     Object.assign(material.uniforms,{chargedEyes:this.chargedEyes});
     material.fragmentShader='uniform float chargedEyes;\n'+material.fragmentShader.replace(
      '  #if defined( OUTLINE )\n    col',
      '  col=mix(col,vec3(1.,.92,.45),chargedEyes);\n  #if defined( OUTLINE )\n    col'
     );
    }
    if(inkling){
     const dye=dyes[source.name];
     if(dye){
      const amount={value:0},color={value:new T.Color()};
      this.dyed.push({dye,material,original:material.color.clone(),amount,color});
      if(dye.kind!=='flat'){
       Object.assign(material.uniforms,{dyed:amount,dye:color,dyeOwn:{value:new T.Color(dye.own)}});
       material.fragmentShader='uniform float dyed;\nuniform vec3 dye,dyeOwn;\n'+material.fragmentShader.replace(
        '#include <color_fragment>','#include <color_fragment>\n'+dyeColor);
      }
     }
     Object.assign(material.uniforms,{inkCoat:this.coat,coatInk:this.coatInk});
     material.vertexShader='varying vec3 inkPosition;\n'+material.vertexShader.replace(
      '#include <project_vertex>','inkPosition=transformed;\n  #include <project_vertex>'
     );
     material.fragmentShader='varying vec3 inkPosition;\nuniform float inkCoat;\nuniform vec3 coatInk;\n'+material.fragmentShader.replace(
      '  #if defined( OUTLINE )\n    col',
      `  if(inkCoat>0.){
          float wave=sin(inkPosition.x*30.+inkPosition.y*14.)*.07;
          float wet=smoothstep(0.,.16,inkCoat*1.65-.22-inkPosition.y+wave);
          float gleam=pow(max(0.,dot(normalize(normal),normalize(vec3(-.22,.48,1.)))),24.);
          col=mix(col,coatInk*(.86+.3*normal.y)+gleam*.52,wet);
        }
        #if defined( OUTLINE )
    col`
     );
    }
    Object.assign(material.uniforms,{inklingDitherStrength:this.dither,modelMonochrome:this.monochrome});
    material.fragmentShader='uniform float inklingDitherStrength;\nuniform float modelMonochrome;\n'+material.fragmentShader.replace(
     '  #if defined( OUTLINE )\n    col',inklingDither+monochromeFinish+'  #if defined( OUTLINE )\n    col'
    );
    this.materials.set(source,material);
    return material;
   };
   const materials=Array.isArray(surface.material)?surface.material.map(convert):convert(surface.material);
   surface.material=materials;
   surface.frustumCulled=false;
   if(surface.name.includes('Ink_Back'))return;
   // The eye details and finger-sized hardware get their edges from the mesh itself.
   if(/Eye|Cooling_rib|Trigger|Inset_bore|sight_strip/i.test(surface.name))return;
   const outlineFor=(material:MToonMaterial)=>{
    let outline=this.outlines.get(material);
    if(!outline){
     outline=new MToonMaterial({
      ...(material.map&&{map:material.map}),alphaTest:material.alphaTest,transparent:material.transparent,
      side:T.BackSide,isOutline:true,outlineWidthMode:'worldCoordinates',
      outlineWidthFactor:defaultCuttleLook.outline,outlineColorFactor:new T.Color('#442638'),
      outlineLightingMixFactor:0,toneMapped:false
     });
     if(material.name==='face'||material.name==='face_trasparent'){
      // The back-face shell can protrude through the lips and read as an open mouth.
      // Mask it in the supplied head mesh's bind coordinates so it follows every pose.
      outline.vertexShader='varying vec3 cuttleFacePosition;\n'+outline.vertexShader.replace(
       'void main() {','void main() {\n  cuttleFacePosition=position;'
      );
      outline.fragmentShader='varying vec3 cuttleFacePosition;\n'+outline.fragmentShader.replace(
       'void main() {',`void main() {
        vec3 lip=(cuttleFacePosition-vec3(0.,1.027,.082))/vec3(.035,.020,.037);
        if(dot(lip,lip)<1.) discard;`
      );
     }
     this.outlines.set(material,outline);
    }
    return outline;
   };
   const shellMaterial=Array.isArray(materials)?materials.map(outlineFor):outlineFor(materials);
   let shell:T.Mesh;
   if(surface instanceof T.SkinnedMesh){
    const skin=new T.SkinnedMesh(surface.geometry,shellMaterial);
    skin.bindMode=surface.bindMode;
    skin.bind(surface.skeleton,surface.bindMatrix);
    shell=skin;
   }else shell=new T.Mesh(surface.geometry,shellMaterial);
   shell.morphTargetInfluences=surface.morphTargetInfluences;
   shell.morphTargetDictionary=surface.morphTargetDictionary;
   shell.frustumCulled=false;
   shell.name='Cuttle outline';
   shell.userData.outline=true;
   surface.add(shell);
   this.outlineShells.push(shell);
  }

 loadInkling(){
  this.inklingLoad??=Promise.all([this.loadInklingModel('Girl'),this.loadInklingModel('Squid'),this.loadInklingModel('Blob'),
   this.loadInklingModel('Hybrid'),loadNativePoses(),loadWorkshopClip('walkdamage'),loadWorkshopClip('runhold_shtr').catch(error=>{
   console.warn('Using procedural run',error);
   return undefined;
  })]).then(([girl,squid,blob,hybrid,native,damageWalk,run])=>{
   this.transform=new InklingTransform(blob.scene,hybrid.scene);
   this.morphGroup.add(this.transform.group);
   for(const surface of this.transform.parts)this.styleSurface(surface,true);
   this.inklingDamageWalk=damageWalk;
   this.inklingRun=run;
   const rig=new InklingRig(girl.scene,squid.scene,this.model);
   for(const root of [rig.girl,rig.squid]){
    const meshes:T.Mesh[]=[];
    root.traverse(obj=>{if(obj instanceof T.Mesh)meshes.push(obj);});
    for(const mesh of meshes)this.styleSurface(mesh,true);
   }
   this.model.add(rig.girl);
   this.native=new NativeInklingMotion(this.model,native);
   this.fluidGroup.add(rig.squid);
   if(run)rig.bindHold(run);
   for(const name of ['Sqd_head0','Sqd_head1']){
    const bone=rig.squid.getObjectByName(name);
    if(bone instanceof T.Bone)this.mantleJoints.push({bone,rest:bone.quaternion.clone()});
   }
   this.inkling=rig;
   this.applyInkPalette();
   if(this.colors)this.setColors(this.colors.ink,this.colors.parts);
  }).catch(error=>{this.inklingLoad=undefined;throw error;});
  return this.inklingLoad;
 }

 private async loadInklingModel(name:string){
   const response=await fetchCharacterAsset('/characters/inkling/Inkling-'+name+'.glb');
   if(!response.ok)throw new Error('Could not load Inkling '+name+' ('+response.status+').');
   return new GLTFLoader().parseAsync(await response.arrayBuffer(),'');
 }

 previewWorkshop(clip:T.AnimationClip,time:number,dt=0){
  if(!this.inkling?.girl.visible)return;
  this.group.visible=true;
  this.group.scale.setScalar(this.presentationScale);
  this.gun.visible=this.bomb.visible=false;
  this.inkling.previewClip(clip,time,dt);
 }

 private applyInkPalette(){
  const palette=characterInk(true);
  this.heldBomb.setPalette(palette);
  this.morph.setPalette(palette);
  for(const [source,material] of this.materials){
   if(source.name==='Squid orange')material.color.set(palette.top);
   else if(source.name==='Squid dark ink')material.color.set(palette.dark);
   else if(inklingWeaponColors[source.name])material.color.copy(inklingWeaponColors[source.name]);
  }
 }
 /** Paint the Inkling and everything she carries. Parts left out go back to their own look. */
 setColors(ink:InkPalette,parts:RunnerPaint){
  this.colors={ink:{...ink},parts};
  for(const {dye,material,original,amount,color} of this.dyed){
   const picked=parts[dye.part];
   if(dye.kind==='flat')picked?material.color.set(picked):material.color.copy(original);
   else{amount.value=picked?dyeKinds[dye.kind]:0;if(picked)color.value.set(picked);}
  }
  if(parts.squid)this.coatInk.value.set(parts.squid);else this.coatInk.value.setRGB(1,.19,.018);
  this.transform?.setInk(parts.squid??'#ff7224');
  if(parts.hair)this.accent.value.set(parts.hair).multiplyScalar(.5);else this.accent.value.copy(orangeAccent);
  this.heldBomb.setPalette(this.colors.ink);
  this.morph.setPalette(this.colors.ink);
  for(const [source,material] of this.materials)if(source.name==='Rifle rose cell'||source.name==='Sprayer rose reservoir'){
   if(parts.tank)material.color.set(parts.tank);else material.color.copy(inklingWeaponColors[source.name]);
  }
 }
 setLook(look:CuttleLook,wireframe=false){
  this.dither.value=modelDitherPreset(look.preset)?look.dither??0:0;
  this.accessoryLook.setLook(look,wireframe);
  this.monochrome.value=monochromeMode(look.preset);
  this.key.value.copy(keyDirection).applyAxisAngle(squidAxis,T.MathUtils.degToRad(look.keyAngle));
  this.shade.value.setRGB(1,1,1).lerp(shadeColor,look.shade);
  this.effects.value.set(look.rim??0,look.gloss??0,look.bounce??0,look.glow??0);
  for(const material of this.materials.values())material.wireframe=wireframe;
  for(const [surface,material] of this.outlines){
   material.outlineColorFactor.set(this.monochrome.value?'#141414':'#442638');
   material.outlineWidthFactor=look.outline*(surface.name.includes('__M_')?.18:1);
  }
  const showOutline=!wireframe&&look.outline>0;
  for(const shell of this.outlineShells)shell.visible=showOutline;
  this.preview?.traverse(object=>{if(object.name==='Cuttle outline')object.visible=showOutline;});
 }
 setInk(percent:number){
  if(this.inkling)setTankLevel(this.inkling.girl,percent);
 }
 private squidTilt=0;
 setCharacterAngle(degrees:number,squidTilt=DEFAULT_PHYSICS.squidTilt){
  this.squidTilt=T.MathUtils.degToRad(squidTilt-90);
  this.model.rotation.y=T.MathUtils.degToRad(degrees);
 }
 setScale(scale:number){this.presentationScale=scale;}
 setWeapon(weapon:CuttleWeapon){
  this.weapon=weapon;
  this.weapons.blaster.mesh.visible=weapon==='blaster';
  this.weapons.rifle.mesh.visible=weapon==='rifle';
  if(this.previewModels){
   this.previewModels.blaster.visible=weapon==='blaster';
   this.previewModels.rifle.visible=weapon==='rifle';
  }
 }
 weaponPreview(){
  if(this.preview)return this.preview;
  const group=new T.Group();
  this.previewModels={
   blaster:this.weapons.blaster.mesh.clone(),
   rifle:this.weapons.rifle.mesh.clone()
  };
  for(const [i,copy] of Object.values(this.previewModels).entries()){
   copy.quaternion.setFromAxisAngle(squidAxis,Math.PI*.34);
   copy.scale.setScalar(i===0?2.65:1.85);
   const center=new T.Vector3(0,.045,i===0?.145:.182).multiplyScalar(copy.scale.x).applyQuaternion(copy.quaternion);
   copy.position.set(0,.76,1.62).sub(center);
   group.add(copy);
  }
  this.preview=group;
  this.setWeapon(this.weapon);
  return group;
 }
 private readonly weaponOverlays=new Map<T.Mesh,T.Mesh>();
 showWeaponInFront(show:boolean){
  for(const [source,overlay] of this.weaponOverlays){
   overlay.visible=false;
   source.userData.weaponForeground=false;
  }
  if(!show||!this.group.visible||!this.gun.visible)return;
  const surfaces:T.Mesh[]=[];
  this.weapons[this.weapon].mesh.traverseVisible(object=>{
   if(object instanceof T.Mesh&&!object.userData.weaponOverlay)surfaces.push(object);
  });
  for(const source of surfaces){
   let overlay=this.weaponOverlays.get(source);
   if(!overlay){
    const material=(original:T.Material)=>{
     const copy=original.clone();
     if(copy instanceof T.ShaderMaterial&&original instanceof T.ShaderMaterial)copy.uniforms=original.uniforms;
     copy.transparent=true;
     copy.depthWrite=false;
     copy.depthFunc=T.GreaterDepth;
     copy.stencilWrite=true;
     copy.stencilRef=1;
     copy.stencilFunc=T.EqualStencilFunc;
     return copy;
    };
    overlay=new T.Mesh(source.geometry,Array.isArray(source.material)?source.material.map(material):material(source.material));
    overlay.userData.weaponOverlay=true;
    overlay.renderOrder=source.userData.outline?32:33;
    overlay.frustumCulled=false;
    source.add(overlay);
    this.weaponOverlays.set(source,overlay);
   }
   overlay.visible=true;
   source.userData.weaponForeground=true;
  }
 }
 muzzle(facing:number){
  if(!this.group.visible||!this.gun.visible)return null;
  const marker=this.weapons[this.weapon].muzzle;
  const point=this.group.worldToLocal(marker.getWorldPosition(this.muzzlePoint));
  return {x:point.x*facing*this.group.scale.x,y:point.y*this.group.scale.y};
 }
 showMorph(input:RigMotionInput,amount:number,toSquid:boolean,rollProgress:number|null=null,heading=0,withBlob=true){
  if(!this.inkling)return false;
  if(this.inkling?.girl.visible&&this.transform&&rollProgress===null){
   const progress=toSquid?amount:1-amount;
   this.morphGroup.visible=true;
   this.morph.setSplashVisible(false);
   this.transform.show(progress,toSquid,input.facing,this.model.rotation.y,this.presentationScale,withBlob);
   this.group.visible=this.fluidGroup.visible=false;
   if(this.transform.formVisible)return true;
   if(toSquid)return this.showSquid(input,null,heading);
   this.show({row:input.grounded?'idle':'fall',index:0},input);
   this.coat.value=1-T.MathUtils.smoothstep(progress,.49,1);
   return true;
  }
  this.show({row:'squid',index:T.MathUtils.smoothstep(amount,0,.55)},input);
  this.showSquid(input,rollProgress,heading);
  const curl=T.MathUtils.smoothstep(amount,0,.61);
  const settle=T.MathUtils.smoothstep(amount,.35,1);
  this.group.scale.set(this.presentationScale,this.presentationScale*(1-.24*curl),this.presentationScale);
  this.fluidGroup.scale.set(this.presentationScale*(.67+.33*settle),this.presentationScale*(.47+.53*settle),this.presentationScale);
  this.group.visible=amount<.58;
  this.fluidGroup.visible=amount>.37;
  if(amount<.31){
   this.gun.visible=true;
   if(this.inkling?.girl.visible)this.inkling.animate({...input,dt:0},this.weapons[this.weapon].grips,undefined,this.gun,
    this.weapon==='blaster');
  }
  this.morphGroup.visible=true;
  if(this.transform)this.transform.group.visible=false;
  this.morph.setSplashVisible(true);
  this.morph.show(amount,toSquid?amount:1-amount,input.facing);
  return true;
 }
 show(frame:CuttleFrame,motion:RigMotionInput){
  this.coat.value=0;
  this.group.scale.setScalar(this.presentationScale);
  if(frame.row==='squid'&&frame.index>=2){this.group.visible=false;return false;}
  const running=motion.grounded&&(motion.stride||Math.abs(motion.vx)>.3)&&frame.row!=='squid';
  if(!this.native||!this.inkling)return false;
  const phase=this.native.advance(motion,running);
  const throwing=frame.row==='bomb';
  // A roll can end during the transform or landing pose. Resolve the feet
  // from current ground motion, including the momentum carried out of a roll.
  const row=running?(motion.shooting?'walkshoot':'walk')
   :throwing?(motion.grounded?'idle':motion.vy>=-.8?'jump':'fall'):frame.row;
  const [start,length]=ranges[row];
  const stride=row==='walk'||row==='walkshoot';
  const changed=this.lastRow!==row;
  const morphing=row==='squid'||this.lastRow==='squid';
  const fireTransition=row==='shoot'||this.lastRow==='shoot';
  const blend=changed&&(morphing||fireTransition||isAirbornePose(row)||isAirbornePose(this.lastRow));
  if(changed){
   this.rowTime=0;
   this.poseBlendDuration=blend?(row==='land'?.062:row==='jump'?.034:morphing?.075:fireTransition?.055:.115):0;
   if(row==='jump')this.jumpSpeed=Math.max(0,motion.vy);
  }
  this.lastRow=row;
  this.rowTime+=motion.dt;
  const reach=Math.max(.58,-motion.vy*.18);
  const brace=1-T.MathUtils.smoothstep(motion.landingDistance??Infinity,.08,reach);
  this.landingBrace=T.MathUtils.lerp(this.landingBrace,brace,1-Math.exp(-23*motion.dt));
  const jumpProgress=this.jumpSpeed>.8?1-T.MathUtils.clamp(motion.vy/this.jumpSpeed,0,1):1;
  const index=stride?phase*length:row==='idle'?(this.rowTime*7.5)%length
   :row==='jump'?jumpIndex(jumpProgress):row==='fall'?this.landingBrace
   :row==='land'?Math.max(0,this.rowTime-.045)*13:frame.index;
  // Hold the planted firing stance between shots. The recoil impulse is
  // applied separately so the head never cycles through the five recoil poses.
  const poseIndex=row==='shoot'&&motion.grounded&&!motion.legacyFire?0:Math.min(length-1,index);
  const mix=this.poseBlendDuration?1-(1-Math.min(1,this.rowTime/this.poseBlendDuration))**2:1;
  const struggling=motion.hostileFooting&&motion.grounded&&row!=='squid';
  const run=struggling?this.inklingDamageWalk:stride&&running?this.inklingRun:undefined;
  if(!run)this.inkling.stopClip();
  this.native.apply(row,start+poseIndex,motion,mix,changed&&blend,!!run);
  this.gun.visible=row!=='squid';
  if(this.gun.visible){
   const target=-Math.atan2((motion.aimY??0)*Math.sin(this.model.rotation.y),Math.max(.001,Math.abs(motion.aimX??1)));
   // Local pitch projects into screen space through the character's three-quarter turn.
   // Keep the authored gun gesture when the player isn't asking for a specific angle.
   const aiming=motion.aiming||(motion.shooting??motion.aimY!==undefined);
   const aim=aiming?T.MathUtils.clamp(target,-1.55,1.55)-this.gun.rotation.x:0;
   this.aimPitch=motion.dt===0&&aiming?aim:T.MathUtils.lerp(this.aimPitch,aim,1-Math.exp(-29*motion.dt));
   this.gun.quaternion.premultiply(this.pitchRotation.setFromAxisAngle(squidWave,this.aimPitch));
  }
  this.inkling.animate(motion,this.gun.visible?this.weapons[this.weapon].grips:undefined,run,this.gun,this.weapon==='blaster');
  // Throwing only overrides the arms. Keep sampling the same locomotion clip
  // (and phase) as she raises, releases, and lowers her throwing hand.
  this.bombWindup=throwing?Math.min(1,this.bombWindup+motion.dt/.065):0;
  if(throwing){
   const recover=1-T.MathUtils.smoothstep(frame.index,3.85,5);
   const weight=T.MathUtils.smoothstep(this.bombWindup,0,1)*recover;
   const gesture=frame.index<3?frame.index:frame.index<3.85
    ?2+(frame.index-3)/.85:3+2*(frame.index-3.85)/1.15;
   const support=this.weapons[this.weapon].grips[0].wrist;
   this.inkling.bombPose(gesture,this.gun,support,this.bomb,weight,this.weapon==='blaster');
  }else this.inkling.resetBombPose();
  this.bomb.visible=throwing&&frame.index<3;
  this.group.visible=true;
  return true;
 }
 // Seat the tentacles on the deck, even when the mantle is below the lip.
 seatTail(edge:number,ground:number,facing:number){
  const body=this.inkling?.squid.getObjectByName('Squid__M_Body');
  if(!(body instanceof T.SkinnedMesh))return;
  this.fluidGroup.updateWorldMatrix(true,false);
  this.fluidGroup.updateMatrixWorld(true);
  const vertices=body.geometry.getAttribute('position');
  let bottom=Infinity;
  for(let i=0;i<vertices.count;i++){
   if(vertices.getZ(i)>-.08)continue;
   const point=body.getVertexPosition(i,this.tailPoint).applyMatrix4(body.matrixWorld);
   if((point.x-edge)*facing<=0)bottom=Math.min(bottom,point.y);
  }
  if(Number.isFinite(bottom))this.fluidGroup.parent!.position.y+=ground-bottom-.018;
 }
 showSquid(input:RigMotionInput,progress:number|null,heading:number,launch=false){
  this.coat.value=0;
  this.fluidGroup.scale.setScalar(this.presentationScale);
  this.chargedEyes.value=input.charge===1?.72+.28*Math.cos(this.swimPhase*2):0;
  const inkling=this.inkling;
  if(!inkling)return false;
  const squid=inkling.squid;
  this.swimPhase=(this.swimPhase+input.dt*(7+Math.min(9,Math.abs(input.vx))*.42))%(Math.PI*2);
  if(progress===null){
   const {pitch,tail,settle}=squidJumpPose(input);
   const blend=1-Math.exp(-input.dt*(input.grounded?28:19));
   this.swimPitch=T.MathUtils.lerp(this.swimPitch,pitch,blend);
   this.tailBend=T.MathUtils.lerp(this.tailBend,tail,blend);
   squid.position.set(0,.26+.13*Math.abs(this.swimPitch)+.012*Math.sin(this.swimPhase)*settle,0);
   // Point the mantle toward the side of the screen with the eyes toward the camera.
   squid.quaternion.copy(squidSwim).multiply(this.spin.setFromAxisAngle(squidAxis,this.squidTilt));
   squid.quaternion.premultiply(this.spin.setFromAxisAngle(screenNormal,this.swimPitch));
  }else{
   this.swimPitch=this.tailBend=0;
   const spin=Math.min(1,progress/.8)*Math.PI*2;
   squid.position.set(0,.44,0);
   squid.quaternion.setFromAxisAngle(screenNormal,heading-Math.PI/2);
   squid.quaternion.multiply(this.spin.setFromAxisAngle(squidAxis,spin-.45));
  }
  if(launch){
   squid.quaternion.multiply(this.spin.setFromAxisAngle(squidAxis,Math.sin(this.swimPhase)*.35));
   squid.scale.set(1.36,1.97,1.36);
  }else if(progress===null){
   // Stretch down the mantle and compress the cross-section as it slips back into ink.
   const flat=1-Math.min(1,Math.abs(this.swimPitch)*2+Math.abs(this.tailBend));
   squid.scale.set(1.36-.29*flat,1.87,1.45-.36*flat);
  }else squid.scale.setScalar(1.61);
  // Both forms inherit the same presentation scale.
  squid.scale.multiplyScalar(.52);
  // The flat squid has less vertical depth. Keep its belly on the floor
  // as the player turns it away from the camera.
  const flatness=1-T.MathUtils.smoothstep(this.squidTilt,-Math.PI/2,-.48);
  squid.position.y-=.055+(input.grounded&&progress===null?.10*flatness:0);
  if(input.charge){
   squid.position.y=.35;
   // Charge peeks through the wall ink. Expose the eyes at flatter settings.
   const peekTilt=Math.max(this.squidTilt,-Math.PI/4);
   squid.quaternion.copy(squidSwim).multiply(this.spin.setFromAxisAngle(squidAxis,peekTilt));
  }
  if(input.wallNormal&&progress===null&&!launch){
   // The mantle follows the climb axis and the eyes face out of the wall.
   // A small outward turn exposes the eyes in the flat gameplay view.
   const angle=input.wallPeek?Math.PI*.39:Math.PI/2;
   squid.quaternion.setFromAxisAngle(squidAxis,input.wallNormal*angle);
   if(input.wallStruggle){
    squid.quaternion.multiply(this.spin.setFromAxisAngle(squidWave,Math.sin(this.swimPhase*1.9)*.16));
   }
  }
  const overhang=progress===null&&!launch?input.overhang??0:0;
  const dt=Math.min(input.dt,.05);
  const maxDrape=.82;
  const target=overhang*maxDrape;
  // A damped hinge at the neck lets the mantle drop independently of the feet.
  for(let t=dt;t>0;t-=1/120){
   const h=Math.min(t,1/120);
   this.ledgeVelocity+=((target-this.ledgeBend)*240-this.ledgeVelocity*24)*h;
   this.ledgeBend+=this.ledgeVelocity*h;
  }
  const drape=progress===null&&!launch&&!input.charge?T.MathUtils.clamp(this.ledgeBend,0,maxDrape):0;
  if(overhang>0){
   squid.quaternion.copy(squidSwim).multiply(this.spin.setFromAxisAngle(squidAxis,this.squidTilt));
  }
  for(const {bone,rest} of this.mantleJoints){
   bone.quaternion.copy(rest);
   if(drape>0){
    this.parentRotation.identity();
    for(let parent=bone.parent;parent&&parent!==this.fluidGroup;parent=parent.parent)this.parentRotation.premultiply(parent.quaternion);
    this.bendAxis.copy(screenNormal).applyQuaternion(this.parentRotation.invert());
    bone.quaternion.premultiply(this.spin.setFromAxisAngle(this.bendAxis,-drape*(bone.name==='Sqd_head0'?.78:.22)));
   }
  }
  const amplitude=overhang>0?0:input.wallStruggle ? .24 : launch?.28:progress===null?(input.grounded?.10:.055):.058;
  for(const part of inkling.tentacles){
   part.bone.quaternion.copy(part.rest).multiply(this.spin.setFromAxisAngle(squidWave,
    Math.sin(this.swimPhase-part.depth*.85+part.side*.75)*amplitude));
   if(!overhang&&progress===null&&Math.abs(this.tailBend)>.001){
    // Bend in the screen plane even where the tentacle joints have different rest axes.
    this.parentRotation.identity();
    for(let parent=part.bone.parent;parent&&parent!==this.fluidGroup;parent=parent.parent){
     this.parentRotation.premultiply(parent.quaternion);
    }
    this.bendAxis.copy(screenNormal).applyQuaternion(this.parentRotation.invert());
    part.bone.quaternion.premultiply(this.spin.setFromAxisAngle(this.bendAxis,this.tailBend*(part.depth===0?.12:.46)));
   }
  }
  this.fluidGroup.visible=true;
  return true;
 }
 dispose(){
  this.transform?.dispose();
  this.morph.dispose();
  this.heldBomb.dispose();
  const geometry=new Set<T.BufferGeometry>(),textures=new Set<T.Texture>();
  for(const root of [this.model,this.fluidGroup])root.traverse(object=>{
   if(object instanceof T.Mesh)geometry.add(object.geometry);
  });
  for(const material of [...this.materials.values(),...this.outlines.values()]){
   if(material.map)textures.add(material.map);
   material.dispose();
  }
  for(const mesh of geometry)mesh.dispose();
  for(const texture of textures)texture.dispose();
  this.group.removeFromParent();this.fluidGroup.removeFromParent();this.preview?.removeFromParent();
 }
}
export async function fetchLiveCuttle(){
 const [response,weapon,bomb]=await Promise.all([
  fetchCharacterAsset('/characters/inkling/Inkling-Weapons.glb'),
  fetchCharacterAsset('/characters/inkling/Tentatek.glb'),
  fetchCharacterAsset('/characters/inkling/Splat-Bomb.glb')
 ]);
 if(!bomb.ok)throw new Error('Could not load the Splat Bomb.');
 await loadSplatBomb(await bomb.arrayBuffer());
 if(!weapon.ok)throw new Error('Could not load the Tentatek Splattershot.');
 const sprayer=(await new GLTFLoader().parseAsync(await weapon.arrayBuffer(),'')).scene;
 if(!response.ok)throw new Error('Could not load the weapon attachments.');
 const weapons=await new GLTFLoader().parseAsync(await response.arrayBuffer(),'');
 return new LiveCuttle(weapons.scene,sprayer);
}
