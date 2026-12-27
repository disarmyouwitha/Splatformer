// The controls: a row of actions while playing, and the full layout on the pause screen.
export type ControlAction='move'|'swim'|'jump'|'fire'|'bomb'|'turn';
export type ControlsState={
 mode:'keyboard'|'gamepad'|'touch';
 square:boolean;
 liveStyle:boolean;
 active:Partial<Record<ControlAction,boolean>>;
 turnLocked:boolean;
 bombReady:boolean;
 /** Buttons held on the pad, by the name printed on them. */
 pad:Partial<Record<string,boolean>>;
};

const icons:Record<ControlAction,string>={
 move:'<path d="M9 6 3 12l6 6M15 6l6 6-6 6M4 12h16"/>',
 swim:'<path class="solid" d="M12 2.5c3.6 2 5.4 5 5.4 8.2 0 1.6-.6 2.8-1.6 3.6l1.5 5.2-2.7-1.6-.9 3.6-1.7-2.6-1.7 2.6-.9-3.6-2.7 1.6 1.5-5.2c-1-.8-1.6-2-1.6-3.6 0-3.2 1.8-6.2 5.4-8.2Z"/><path class="eyes" d="M10 11.3h.01M14 11.3h.01"/>',
 jump:'<path d="M12 16V4M6.5 9.5 12 4l5.5 5.5M5 20.5h14"/>',
 fire:'<circle cx="12" cy="12" r="6"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>',
 bomb:'<path class="solid" d="M12 6.5 20 20H4Z"/><path d="M12 6.5V4.2c0-1.2 1.2-1.9 2.6-1.9"/><circle class="eyes" cx="12" cy="15.3" r="1.3"/>',
 turn:'<path d="M19.5 9A8 8 0 0 0 5 8M4.5 15A8 8 0 0 0 19 16M5 3.5V8h4.5M19 20.5V16h-4.5"/>'
};
const names:Record<ControlAction,string>={move:'Move',swim:'Swim',jump:'Jump',fire:'Fire',bomb:'Bomb',turn:'Turn view'};
const mouse=(button:string)=>`<svg class="mouse" viewBox="0 0 16 22" role="img" aria-label="${button} mouse button"><rect x="1" y="1" width="14" height="20" rx="7"/><path class="held" d="M8 1H7a6 6 0 0 0-6 6v2h7Z"/></svg>`;
const keys:Record<'keyboard'|'gamepad',Record<ControlAction,string[]>>={
 keyboard:{move:['A','D'],swim:['Shift'],jump:['Space'],fire:[mouse('Left')],bomb:['E'],turn:['Q','F']},
 gamepad:{move:['L'],swim:['ZL'],jump:['B'],fire:['ZR'],bomb:['R'],turn:['Y','A']}
};
const caps=(list:string[])=>list.map(key=>`<kbd>${key}</kbd>`).join('');

function dockMarkup({mode,square}:ControlsState){
 const pad=mode==='gamepad';
 const actions=(['move','swim','jump','fire','bomb'] as ControlAction[]).concat(square?['turn']:[]);
 return actions.map(action=>`<div class="control" data-action="${action}">
  <span class="control-blob"><svg viewBox="0 0 24 24" aria-hidden="true">${icons[action]}</svg></span>
  <span class="control-keys">${pad&&action==='move'?'<kbd class="stick">L</kbd>':caps(keys[pad?'gamepad':'keyboard'][action])}</span>
  <span class="control-name">${names[action]}</span></div>`).join('')+
  `<button type="button" class="control-more" title="Pause and show every control"><kbd>${pad?'+':'Esc'}</kbd><span>All controls</span></button>`;
}

function keyboardChart({square,liveStyle}:ControlsState){
 const group=(title:string,rows:[string,string][])=>`<section><h3>${title}</h3><dl>${rows.map(([key,does])=>`<div><dt>${key}</dt><dd>${does}</dd></div>`).join('')}</dl></section>`;
 const or='<i>or</i>';
 return '<div class="key-chart">'+
  group('Move',[
   [caps(['A','D'])+or+caps(['←','→']),'Run'],
   [caps(['W','S'])+or+caps(['↑','↓']),'Swim up and down walls'],
   [caps(['Left Shift']),'Swim in your ink'],
   [caps(['Space'])+or+caps(['Right Shift']),'Jump. Hold on an inked wall to surge']])+
  group('Ink',[
   ['<kbd>Mouse</kbd>','Aim'],
   [`<kbd>${mouse('Left')}</kbd>`+or+caps(['Enter']),'Fire'],
   [caps(['E'])+or+caps(["'"]),'Hold to aim a bomb, release to throw']])+
  group('View',[
   ...(square?[[caps(['Q','F']),'Turn the room'] as [string,string]]:[]),
   [caps(['C']),'Closer camera'],
   ...(liveStyle?[[caps(['V']),'Next render look'] as [string,string]]:[]),
   [caps(['T']),'Tuning panel']])+
  group('Lab',[[caps(['R']),'Back to checkpoint'],[caps(['Esc']),'Pause']])+'</div>';
}

/** A Pro Controller with each button named. Held buttons light up. */
function padChart({square,liveStyle}:ControlsState){
 const button=(id:string,x:number,y:number,r=12)=>`<g class="pad-button" data-pad="${id}"><circle cx="${x}" cy="${y}" r="${r}"/><text x="${x}" y="${y+4}">${id}</text></g>`;
 const label=(id:string,does:string,side:'left'|'right',y:number,line:string)=>{
  const right=side==='right',x=right?590:130;
  return `<g class="pad-label" data-pad="${id}"><path d="${line}"/><text x="${x}" y="${y}" text-anchor="${right?'start':'end'}">${does}</text></g>`;
 };
 const dpad=!square;
 return `<svg class="pad-chart" viewBox="-30 0 780 300" role="img" aria-label="Controller layout">
  <g class="pad-shell">
   <path class="body" d="M238 68c40-9 204-9 244 0 34 7 47 40 58 88 12 53 22 104 4 121-19 17-42-2-60-28-15-21-27-32-46-32H282c-19 0-31 11-46 32-18 26-41 45-60 28-18-17-8-68 4-121 11-48 24-81 58-88Z"/>
  </g>
  <rect class="pad-spare" x="211" y="50" width="52" height="14" rx="6"/>
  <g class="pad-button" data-pad="ZL"><rect x="205" y="26" width="58" height="20" rx="9"/><text x="234" y="40">ZL</text></g>
  <g class="pad-button" data-pad="ZR"><rect x="457" y="26" width="58" height="20" rx="9"/><text x="486" y="40">ZR</text></g>
  <g class="pad-button" data-pad="R"><rect x="457" y="50" width="52" height="14" rx="6"/><text x="483" y="61">R</text></g>
  <g class="pad-button" data-pad="LS"><circle cx="240" cy="118" r="25"/><circle class="cap" cx="240" cy="118" r="16"/><text x="240" y="122">L</text></g>
  <g class="pad-button" data-pad="RS"><circle cx="424" cy="180" r="25"/><circle class="cap" cx="424" cy="180" r="16"/><text x="424" y="184">R</text></g>
  <path class="dpad" data-off="${!dpad}" d="M289 158h14v14h14v14h-14v14h-14v-14h-14v-14h14Z"/>
  ${button('−',314,98,8)}${button('+',406,98,8)}
  ${button('X',480,94)}${button('Y',456,118)}${button('A',504,118)}${button('B',480,142)}
  ${label('ZL','Swim','left',40,'M138 36H203')}
  ${label('LS','Move and climb','left',122,'M138 118H213')}
  ${liveStyle?label('L3','Press for next look','left',148,'M138 144H190L221 134'):''}
  ${dpad?label('D','↑ shoulder  ↓ directional','left',214,'M138 210H262L284 193')+label('D','← → orbit the camera','left',232,'M0 0'):''}
  ${label('−','Back to checkpoint','left',84,'M138 80H288L306 92')}
  ${label('ZR','Fire','right',39,'M517 35H582')}
  ${label('R','Hold to aim a bomb','right',62,'M511 58H582')}
  ${label('X',square?'Side, top or ¾ view':liveStyle?'Swap weapon':'','right',88,square||liveStyle?'M493 90L500 84H582':'M0 0')}
  ${label('A',square?'Turn right':'','right',122,square?'M518 118H582':'M0 0')}
  ${label('B','Jump, surge up walls','right',156,'M493 146L505 152H582')}
  ${label('RS','Aim','right',190,'M451 186H582')}
  ${label('R3','Press for next ink style','right',214,'M443 200L455 210H582')}
  <g class="pad-label" data-pad="Y"><path d="M444 122 378 146V262"/><text x="378" y="280" text-anchor="middle">${square?'Turn left':'Reset camera'}</text></g>
  <g class="pad-label" data-pad="+"><path d="M406 88V22"/><text x="400" y="16" text-anchor="middle">Pause</text></g>
 </svg>`;
}

export function createControlsHud(dock:HTMLElement,chart:HTMLElement,openAll:()=>void){
 let shown='';
 dock.addEventListener('click',event=>{
  if(!(event.target as HTMLElement).closest('.control-more'))return;
  (document.activeElement as HTMLElement|null)?.blur();
  openAll();
 });
 return {
  update(state:ControlsState){
   dock.hidden=chart.hidden=state.mode==='touch';
   if(state.mode==='touch')return;
   const key=[state.mode,state.square,state.liveStyle].join();
   if(key!==shown){
    shown=key;
    dock.innerHTML=dockMarkup(state);
    chart.innerHTML=state.mode==='gamepad'?padChart(state):keyboardChart(state);
   }
   for(const control of Array.from(dock.querySelectorAll<HTMLElement>('.control'))){
    const action=control.dataset.action as ControlAction;
    control.dataset.active=String(!!state.active[action]);
    control.dataset.off=String(action==='turn'?state.turnLocked:action==='bomb'&&!state.bombReady);
   }
   if(state.mode==='gamepad')for(const part of Array.from(chart.querySelectorAll<SVGElement>('[data-pad]')))
    part.dataset.active=String(!!state.pad[part.dataset.pad!]);
  }
 };
}
