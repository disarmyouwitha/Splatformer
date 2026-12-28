/** Ink style, render look, and the character and her weapon. */
import {setInkMatchLook} from '../ink-match-look';
import {activeInkMaterial,tintInkCoat} from '../ink-coating';
import {currentInkFinish,customInksKey,inkChoices,inkKey,inkUniforms,ownStyle,refreshCustomInks,
 savedInkFinish,setInkFinish} from '../ink-finish';
import {refreshInkEffects} from '../chamber-art';
import * as T from 'three';
import {playerInk} from '../ink-palette';
import {type CuttleWeapon} from '../cuttle-weapons';
import {addColorPanel,paintedParts,runnerParts,savedRunnerColors,saveRunnerColors} from '../runner-colors';
import {nextRenderPreset,presetLook,readGameLook,renderLooks,saveShownLook,watchGameLook} from '../render-looks';
import {RenderLookPass} from '../render-look-pass';
import {el,toast,physicsConsole} from './page';
import {silhouette,deathEffect,actors,modelLook} from './stage';
import {coatings,runoff,friendlyInkMat,inkMats,inkGlow,inkStream,paintGroups,drawInk} from './paint';
import {wakeMats} from './effects';
import {retMat} from './aim';
import {resize} from './camera';

export const startButton=el('start') as HTMLButtonElement;
let liveLoad:Promise<void>|undefined;
export let characterReady=false;
function readyToPlay(){
 if(characterReady)return;
 characterReady=true;
 startButton.textContent='ENTER CHROMA WORKS';
 startButton.disabled=false;
}
export let friendAlias=false,gameWeapon:CuttleWeapon='blaster';
export const gameLookPass=new RenderLookPass();
let appliedGameLook=readGameLook()??presetLook();
export let gameLook=presetLook();
const inkSelect=el('inkFinish') as HTMLSelectElement;

const listInks=()=>inkSelect.replaceChildren(...inkChoices().map(name=>new Option(name,name)));
listInks();
inkSelect.value=currentInkFinish();
const runnerColors=savedRunnerColors();
setInkFinish(inkSelect.value,runnerColors);
const showRunnerColors=addColorPanel(el('physics-controls'),runnerColors,
 part=>part==='ink'?playerInk.top:runnerParts.find(p=>p.key===part)!.own,
 ()=>ownStyle(inkSelect.value),
 ()=>{saveRunnerColors(runnerColors);setInkFinish(inkSelect.value,runnerColors);tintPlayerInk();},
 ()=>{saveRunnerColors(runnerColors);selectInkFinish(savedInkFinish(null));toast('LOOK RESET');});
/** Put everything the runner's ink touches in its current colour. */
export function tintPlayerInk(){
 refreshInkEffects(playerInk);
 tintInkCoat(coatings[1]!,playerInk.top);
 runoff.tint(playerInk.top);silhouette.recolor(playerInk.top);
 friendlyInkMat.color.set(playerInk.top);
 inkMats[1]!.color.set(playerInk.top).lerp(new T.Color(playerInk.light),.38*inkGlow.value);
 inkStream.setPalette(playerInk);
 retMat.color.set(playerInk.light);
 wakeMats.forEach((material,i)=>material.color.set(i?playerInk.light:playerInk.dark));
 el('ink').style.backgroundColor=playerInk.top;
 el('game').style.setProperty('--runner-ink',playerInk.top);
 deathEffect.recolor(playerInk);
 actors.setColors(playerInk,paintedParts(runnerColors,playerInk.top));
 showRunnerColors();
}
function selectInkFinish(mode:string){
 const previous=inkUniforms.inkFinish.value;
 setInkFinish(mode,runnerColors);tintPlayerInk();
 inkSelect.value=mode;
 const next=inkUniforms.inkFinish.value;
 if((previous<0)!==(next<0)){
  for(const block of paintGroups.keys())drawInk(block);
 }else{
  for(const group of paintGroups.values())for(const coat of group.children){
   if(coat instanceof T.Mesh&&coat.userData.inkCoat)coat.material=activeInkMaterial(coatings[coat.userData.inkCoat]!);
  }
 }
 try{localStorage.setItem(inkKey,inkSelect.value);}catch{}
 inkSelect.blur();
}
inkSelect.onchange=()=>selectInkFinish(inkSelect.value);
// Inks saved or deleted in the Render Lab show up here straight away.
addEventListener('storage',event=>{
 if(event.key!==customInksKey)return;
 const current=inkSelect.value;
 refreshCustomInks();listInks();
 runnerColors.styleInks=savedRunnerColors().styleInks;
 selectInkFinish(savedInkFinish(current));
});
export function cycleInkFinish(){
 const mode=inkSelect.options[(inkSelect.selectedIndex+1)%inkSelect.length].value;
 selectInkFinish(mode);
 toast(mode);
}
function applyGameLook(){
 saveShownLook(gameLook);
 setInkMatchLook(gameLook);
 actors.setLook(gameLook);
 modelLook.setLook(gameLook,gameLook.wireframe);
 inkGlow.value=gameLook.glow;
 inkMats[1]!.color.set(playerInk.top).lerp(new T.Color(playerInk.light),.38*inkGlow.value);
}
const lookSelect=el('gameLook') as HTMLSelectElement;
for(const [index,look] of renderLooks.entries())lookSelect.add(new Option(look.name,String(index)));
lookSelect.value=String(gameLook.preset);
watchGameLook(look=>{
 appliedGameLook=gameLook=look??presetLook();
 lookSelect.value=String(gameLook.preset);
 applyGameLook();
});
lookSelect.onchange=()=>{
 selectRenderLook(Number(lookSelect.value));
 lookSelect.blur();
};
const friendAliasToggle=el('friend-alias') as HTMLInputElement;
friendAliasToggle.onchange=()=>{
 physicsConsole.setSwitch('friendAlias',friendAliasToggle.checked);
 friendAliasToggle.blur();
};
/** Follows the checkbox in Tune, which can also change by loading or resetting the settings. */
export function updateCharacter(){
 const wanted=!!physicsConsole.settings.friendAlias;
 if(wanted===friendAlias)return;
 friendAliasToggle.checked=friendAlias=wanted;
 actors.setFriendAlias(friendAlias);
 el('lookControl').hidden=el('weaponControl').hidden=friendAlias||!characterReady;
 el('sprite-credit').textContent=friendAlias?'Inkling sprite sheet by FriendAlias · used with artist permission'
  :'Inkling Girl · supplied rig';
 resize();
}
export function cycleRenderLook(){
 if(friendAlias)return;
 selectRenderLook(nextRenderPreset(gameLook.preset));
}
function selectRenderLook(preset:number){
 lookSelect.value=String(preset);
 gameLook=preset===appliedGameLook.preset?appliedGameLook:presetLook(preset);
 applyGameLook();
 toast(renderLooks[preset].name);
}
const weaponSelect=el('gameWeapon') as HTMLSelectElement;
function setWeapon(weapon:CuttleWeapon){
 gameWeapon=weapon;
 weaponSelect.value=weapon;
 actors.setWeapon(weapon);
}
weaponSelect.onchange=()=>{
 setWeapon(weaponSelect.value==='rifle'?'rifle':'blaster');
 weaponSelect.blur();
};
export function loadCharacter(){
 liveLoad??=actors.loadLive().catch(error=>{
  liveLoad=undefined;
  throw error;
 });
 liveLoad.then(()=>{
  actors.setInklingScale();
  actors.setCharacterAngle(physicsConsole.settings.characterAngle,physicsConsole.settings.squidTilt);
  applyGameLook();
  actors.setWeapon(gameWeapon);
  readyToPlay();
  el('lookControl').hidden=el('weaponControl').hidden=friendAlias;
  el('sprite-credit').hidden=false;
 }).catch(error=>{
  console.warn(error);
  startButton.textContent='Retry loading Inkling Girl';
  startButton.disabled=false;
  toast('Could not load Inkling Girl. Try again.');
 });
}
