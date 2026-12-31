/** Shows and sounds what the rules announce. */
import {onNews} from '../sim/state';
import {propsView,shieldView,showBombSecured} from './arena';
import {display} from './display';
import {blastFX,burstFX,cannonFX,flashFX} from './effects';
import {clearInput} from './input';
import {showArrival,showFinish,showTurf} from './launch';
import {showLevel} from './level';
import {toast} from './page';
import {runoff} from './paint';
import {damageVeil} from './stage';
import {showDeath,showRespawn} from './session';

const surgeReadyCue=new Audio('/surge-ready.wav');
surgeReadyCue.preload='auto';
surgeReadyCue.volume=.55;

onNews(news=>{
 switch(news.type){
  case 'toast':toast(news.text);break;
  case 'burst':burstFX(news);break;
  case 'flash':flashFX(news);break;
  case 'blast':blastFX(news);break;
  case 'cannon':cannonFX(news);break;
  case 'splash':runoff.splash(news.block,news.face,news.at,news.owner,news.z);break;
  case 'hurt':if(news.hit)damageVeil.hit(news.palette);else damageVeil.setPalette(news.palette);break;
  case 'shield':shieldView.flash(news.x,news.y);break;
  case 'crate':propsView.hit(news);break;
  case 'secured':showBombSecured(news.index);break;
  case 'throw':display.bombThrown=true;break;
  case 'surge':display.surgeFlash=1;break;
  case 'surge ready':
   surgeReadyCue.currentTime=0;
   void surgeReadyCue.play().catch(()=>{});
   display.surgeFlash=1;
   break;
  case 'died':clearInput();display.surgeFlash=0;showDeath();break;
  case 'respawned':showRespawn();break;
  case 'launch':showTurf();clearInput();break;
  case 'opened':showLevel();break;
  case 'arriving':showArrival();break;
  case 'landed':clearInput();break;
  case 'finished':showFinish();break;
 }
});
