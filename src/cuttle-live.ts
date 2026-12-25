import * as T from 'three';
import {DEFAULT_PHYSICS} from './physics-tuning.ts';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MToonMaterial} from '@pixiv/three-vrm-materials-mtoon';
import {characterInk} from './ink-palette.ts';
import {fetchCharacterAsset} from './character-assets.ts';
import {InklingTransform} from './inkling-transform.ts';
import {CuttleMorph} from './cuttle-morph.ts';
import type {CuttleWeapon} from './cuttle-weapons.ts';
import {InkTank,setTankLevel} from './ink-tank.ts';
import {SplatBombModel,loadSplatBomb} from './splat-bomb-model.ts';
import {defaultCuttleLook,inklingOnly} from './render-looks.ts';
import type {InklingFrame} from './inkling-motion.ts';

export type CuttleFrame=InklingFrame|{row:'bomb';index:number};
import {loadWorkshopClip} from './inkling-workshop.ts';
import {InklingRig} from './inkling-rig.ts';
import {squidJumpPose} from './squid-jump.ts';
import {CuttleRigMotion,type RigMotionInput} from './cuttle-rig-motion.ts';

type PoseRow=CuttleFrame['row'];
const isAirbornePose=(row:PoseRow|undefined)=>row==='jump'||row==='fall'||row==='land';

const ranges={idle:[0,10],walk:[10,8],shoot:[18,5],walkshoot:[23,8],jump:[31,6],fall:[37,2],land:[39,3],squid:[42,2],bomb:[44,6]} as const;

// The push-off is quick. The stretched poses last longer before the legs tuck.
const jumpBeats=[0,.105,.32,.53,.76,1];
function jumpIndex(progress:number){
 const next=jumpBeats.findIndex(time=>time>progress);
 if(next<0)return jumpBeats.length-1;
 return next-1+(progress-jumpBeats[next-1])/(jumpBeats[next]-jumpBeats[next-1]);
}

const squidAxis=new T.Vector3(0,1,0),screenNormal=new T.Vector3(0,0,1),squidWave=new T.Vector3(1,0,0);
const swimForward=new T.Vector3(.97,.12,-.15).normalize();
const swimAcross=new T.Vector3().crossVectors(swimForward,screenNormal).normalize();
const swimFace=new T.Vector3().crossVectors(swimAcross,swimForward);
const squidSwim=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(swimAcross,swimForward,swimFace));
const modelScale=1.09;
const keyDirection=new T.Vector3(.24,.70,.62).normalize();
const shadeColor=new T.Color(.52,.40,.56);
type CuttleLook=typeof defaultCuttleLook&{preset?:number;dither?:number;rim?:number;gloss?:number;bounce?:number;glow?:number};
const pinkAccent=new T.Color('#ff4795').multiplyScalar(.5);
const orangeAccent=new T.Color('#ff7122').multiplyScalar(.5);
const inklingWeaponColors:Record<string,T.Color>={
 'Sprayer coral enamel':new T.Color('#2454a2'),
 'Sprayer rose reservoir':new T.Color('#ff922e'),
 'Sprayer plum':new T.Color('#223764'),
 'Sprayer blackberry grip':new T.Color('#172644'),
 'Rifle rose cell':new T.Color('#ff922e')
};
const bandLight=`
 uniform vec3 cuttleKey;
 uniform vec3 cuttleShade;
 uniform vec4 cuttleEffects;
 uniform vec3 cuttleAccent;
`;
// Use the same ordered pattern as the retro pass, but shade only the
// character fragments so the scenery, weapon and effects stay sharp.
const inklingDither=`
 if(inklingDitherStrength>0.){
  vec2 pattern=mod(floor(gl_FragCoord.xy/2.),4.);
  float threshold=fract(dot(mod(pattern,2.),vec2(.50,.75))+dot(floor(pattern/2.),vec2(.125,.1875)))-.5;
  vec3 rgb=sRGBTransferOETF(vec4(clamp(col,0.,1.),1.)).rgb;
  rgb=clamp(floor(rgb*7.+.5+threshold*inklingDitherStrength)/7.,0.,1.);
  col=sRGBTransferEOTF(vec4(rgb,1.)).rgb;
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
const bandColor=`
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
 private readonly mixer:T.AnimationMixer;
 private readonly gun:T.Object3D;
 private readonly bomb:T.Object3D;
 private readonly heldBomb:SplatBombModel;
 private readonly inkTank=new InkTank();
 private readonly materials=new Map<T.Material,MToonMaterial>();
 private readonly outlines=new Map<MToonMaterial,MToonMaterial>();
 private readonly outlineShells:T.Mesh[]=[];
 private readonly key={value:keyDirection.clone()};
 private readonly shade={value:shadeColor.clone()};
 private readonly dither={value:0};
 private readonly effects={value:new T.Vector4()};
 private readonly accent={value:pinkAccent.clone()};
 private readonly weapons:Record<CuttleWeapon,WeaponModel>;
 private weapon:CuttleWeapon='blaster';
 private presentationScale=1;
 private previewModels?:Record<CuttleWeapon,T.Object3D>;
 private readonly muzzlePoint=new T.Vector3();
 private readonly pitchRotation=new T.Quaternion();
 private poseBlendDuration=0;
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
 private readonly squid:T.Object3D|null;
 private readonly rig:CuttleRigMotion;
 private readonly squidBones:{bone:T.Bone;rest:T.Quaternion;depth:number;side:number}[]=[];
 private swimPhase=0;
 private swimPitch=0;
 private tailBend=0;
 private readonly bendAxis=new T.Vector3();
 private readonly parentRotation=new T.Quaternion();
 private readonly spin=new T.Quaternion();
 private readonly model:T.Group;
 private readonly originalBody:T.Object3D[]=[];
 private inkling?:InklingRig;
 private inklingRun?:T.AnimationClip;
 private inklingDamageWalk?:T.AnimationClip;
 private readonly chargedEyes={value:0};
 private inklingLoad?:Promise<void>;
 private readonly originalHair:T.Object3D[]=[];
 private readonly originalClothes:T.Object3D[]=[];
 private readonly hat:T.Object3D|null;
 constructor(model:T.Group,clip:T.AnimationClip,sprayer=new T.Group()){
  this.model=model;
  this.hat=model.getObjectByName('cap')??null;
  const hairNames=new Set(['hair','hairbase','tentacle']);
  const clothesNames=new Set(['bigribbon','camisole','outer','ribbon','shoes','skirt','tops','underwear']);
  model.traverse(object=>{
   if(object.name==='Body'||object.name==='Bodybase')this.originalBody.push(object);
   if(hairNames.has(object.name))this.originalHair.push(object);
   if(clothesNames.has(object.name))this.originalClothes.push(object);
   if(object.name.startsWith('InkHair_')||object.name.startsWith('InkSport_'))object.visible=false;
  });
  this.squid=model.getObjectByName('Roll_Squid_Rig')??null;
  this.gun=model.getObjectByName('Ink_sprayer')??model.getObjectByName('Ink sprayer')!;
  this.bomb=model.getObjectByName('Held_bomb')??model.getObjectByName('Held bomb')!;
  if(!this.gun||!this.bomb)throw new Error('The Cuttle model is missing its weapon rig.');
  const rifle=this.gun.getObjectByName('Ink_rifle') as T.Group|undefined;
  if(!rifle)throw new Error('The Cuttle model is missing the ink rifle.');
  const embedded=sprayer.children.length===0;
  for(const child of [...this.gun.children])if(child!==rifle){
   if(embedded)sprayer.add(child);
   else this.gun.remove(child);
  }
  this.gun.add(sprayer);
  this.weapons={blaster:weaponModel(sprayer),rifle:weaponModel(rifle,'Rifle')};
  this.setWeapon('blaster');

  this.bomb.traverse(object=>{if(object instanceof T.Mesh)object.geometry.dispose();});
  this.bomb.clear();
  const surfaces:T.Mesh[]=[];
  model.traverse(object=>{if(object instanceof T.Mesh)surfaces.push(object);});
  for(const surface of surfaces)this.styleSurface(surface);
  // Keep the animated attachment point. The handheld and flying bomb use
  // the same pyramid, at different scales.
  this.heldBomb=new SplatBombModel();
  this.heldBomb.group.scale.setScalar(.35);
  this.heldBomb.group.rotation.y=.39;
  this.heldBomb.group.position.set(0,.015,.02);
  this.bomb.add(this.heldBomb.group);
  const chest=model.getObjectByName('Chest')!;
  this.inkTank.group.position.set(0,.035,-.155);
  this.inkTank.group.rotation.x=-.12;
  this.inkTank.group.scale.setScalar(.84);
  chest.add(this.inkTank.group);
  this.rig=new CuttleRigMotion(model,this.gun);
  if(this.squid){
   const nodes=new Set<string>();
   this.squid.traverse(object=>nodes.add(object.name));
   clip.tracks=clip.tracks.filter(track=>!nodes.has(track.name.split('.')[0]));
   this.fluidGroup.add(this.squid);
   this.squid.traverse(object=>{
    if(!(object instanceof T.Bone))return;
    const match=/^(?:rollarm|outerarm|backarm)_([LR])(\d)$/.exec(object.name);
    if(!match)return;
    this.squidBones.push({bone:object,rest:object.quaternion.clone(),depth:Number(match[2]),side:match[1]==='L'?1:-1});
   });
   this.squid.scale.setScalar(1.61);
   this.fluidGroup.position.z=1.62;
  }
  this.fluidGroup.visible=false;
  this.mixer=new T.AnimationMixer(model);
  const action=this.mixer.clipAction(clip);
  action.setLoop(T.LoopRepeat,Infinity);
  action.play();
  this.mixer.setTime(1/24);
  this.rig.capturePose();
  this.rig.blendPose(1,false);
  this.setCharacterAngle(DEFAULT_PHYSICS.characterAngle);
  model.scale.setScalar(modelScale);
  this.group.position.z=1.62;
  this.group.add(model);this.group.visible=false;
  this.setCharacter(false);
 }
 private styleSurface(surface:T.Mesh,inkling=false){
   if(surface.material instanceof T.Material && surface.material.name==='Tank glass'){
    const glass=surface.material as T.MeshStandardMaterial;
    glass.transparent=true;
    glass.opacity=.12;
    glass.depthWrite=false;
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
    Object.assign(material.uniforms,{cuttleKey:this.key,cuttleShade:this.shade,cuttleEffects:this.effects,cuttleAccent:inkling?this.accent:{value:new T.Color(0)}});
    material.fragmentShader=bandLight+material.fragmentShader.replace('  #if defined( OUTLINE )\n    col',(surface.name.includes('__M_')?softColor:bandColor)+'  #if defined( OUTLINE )\n    col');
    if(source.name==='Squid eyes'){
     Object.assign(material.uniforms,{chargedEyes:this.chargedEyes});
     material.fragmentShader='uniform float chargedEyes;\n'+material.fragmentShader.replace(
      '  #if defined( OUTLINE )\n    col',
      '  col=mix(col,vec3(1.,.92,.45),chargedEyes);\n  #if defined( OUTLINE )\n    col'
     );
    }
    if(inkling){
     Object.assign(material.uniforms,{inklingDitherStrength:this.dither,inkCoat:this.coat});
     material.vertexShader='varying vec3 inkPosition;\n'+material.vertexShader.replace(
      '#include <project_vertex>','inkPosition=transformed;\n  #include <project_vertex>'
     );
     material.fragmentShader='varying vec3 inkPosition;\nuniform float inkCoat;\n'+material.fragmentShader.replace(
      '  #if defined( OUTLINE )\n    col',
      `  if(inkCoat>0.){
          float wave=sin(inkPosition.x*30.+inkPosition.y*14.)*.07;
          float wet=smoothstep(0.,.16,inkCoat*1.65-.22-inkPosition.y+wave);
          float gleam=pow(max(0.,dot(normalize(normal),normalize(vec3(-.22,.48,1.)))),24.);
          col=mix(col,vec3(1.,.19,.018)*(.86+.3*normal.y)+gleam*.52,wet);
        }
        #if defined( OUTLINE )
    col`
     );
     material.fragmentShader='uniform float inklingDitherStrength;\n'+material.fragmentShader.replace(
      '  #if defined( OUTLINE )\n    col',inklingDither+'  #if defined( OUTLINE )\n    col'
     );
    }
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
   surface.add(shell);
   this.outlineShells.push(shell);
  }

 loadInkling(includeBlob=false){
  this.inklingLoad??=Promise.all([this.loadInklingModel('Girl'),this.loadInklingModel('Squid'),includeBlob?this.loadInklingModel('Blob'):null,this.loadInklingModel('Hybrid'),loadWorkshopClip('walkdamage'),loadWorkshopClip('runhold_shtr').catch(error=>{
   console.warn('Using procedural run',error);
   return undefined;
  })]).then(([girl,squid,blob,hybrid,damageWalk,run])=>{
   this.transform=new InklingTransform(blob?.scene,hybrid.scene);
   this.morphGroup.add(this.transform.group);
   for(const surface of this.transform.parts)this.styleSurface(surface,true);
   this.inklingDamageWalk=damageWalk;
   this.inklingRun=run;
   const rig=new InklingRig(girl.scene,squid.scene,this.model);
   for(const root of [rig.girl,rig.squid]){
    const meshes:T.Mesh[]=[];
    root.traverse(obj=>{if(obj instanceof T.Mesh)meshes.push(obj);});
    for(const mesh of meshes)this.styleSurface(mesh,true);
    root.visible=false;
   }
   this.model.add(rig.girl);
   this.fluidGroup.add(rig.squid);
   if(run)rig.bindHold(run);
   this.inkling=rig;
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

 setCharacter(isInkling:boolean){
  const palette=characterInk(isInkling);
  this.inkTank.setPalette(palette);
  this.heldBomb.setPalette(palette);
  this.morph.setPalette(palette);
  this.accent.value.copy(isInkling?orangeAccent:pinkAccent);
  for(const [source,material] of this.materials){
   if(source.name==='Squid orange')material.color.set(palette.top);
   else if(source.name==='Squid dark ink')material.color.set(palette.dark);
   else if(source instanceof T.MeshStandardMaterial){
    const alternate=inklingWeaponColors[source.name];
    if(alternate)material.color.copy(isInkling?alternate:source.color);
   }
  }
  if(this.inkling){
   this.inkling.girl.visible=isInkling;
   this.inkling.squid.visible=isInkling;
  }
  if(this.squid)this.squid.visible=!isInkling;
  for(const part of this.originalBody)part.visible=!isInkling;
  this.inkTank.group.visible=!isInkling;
  if(this.hat)this.hat.visible=!isInkling;
  for(const part of this.originalHair)part.visible=!isInkling;
  for(const part of this.originalClothes)part.visible=!isInkling;
 }
 setLook(look:CuttleLook,wireframe=false){
  this.dither.value=inklingOnly(look.preset)?look.dither??0:0;
  this.key.value.copy(keyDirection).applyAxisAngle(squidAxis,T.MathUtils.degToRad(look.keyAngle));
  this.shade.value.setRGB(1,1,1).lerp(shadeColor,look.shade);
  this.effects.value.set(look.rim??0,look.gloss??0,look.bounce??0,look.glow??0);
  for(const material of this.materials.values())material.wireframe=wireframe;
  for(const [surface,material] of this.outlines){
   material.outlineWidthFactor=look.outline*(surface.name.includes('__M_')?.18:1);
  }
  const showOutline=!wireframe&&look.outline>0;
  for(const shell of this.outlineShells)shell.visible=showOutline;
  this.preview?.traverse(object=>{if(object.name==='Cuttle outline')object.visible=showOutline;});
 }
 setInk(percent:number){
  this.inkTank.setInk(percent);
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
 muzzle(facing:number){
  if(!this.group.visible||!this.gun.visible)return null;
  const marker=this.weapons[this.weapon].muzzle;
  const point=this.group.worldToLocal(marker.getWorldPosition(this.muzzlePoint));
  return {x:point.x*facing*this.group.scale.x,y:point.y*this.group.scale.y};
 }
 showMorph(input:RigMotionInput,amount:number,toSquid:boolean,rollProgress:number|null=null,heading=0,withBlob=false){
  if(!this.squid)return false;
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
   if(this.inkling?.girl.visible)this.inkling.animate({...input,dt:0},this.weapons[this.weapon].grips,undefined,this.gun,this.weapon==='blaster');
   else this.rig.grip(this.gun,this.weapons[this.weapon].grips,true);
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
  const running=motion.grounded&&(motion.stride||Math.abs(motion.vx)>.55)&&frame.row!=='land'&&frame.row!=='squid';
  const phase=this.rig.advance(motion,running);
  const row=frame.row;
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
  this.rig.restorePose();
  // Hold the planted firing stance between shots. The recoil impulse is
  // applied separately so the head never cycles through the five recoil poses.
  const poseIndex=row==='shoot'&&motion.grounded&&!motion.legacyFire?0:Math.min(length-1,index);
  this.mixer.setTime((start+poseIndex+1)/24);
  this.rig.capturePose();
  const mix=this.poseBlendDuration?1-(1-Math.min(1,this.rowTime/this.poseBlendDuration))**2:1;
  this.rig.blendPose(mix,blend);
  this.rig.apply(motion,row,this.gun);
  this.gun.visible=row!=='bomb'&&row!=='squid';
  if(this.gun.visible){
   const target=-Math.atan2((motion.aimY??0)*Math.sin(this.model.rotation.y),Math.max(.001,Math.abs(motion.aimX??1)));
   // Local pitch projects into screen space through the character's three-quarter turn.
   // Keep the authored gun gesture when the player isn't asking for a specific angle.
   const aiming=motion.aiming||(motion.shooting??motion.aimY!==undefined);
   const aim=aiming?T.MathUtils.clamp(target,-1.55,1.55)-this.gun.rotation.x:0;
   this.aimPitch=motion.dt===0&&aiming?aim:T.MathUtils.lerp(this.aimPitch,aim,1-Math.exp(-29*motion.dt));
   this.gun.quaternion.premultiply(this.pitchRotation.setFromAxisAngle(squidWave,this.aimPitch));
   if(!this.inkling?.girl.visible)this.rig.grip(this.gun,this.weapons[this.weapon].grips,aiming||this.weapon==='rifle'||row==='jump'||row==='idle'||running);
  }
  if(this.inkling?.girl.visible){
   const struggling=motion.hostileFooting&&motion.grounded&&row!=='bomb'&&row!=='squid';
   const run=struggling?this.inklingDamageWalk:stride&&running?this.inklingRun:undefined;
   this.inkling.animate(motion,this.gun.visible?this.weapons[this.weapon].grips:undefined,run,this.gun,this.weapon==='blaster');
  }
  this.bomb.visible=frame.row==='bomb'&&frame.index<3;
  this.group.visible=true;
  return true;
 }
 showSquid(input:RigMotionInput,progress:number|null,heading:number,launch=false){
  this.coat.value=0;
  this.fluidGroup.scale.setScalar(this.presentationScale);
  this.chargedEyes.value=input.charge===1?.72+.28*Math.cos(this.swimPhase*2):0;
  const inkling=this.inkling?.girl.visible?this.inkling:undefined;
  const squid=inkling?.squid??this.squid;
  if(!squid)return false;
  this.swimPhase=(this.swimPhase+input.dt*(7+Math.min(9,Math.abs(input.vx))*.42))%(Math.PI*2);
  if(progress===null){
   const {pitch,tail,settle}=squidJumpPose(input);
   const blend=1-Math.exp(-input.dt*(input.grounded?28:19));
   this.swimPitch=T.MathUtils.lerp(this.swimPitch,pitch,blend);
   this.tailBend=T.MathUtils.lerp(this.tailBend,tail,blend);
   squid.position.set(0,.26+.13*Math.abs(this.swimPitch)+.012*Math.sin(this.swimPhase)*settle,0);
   // Point the mantle toward the side of the screen with the eyes toward the camera.
   squid.quaternion.copy(squidSwim).multiply(this.spin.setFromAxisAngle(squidAxis,this.squidTilt));
   squid.quaternion.premultiply(this.spin.setFromAxisAngle(screenNormal,this.swimPitch-.09*settle));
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
  if(inkling){
   // Both forms inherit the same presentation scale.
   squid.scale.multiplyScalar(.52);
   // The flat squid has less vertical depth. Keep its belly on the floor
   // as the player turns it away from the camera.
   const flatness=1-T.MathUtils.smoothstep(this.squidTilt,-Math.PI/2,-.48);
   squid.position.y-=.055+(input.grounded&&progress===null?.10*flatness:0);
   if(input.charge){
    squid.position.y=.35;
    squid.quaternion.copy(squidSwim).multiply(this.spin.setFromAxisAngle(squidAxis,this.squidTilt));
   }
  }
  const amplitude=launch?.28:progress===null?(input.grounded?.10:.055):.058;
  for(const part of inkling?.tentacles??this.squidBones){
   part.bone.quaternion.copy(part.rest).multiply(this.spin.setFromAxisAngle(squidWave,
    Math.sin(this.swimPhase-part.depth*.85+part.side*.75)*amplitude));
   if(progress===null&&Math.abs(this.tailBend)>.001){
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
  this.mixer.stopAllAction();
  this.transform?.dispose();
  this.morph.dispose();
  this.heldBomb.dispose();
  this.inkTank.dispose();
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
  fetchCharacterAsset('/characters/cuttle/cuttle.glb'),
  fetchCharacterAsset('/characters/inkling/Tentatek.glb'),
  fetchCharacterAsset('/characters/inkling/Splat-Bomb.glb')
 ]);
 if(!bomb.ok)throw new Error('Could not load the Splat Bomb.');
 await loadSplatBomb(await bomb.arrayBuffer());
 if(!weapon.ok)throw new Error('Could not load the Tentatek Splattershot.');
 const sprayer=(await new GLTFLoader().parseAsync(await weapon.arrayBuffer(),'')).scene;
 if(!response.ok)throw new Error('Could not fetch the Cuttle model ('+response.status+').');
 return loadLiveCuttle(await response.arrayBuffer(),sprayer);
}

export async function loadLiveCuttle(bytes:ArrayBuffer,sprayer?:T.Group){
 const view=new DataView(bytes);
 if(view.byteLength<20||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2)
  throw new Error('The Cuttle asset is not a glTF 2.0 binary.');
 const length=view.getUint32(12,true);
 if(length>bytes.byteLength-20||view.getUint32(16,true)!==0x4e4f534a)throw new Error('The Cuttle GLB is incomplete.');
 const json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,length)));
 if([...(json.buffers??[]),...(json.images??[])].some(item=>item.uri))
  throw new Error('The Cuttle asset references external resources.');
 const gltf=await new GLTFLoader().parseAsync(bytes,'');
 const duration=Math.max(0,...gltf.animations.map(clip=>clip.duration));
 if(duration<2)throw new Error('The Cuttle asset is missing its gameplay animations.');
 const tracks=gltf.animations.flatMap(clip=>clip.tracks);
 return new LiveCuttle(gltf.scene,new T.AnimationClip('Gameplay poses',duration+1/24,tracks),sprayer);
}
