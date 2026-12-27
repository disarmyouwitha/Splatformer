import * as T from 'three';
import {bandLight,bandColor,inklingDither,keyDirection,monochromeFinish,monochromeMode,shadeColor} from './model-look';
import {modelDitherPreset,type SavedLook} from './render-looks';

export const inkMatchUniforms={
 cuttleKey:{value:keyDirection.clone()},
 cuttleShade:{value:shadeColor.clone()},
 cuttleEffects:{value:new T.Vector4()},
 cuttleAccent:{value:new T.Color('#ff8534')},
 inklingDitherStrength:{value:0},
 modelMonochrome:{value:0},
 inkMatchOutline:{value:0},
 /** Seconds, for finishes that move. */
 inkTime:{value:0}
};
const up=new T.Vector3(0,1,0);

export function setInkMatchLook(look:SavedLook){
 inkMatchUniforms.cuttleKey.value.copy(keyDirection).applyAxisAngle(up,T.MathUtils.degToRad(look.keyAngle));
 inkMatchUniforms.cuttleShade.value.setRGB(1,1,1).lerp(shadeColor,look.shade);
 inkMatchUniforms.cuttleEffects.value.set(look.rim,look.gloss,look.bounce,look.glow);
 inkMatchUniforms.inklingDitherStrength.value=modelDitherPreset(look.preset)?look.dither:0;
 inkMatchUniforms.modelMonochrome.value=monochromeMode(look.preset);
 inkMatchUniforms.inkMatchOutline.value=look.wireframe?0:T.MathUtils.clamp(look.outline/.018,0,1);
}

export const inkMatchLighting=`
 ${bandLight}
 uniform float inklingDitherStrength;
 uniform float modelMonochrome;
 uniform float inkMatchOutline;
 vec3 shadeMatchingInk(vec4 diffuseColor,vec3 normal,vec3 view){
  vec3 col;
  ${bandColor}
  // Keep the rounded edge legible at gameplay scale.
  float edge=1.-smoothstep(.015,.25,abs(dot(normal,view)));
  vec3 contour=modelMonochrome>0.?vec3(.021):vec3(.10,.034,.027);
  col=mix(col,contour,edge*inkMatchOutline);
  ${inklingDither}
  ${monochromeFinish}
  return col;
 }
`;
