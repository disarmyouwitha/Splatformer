import test from 'node:test';
import assert from 'node:assert/strict';
import {block,level,paint,sample,player,step,hitBlock,friendlyWallContact,isSquidRolling,advanceWallCoat,HALF} from '../src/physics.ts';
import {DEFAULT_PHYSICS} from '../src/physics-tuning.ts';
const neutral={move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
const run=(p:ReturnType<typeof player>,bs:ReturnType<typeof level>,seconds:number,input=neutral)=>{for(let i=0;i<seconds*120;i++)step(p,input,bs,1/120)};
test('paint is local, overwriteable, and shared by collision queries',()=>{const b=block(0,0,4,2);paint(b,'left',1,.4);assert.equal(sample(b,'left',1),1);assert.equal(sample(b,'top',1),0);paint(b,'left',1,.4,2);assert.equal(sample(b,'left',1),2);assert.equal(hitBlock([b],-2,1,2,1)?.face,'left');});
test('fluid acceleration and momentum jump cross the runway gap',()=>{const bs=level(),p=player(2,0);run(p,bs,.1);run(p,bs,1,{...neutral,move:1,fluid:true});assert.ok(p.vx>12);while(p.x<14&&p.ground)step(p,{...neutral,move:1,fluid:true},bs,1/120);step(p,{...neutral,move:1,fluid:true,jumpPressed:true},bs,1/120);run(p,bs,.85,{...neutral,move:1,fluid:true});assert.ok(p.x>21);run(p,bs,.5,{...neutral,move:1,fluid:true});assert.ok(p.y>=0);});
test('painted wall attaches, charges and surges above the lip',()=>{const b=block(4,-2,4,8);paint(b,'left',4,10);const ground=block(-8,-2,12,2);const bs=[ground,b];const p=player(3.61,0);run(p,bs,.04,{...neutral,fluid:true,move:1,up:true});run(p,bs,.6,{...neutral,fluid:true,move:1,up:true});assert.ok(p.y>1.5);run(p,bs,.75,{...neutral,fluid:true,up:true,jump:true});assert.ok(p.charge>.9);step(p,{...neutral,fluid:true,up:true,jumpReleased:true},bs,1/120);assert.ok(p.vy>18);run(p,bs,.7,{...neutral,fluid:true,up:true,move:1});assert.ok(p.y>6);});
test('unpainted wall does not grant wall swimming',()=>{const b=block(4,-2,4,8), ground=block(-8,-2,12,2),p=player(3.61,0);run(p,[ground,b],.8,{...neutral,fluid:true,up:true,move:1});assert.ok(p.y<.1);});
test('a fall flags player for reconstitution',()=>{const p=player(0,0);run(p,[],1.2);assert.equal(p.dead,true);});

test('releasing a charged surge away from either wall follows the full roll arc',()=>{
 for(const face of ['left','right'] as const){
  const b=block(face==='left'?4:-4,-2,4,8);paint(b,face,4,12);
  const away=face==='left'?-1:1,p=player(face==='left'?3.61:.39,2);p.fluid=true;p.wall={b,face};p.charge=1;
  step(p,{...neutral,move:away,fluid:true,jumpReleased:true},[b],1/120);
  assert.equal(p.vx,away*DEFAULT_PHYSICS.wallRollVelocity);
  assert.ok(isSquidRolling(p)&&p.surgeFlight>0);
  const start=2;
  let peak=p.y;
  for(let i=0;i<90&&p.y>=start;i++){
   step(p,{...neutral,move:-away,fluid:true},[b],1/120);
   peak=Math.max(peak,p.y);
   assert.equal(p.vx,away*DEFAULT_PHYSICS.wallRollVelocity);
  }
  assert.ok(Math.abs(peak-start-DEFAULT_PHYSICS.rollJumpHeight)<.05);
  assert.ok(p.surgeArmor>0);
 }
});
test('movement controls facing and left boundary is solid and paintable',()=>{
 const bs=level(),p=player(1,0);run(p,bs,.1);
 run(p,bs,2,{...neutral,move:-1});assert.equal(p.facing,-1);assert.ok(p.x>=-4+.39-.02);assert.ok(!p.dead);
 run(p,bs,.1,{...neutral,move:1});assert.equal(p.facing,1);
 const b=bs.at(-1)!;assert.equal(b.paintable,true);assert.equal(hitBlock(bs,0,3,-5,3)?.face,'right');
});

test('holding toward an inked wall transitions directly from ground swim to wall climb on both sides',()=>{
 for(const face of ['left','right'] as const){
  const dir=face==='left'?1:-1;
  const wall=block(face==='left'?4:-6,-2,2,9),ground=block(-12,-2,24,2);
  paint(ground,'top',12,20);paint(wall,face,5,10);
  const p=player(face==='left'?1:-1,0);
  run(p,[ground,wall],.05);
  run(p,[ground,wall],1.25,{...neutral,fluid:true,move:dir});
  assert.ok(p.y>1.5,face+' should climb with horizontal input only');
  assert.ok(p.wall);
 }
});
test('holding toward an unpainted wall cannot climb it; down still overrides auto climb',()=>{
 const wall=block(4,-2,4,9),ground=block(-8,-2,12,2),p=player(2,0);
 const bs=[ground,wall];run(p,bs,.8,{...neutral,fluid:true,move:1});assert.ok(p.y<.1);
 paint(wall,'left',4,10);run(p,bs,.6,{...neutral,fluid:true,move:1});const high=p.y;assert.ok(high>1.5);
 run(p,bs,.25,{...neutral,fluid:true,move:1,down:true});assert.ok(p.y<high-.5);
});

test('a fast reverse jump on friendly ink rolls into a backward arc with temporary armor',()=>{
 const floor=block(-30,-2,60,2);paint(floor,'top',30,40);
 for(const dir of [1,-1]){
  const p=player(0,0);
  run(p,[floor],.1);
  run(p,[floor],.55,{...neutral,fluid:true,move:dir});
  assert.ok(Math.abs(p.vx)>12);
  // A brief reversal before pressing jump is tolerated while momentum is high.
  run(p,[floor],.06,{...neutral,fluid:true,move:-dir});
  step(p,{...neutral,fluid:true,move:-dir,jumpPressed:true},[floor],1/120);
  assert.ok(p.vx*dir < -8);
  assert.ok(p.vy>6);
  assert.ok(p.rollTime>0&&p.rollArmor>0&&!p.ground);
  const x=p.x,y=p.y;
  run(p,[floor],.15,{...neutral,fluid:true,move:-dir});
  assert.ok((p.x-x)*dir < -1&&p.y>y);
  assert.ok(p.rollArmor>0);
  run(p,[floor],.19,{...neutral,fluid:true,move:-dir});
  assert.equal(p.rollArmor,0);
  assert.ok(p.rollTime>0);
  run(p,[floor],.65,{...neutral,fluid:true,move:-dir});
  assert.equal(p.rollTime,0);
  assert.ok(p.ground);
 }
});

test('the stick can turn against roll momentum on landing, animation end, or pop-out',()=>{
 const floor=block(-30,-2,60,2);paint(floor,'top',30,40);
 const dt=1/120;
 for(const direction of [-1,1]){
  for(const exit of ['landing','animation','pop-out']){
   const p=player();p.ground=floor;p.fluid=true;p.vx=13*direction;
   const tuning=exit==='landing'?{...DEFAULT_PHYSICS,rollJumpHeight:.44}:DEFAULT_PHYSICS;
   step(p,{...neutral,fluid:true,move:-direction,jumpPressed:true},[floor],dt,tuning);
   assert.equal(isSquidRolling(p),true);
   const momentum=p.vx;
   const turn={...neutral,fluid:true,move:.85*direction};
   if(exit==='pop-out'){
    step(p,{...turn,fluid:false},[floor],dt,tuning);
    assert.equal(p.vx,momentum);
   }else{
    for(let i=0;i<85&&isSquidRolling(p);i++){
     assert.equal(p.facing,-direction,'the active squid roll follows its launch');
     step(p,turn,[floor],dt,tuning);
    }
    assert.equal(!!p.ground,exit==='landing');
   }
   assert.equal(isSquidRolling(p),false);
   assert.equal(p.facing,direction);
   assert.ok(p.vx*direction<-5,'turning leaves the residual roll momentum in place');
   run(p,[floor],.12,{...neutral,fluid:exit!=='pop-out'});
   assert.equal(p.facing,direction,'releasing the stick keeps the exit facing');
  }
 }
});

test('ordinary jumps, slow reversals, enemy ink and exposed fluid do not trigger a roll',()=>{
 const floor=block(-20,-2,40,2);
 paint(floor,'top',20,30);
 const attempt=(speed:number,move:number,fluid:boolean)=>{
  const p=player();p.ground=floor;p.fluid=fluid;p.vx=speed;
  step(p,{...neutral,fluid,move,jumpPressed:true},[floor],1/120);
  assert.equal(p.rollTime,0);assert.equal(p.rollArmor,0);
 };
 attempt(13,1,true);
 attempt(4,-1,true);
 attempt(13,-1,false);
 paint(floor,'top',20,30,2);
 attempt(13,-1,true);
});

test('releasing fluid form cancels roll armor but preserves the launch direction',()=>{
 const floor=block(-20,-2,40,2);paint(floor,'top',20,30);
 const p=player();p.ground=floor;p.fluid=true;p.vx=13;
 step(p,{...neutral,fluid:true,move:-1,jumpPressed:true},[floor],1/120);
 assert.ok(p.rollArmor>0);
 step(p,{...neutral,fluid:false},[floor],1/120);
 assert.equal(p.rollArmor,0);
 assert.ok(p.rollTime>0&&p.vx<0&&p.facing===-1);
 run(p,[floor],.8,{...neutral,fluid:false});
 assert.ok(p.ground&&p.facing===-1);
});

test('a reverse flick remains eligible while braking, including a partial analog tilt',()=>{
 const floor=block(-30,-2,60,2);paint(floor,'top',30,40);
 const p=player();p.ground=floor;p.fluid=true;p.vx=7;
 // The flick begins at speed, but a slightly delayed B press should still roll.
 run(p,[floor],.15,{...neutral,fluid:true,move:-.8});
 assert.ok(p.vx<5.5);
 step(p,{...neutral,fluid:true,move:-.4,jumpPressed:true},[floor],1/120);
 assert.ok(p.rollTime>0&&p.rollArmor>0&&p.vx<=-8.5);
});

test('reversing after a normal jump has left friendly ink cannot activate a roll',()=>{
 const floor=block(-30,-2,60,2);paint(floor,'top',30,40);
 const p=player();p.ground=floor;p.fluid=true;p.vx=10;
 step(p,{...neutral,fluid:true,move:1,jumpPressed:true},[floor],1/120);
 assert.ok(!p.ground&&p.rollTime===0);
 run(p,[floor],.08,{...neutral,fluid:true,move:1});
 step(p,{...neutral,fluid:true,move:-1},[floor],1/120);
 assert.equal(p.rollTime,0);assert.equal(p.rollArmor,0);assert.ok(!p.ground);
});

test('rolls cannot be pre-queued but a new reverse jump works immediately on friendly ground',()=>{
 const floor=block(-100,-2,200,2);paint(floor,'top',100,150);
 const p=player();p.ground=floor;p.fluid=true;p.vx=13;
 step(p,{...neutral,fluid:true,move:-1,jumpPressed:true},[floor],1/120);
 assert.ok(p.rollArmor>0);
 run(p,[floor],.43,{...neutral,fluid:true,move:-1});
 assert.ok(!p.ground);
 step(p,{...neutral,fluid:true,move:1,jumpPressed:true,jump:true},[floor],1/120);
 while(!p.ground)step(p,{...neutral,fluid:true,move:-1,jump:true},[floor],1/120);
 assert.equal(p.rollTime,0);
 assert.ok(p.vx<-5.5);
 // A fresh reverse jump on the first grounded simulation step is eligible.
 step(p,{...neutral,fluid:true,move:1,jumpPressed:true},[floor],1/120);
 assert.ok(p.rollTime>0&&p.rollArmor>0&&p.vx>5.5);
});

test('holding jump without a new press does not automatically chain a roll',()=>{
 const floor=block(-30,-2,60,2);paint(floor,'top',30,40);
 const p=player();p.ground=floor;p.fluid=true;p.vx=13;
 step(p,{...neutral,fluid:true,move:-1,jump:true,jumpPressed:true},[floor],1/120);
 run(p,[floor],.43,{...neutral,fluid:true,move:-1,jump:true});
 run(p,[floor],.5,{...neutral,fluid:true,move:1,jump:true});
 assert.equal(p.rollTime,0);
 assert.equal(p.rollArmor,0);
 assert.ok(p.ground);
});

test('flicking away and pressing jump launches an armored roll off either painted wall',()=>{
 for(const face of ['left','right'] as const){
  const wall=block(face==='left'?4:-4,-2,4,12);
  paint(wall,face,5,12);
  const away=face==='left'?-1:1;
  const p=player(face==='left'?3.61:.39,3);
  p.fluid=true;p.wall={b:wall,face};p.vy=6.7;
  step(p,{...neutral,fluid:true,move:away,jumpPressed:true,jump:true},[wall],1/120);
  assert.ok(p.vx*away===DEFAULT_PHYSICS.wallRollVelocity&&p.vy>7);
  assert.ok(p.rollTime>0&&p.rollArmor>0&&!p.ground);
  const x=p.x;
  run(p,[wall],.2,{...neutral,fluid:true,move:away});
  assert.ok((p.x-x)*away>1);
 }
});

test('wall roll requires painted wall contact, and B before flick works only while attached',()=>{
 const wall=block(4,-2,4,12);
 paint(wall,'left',5,12);
 const prepare=()=>{
  const p=player(3.61,3);p.fluid=true;p.wall={b:wall,face:'left'};p.vy=6.7;return p;
 };
 const a=prepare();
 run(a,[wall],.09,{...neutral,fluid:true,move:-1});
 assert.equal(a.wall,null);
 step(a,{...neutral,fluid:true,move:-1,jumpPressed:true,jump:true},[wall],1/120);
 assert.equal(a.rollTime,0);
 assert.equal(a.rollArmor,0);
 const b=prepare();
 step(b,{...neutral,fluid:true,move:1,jumpPressed:true,jump:true},[wall],1/120);
 run(b,[wall],.065,{...neutral,fluid:true,move:1,jump:true});
 step(b,{...neutral,fluid:true,move:-1,jump:true},[wall],1/120);
 assert.ok(b.rollTime>0&&b.vx<0);
});

test('unpainted wall and runner form cannot grant a wall roll',()=>{
 const wall=block(4,-2,4,12);
 const p=player(3.61,3);p.fluid=true;p.wall={b:wall,face:'left'};
 step(p,{...neutral,fluid:true,move:-1,jumpPressed:true},[wall],1/120);
 assert.equal(p.rollTime,0);
 paint(wall,'left',5,12);
 const runner=player(3.61,3);runner.wall={b:wall,face:'left'};
 step(runner,{...neutral,move:-1,jumpPressed:true},[wall],1/120);
 assert.equal(runner.rollTime,0);
});

test('charged surge grants one second of armor when cresting, and the armor survives changing form',()=>{
 const wall=block(4,-2,4,8);paint(wall,'left',5,12);
 const p=player(3.61,3);
 p.fluid=true;p.wall={b:wall,face:'left'};p.charge=1;
 step(p,{...neutral,fluid:true,move:1,jumpReleased:true},[wall],1/120);
 assert.equal(p.surgeArmor,0);
 assert.ok(p.surgeCrest!==null);
 for(let i=0;i<120&&p.surgeArmor===0;i++)step(p,{...neutral,fluid:true,move:1},[wall],1/120);
 assert.ok(p.y>=6&&p.surgeArmor>.99);
 run(p,[wall],.5,{...neutral,move:1});
 assert.ok(p.surgeArmor>.45&&p.surgeArmor<.55);
 run(p,[wall],.6,{...neutral,move:1});
 assert.equal(p.surgeArmor,0);
});


test('wall swimming returns to its default speed and short B taps do not boost it',()=>{
 const wall=block(4,-2,4,26);
 paint(wall,'left',10,20);
 const p=player(3.61,3);p.fluid=true;p.wall={b:wall,face:'left'};
 const toward={...neutral,fluid:true,move:1};
 run(p,[wall],.24,toward);
 assert.equal(p.vy,6.7);
 const defaultSpeed=p.vy;
 for(let i=0;i<3;i++){
  step(p,{...toward,jump:true,jumpPressed:true},[wall],1/120);
  run(p,[wall],.07,{...toward,jump:true});
  step(p,{...toward,jumpReleased:true},[wall],1/120);
  run(p,[wall],.10,toward);
 }
 assert.equal(p.vy,defaultSpeed);
 assert.equal(p.surgeCrest,null);
});

test('holding B slides slowly down the wall, allows creeping, and keeps surge launch speed',()=>{
 const wall=block(4,-2,4,26);paint(wall,'left',10,20);
 const p=player(3.61,3);p.fluid=true;p.wall={b:wall,face:'left'};
 const toward={...neutral,fluid:true,move:1};
 run(p,[wall],.20,toward);
 const y=p.y;
 run(p,[wall],.4,{...toward,jump:true});
 assert.ok(p.y-y<-.1&&p.y-y>-.25);
 assert.equal(p.vy,-.45);
 const bracedY=p.y;
 run(p,[wall],.24,{...toward,jump:true,up:true});
 assert.ok(p.y-bracedY>.05&&p.y-bracedY<.3);
 const strength=p.charge;
 step(p,{...toward,jumpReleased:true},[wall],1/120);
 assert.equal(p.vy,10+11*strength);
 assert.ok(p.surgeCrest!==null);
});


test('a cached reversal cannot activate a roll after falling off the inked floor',()=>{
 const floor=block(-4,-2,4,2);paint(floor,'top',2,4);
 const p=player(.6,1);p.fluid=true;p.vx=10;
 p.rollInput.reverseSpeed=10;p.rollInput.reverseTime=.2;
 step(p,{...neutral,fluid:true,move:-1,jumpPressed:true},[floor],1/120);
 assert.equal(p.rollTime,0);
 assert.equal(p.rollArmor,0);
 assert.equal(p.rollInput.reverseTime,0);
});


test('wall swimming requires direct contact with a friendly painted wall segment',()=>{
 const wall=block(4,-2,4,10);
 paint(wall,'left',3,.6);
 const p=player(3.61,1);
 p.fluid=true;p.wall={b:wall,face:'left'};
 assert.equal(friendlyWallContact(p),true);
 p.x-=.04;
 assert.equal(friendlyWallContact(p),false);
 step(p,{...neutral,fluid:true,up:true},[wall],1/120);
 assert.ok(p.vy<=0);
 p.x=3.61;p.y=5;p.wall={b:wall,face:'left'};
 assert.equal(friendlyWallContact(p),false);
 paint(wall,'left',9.8,.6);
 p.y=8.02;
 assert.equal(friendlyWallContact(p),false);
});

test('the surge keeps its charge speed and halves the additional jump height at the ledge',()=>{
 const wall=block(4,-2,4,8);paint(wall,'left',5,12);
 const p=player(3.61,3);p.fluid=true;p.wall={b:wall,face:'left'};p.charge=1;
 step(p,{...neutral,fluid:true,move:1,jumpReleased:true},[wall],1/120);
 assert.equal(p.vy,21);
 let incoming=0;
 while(p.surgeCrest!==null){
  incoming=p.vy;
  step(p,{...neutral,fluid:true,move:1},[wall],1/120);
 }
 assert.ok(p.y>=6&&p.surgeArmor>.99);
 assert.ok(Math.abs(p.vy-incoming*Math.SQRT1_2)<.25);
 const crestY=p.y,crestSpeed=p.vy;
 let highest=p.y;
 while(p.vy>0){
  step(p,{...neutral,fluid:true,move:1},[wall],1/120);
  highest=Math.max(highest,p.y);
 }
 assert.ok(Math.abs(highest-crestY-crestSpeed*crestSpeed/44)<.25);
});

test('releasing the movement stick while swimming keeps actual momentum facing through emergence',()=>{
 const floor=block(-30,-2,60,2);paint(floor,'top',30,40);
 for(const direction of [-1,1]){
  const p=player(0,0);p.ground=floor;
  run(p,[floor],.55,{...neutral,fluid:true,move:direction});
  // A short opposite flick or joystick rebound changes requested direction
  // without having enough time to reverse the swimmer’s momentum.
  step(p,{...neutral,fluid:true,move:-direction},[floor],1/120);
  assert.equal(p.facing,-direction);assert.ok(p.vx*direction>0);
  step(p,{...neutral,fluid:true},[floor],1/120);
  assert.equal(p.facing,direction);
  run(p,[floor],.6,{...neutral,fluid:true});
  step(p,neutral,[floor],1/120);
  assert.equal(p.facing,direction);assert.equal(p.fluid,false);
 }
});

test('direct ink splash stops at a covered wall seam',()=>{
 const deck=block(0,-2,4,2),wall=block(4,-2,2,8);
 paint(wall,'left',2.4,1.5,2,[deck,wall]);
 assert.equal(sample(wall,'left',1.8),0);
 assert.equal(sample(wall,'left',2.6),2);
 paint(deck,'right',1,1,1,[deck,wall]);
 assert.ok(deck.ink.right.every(c=>c===0));
});

test('enemy ink reduces takeoff height by 30% in either form',()=>{
 const floor=block(0,-2,12,2);
 paint(floor,'top',3,1,2);
 paint(floor,'top',9,1,1);
 for(const fluid of [false,true]){
  for(const x of [3,6,9]){
   const p=player(x,0);p.ground=floor;
   step(p,{...neutral,fluid,jump:true,jumpPressed:true},[floor],1/120);
   const launch=p.vy+DEFAULT_PHYSICS.gravity/120;
   const height=launch**2/(2*DEFAULT_PHYSICS.gravity);
   const normal=fluid&&x===9?DEFAULT_PHYSICS.swimJumpHeight:DEFAULT_PHYSICS.jumpHeight;
   assert.ok(Math.abs(height-normal*(x===3?.7:1))<1e-6);
  }
 }
});

test('enemy ink limits travel but allows air steering in both forms',()=>{
 const floor=block(0,-2,12,2);
 paint(floor,'top',6,2,2);
 for(const fluid of [false,true]){
  for(const move of [-1,1]){
   const p=player(6,0);p.ground=floor;p.vx=move*6.4;
   const input={...neutral,move,fluid,jump:true};
   step(p,{...input,jumpPressed:true},[floor],1/120);
   assert.equal(p.ground,null);
   for(let i=0;i<120&&!p.ground;i++){
    assert.ok(p.vx*move>0&&Math.abs(p.vx)<=DEFAULT_PHYSICS.runSpeed*.3);
    assert.equal(p.stride,true);
    step(p,input,[floor],1/120);
   }
   assert.equal(p.ground,floor);
   assert.ok((p.x-6)*move>0&&Math.abs(p.x-6)<1.2);
   const turning=player(6,0);turning.ground=floor;
   step(turning,{...input,jumpPressed:true},[floor],1/120);
   run(turning,[floor],.2,{...input,move:-move});
   assert.ok(turning.vx*move<0);
   assert.equal(turning.ground,null);
  }
 }
});

test('enemy ink limits ground movement to 30% and leaving it restores ordinary movement',()=>{
 const floor=block(-80,-2,160,2);paint(floor,'top',80,100,2);
 for(const fluid of [false,true]){
  const p=player(0,0);p.ground=floor;
  run(p,[floor],1,{...neutral,fluid,move:1});
  assert.ok(Math.abs(p.vx-(fluid?.66:1.92))<1e-8);
 }
 const p=player(0,0);p.ground=floor;p.vx=13;p.fluid=true;
 run(p,[floor],.35,{...neutral,fluid:true,move:1});
 assert.ok(p.vx<2);
 paint(floor,'top',80,100,1);
 run(p,[floor],.8,{...neutral,fluid:true,move:1});
 assert.ok(p.vx>12);
});

test('a running start still leaves time for the struggle on a short ink patch',()=>{
 const floor=block(0,-2,16,2);
 paint(floor,'top',6,2,2);
 const p=player(1,0);p.ground=floor;
 let frames=0;
 for(let i=0;i<480;i++){
  if(sample(floor,'top',p.x)===2)frames++;
  else if(frames)break;
  step(p,{...neutral,move:1},[floor],1/120);
 }
 assert.ok(frames/120>1.95&&frames/120<2.05);
});

test('a backward roll catches an inked wall, climbs on neutral and holds still for surge',()=>{
 for(const direction of [-1,1] as const){
  const floor=block(-10,-2,20,2),wall=block(direction===1?2.5:-4.5,0,2,10);
  floor.ink.top.fill(1);
  wall.ink[direction===1?'left':'right'].fill(1);
  const p=player(0,0);p.ground=floor;p.fluid=true;p.vx=-direction*13;
  const swim={...neutral,fluid:true};
  step(p,{...swim,move:direction,jump:true,jumpPressed:true},[floor,wall],1/120);
  assert.ok(isSquidRolling(p));
  for(let i=0;i<48&&p.rollWall===null;i++)step(p,swim,[floor,wall],1/120);
  assert.equal(p.rollWall,wall);
  assert.equal(p.rollTime,0);
  const caught=p.y;
  run(p,[floor,wall],.12,swim);
  assert.ok(p.y>caught+.5);
  const chargingAt=p.y;
  run(p,[floor,wall],.75,{...swim,jump:true});
  assert.equal(p.y,chargingAt);
  assert.ok(p.charge>.9);
  step(p,{...swim,jumpReleased:true},[floor,wall],1/120);
  assert.ok(p.vy>18);
 }
});

test('a backward roll slides off a dry wall without acquiring a climb',()=>{
 const wall=block(3,0,2,6),floor=block(-6,-2,12,2);
 floor.ink.top.fill(1);
 const p=player(0,0);p.ground=floor;p.fluid=true;p.vx=-13;
 step(p,{...neutral,fluid:true,move:1,jumpPressed:true},[floor,wall],1/120);
 run(p,[floor,wall],.8,{...neutral,fluid:true,jump:true});
 assert.equal(p.rollWall,null);
 assert.equal(p.charge,0);
 assert.equal(p.y,0);
});

test('a light jump input holds the stride through a midair reversal and zero velocity',()=>{
 const floor=block(-10,-2,20,2);
 const p=player();
 p.ground=floor;
 step(p,{...neutral,move:.01,jumpPressed:true},[floor],1/120);
 assert.ok(p.stride&&!p.ground);
 step(p,{...neutral,move:-.01},[floor],1/120);
 assert.equal(p.facing,-1);
 assert.ok(p.stride);
 run(p,[floor],.05,neutral);
 assert.equal(p.vx,0);
 assert.ok(p.stride);
 run(p,[floor],1,neutral);
 assert.ok(p.ground&&!p.stride);
});

test('a regular jump input cannot charge or release surge without a surge-eligible input',()=>{
 const wall=block(4,-2,4,14);
 paint(wall,'left',6,8);
 const p=player(3.61,2);
 p.fluid=true;p.wall={b:wall,face:'left'};
 run(p,[wall],.42,{...neutral,fluid:true,up:true,jump:true,surgeHeld:false,surgeReleased:false});
 assert.equal(p.charge,0);
 run(p,[wall],.42,{...neutral,fluid:true,jump:true,surgeHeld:true,surgeReleased:false});
 assert.ok(p.charge>.36);
 step(p,{...neutral,fluid:true,jumpReleased:true,surgeHeld:true,surgeReleased:false},[wall],1/120);
 assert.ok(p.charge>.36&&p.surgeCrest===null);
 step(p,{...neutral,fluid:true,surgeHeld:false,surgeReleased:true},[wall],1/120);
 assert.ok(p.vy>10&&p.surgeCrest!==null);
});

test('green Salmonid ink slows movement and reduces jump height like violet ink',()=>{
 const settings=DEFAULT_PHYSICS;
 const jumpFrom=(owner:number)=>{
  const deck=block(-5,-2,22,2);
  deck.ink.top.fill(owner);
  const p=player(0,0);
  run(p,[deck],.24,{...neutral,move:1});
  const speed=p.vx;
  step(p,{...neutral,move:1,jumpPressed:true},[deck],1/120,settings);
  return {speed,jump:p.vy,inkJump:p.inkJump};
 };
 assert.deepEqual(jumpFrom(3),jumpFrom(2));
 assert.ok(jumpFrom(3).speed<jumpFrom(1).speed);
});

test('holding up extends friendly wall ink one dry cell at a time with a recoil between coats',()=>{
 const wall=block(4,0,3,6);
 wall.ink.left.fill(1,0,5);
 wall.ink.left[10]=2;
 const p=player(4-HALF,1);
 p.fluid=true;p.wall={b:wall,face:'left'};
 let coats=0;
 for(let i=0;i<150;i++){
  step(p,{...neutral,fluid:true,up:true},[wall],1/120);
  if(advanceWallCoat(p,[wall])){
   coats++;
   assert.equal(p.wall,null);
   assert.ok(p.vx<0);
  }
 }
 assert.equal(coats,5);
 assert.deepEqual(wall.ink.left.slice(5,11),[1,1,1,1,1,2]);
 assert.deepEqual([...wall.trail!.left!],[5,6,7,8,9]);
 assert.equal(paint(wall,'left',2.2,.1,1,[wall]),true);
 assert.deepEqual([...wall.trail!.left!],[6,7,8,9]);
 assert.equal(paint(wall,'left',2.2,.1,1,[wall]),false);
 assert.ok(p.y>3&&p.ink<100);
});

test('a slow falling squid catches a nearby inked lip while a fast fall or dry wall does not',()=>{
 for(const [owner,fall,catchable] of [[1,-.9,true],[1,-6,false],[0,-.9,false]] as const){
  const wall=block(4,0,3,4);
  wall.ink.left.fill(owner);
  const p=player(4-HALF-.15,3.61);
  p.fluid=true;p.vy=fall;
  step(p,{...neutral,fluid:true},[wall],1/120);
  assert.equal(p.wall?.b===wall,catchable);
  if(catchable)assert.ok(p.vy>=-.52);
 }
});

test('a squid can jump just after leaving a ledge and roll just after cresting an inked wall',()=>{
 const floor=block(0,-2,4,2);
 const jumper=player(4.35,0);
 jumper.fluid=true;jumper.ground=floor;jumper.vx=2.2;
 run(jumper,[floor],5/120,{...neutral,fluid:true,move:1});
 assert.equal(jumper.ground,null);
 step(jumper,{...neutral,fluid:true,move:1,jump:true,jumpPressed:true},[floor],1/120);
 assert.ok(jumper.vy>7);

 const wall=block(4,0,3,4);
 wall.ink.left.fill(1);
 const roller=player(4-HALF,3.92);
 roller.fluid=true;roller.wall={b:wall,face:'left'};
 run(roller,[wall],2/120,{...neutral,fluid:true,move:1,up:true});
 assert.equal(roller.wall,null);
 step(roller,{...neutral,fluid:true,move:-1,jump:true,jumpPressed:true},[wall],1/120);
 assert.ok(isSquidRolling(roller)&&roller.vx<0);
});

test('a squid swims through a painted low opening in either direction',()=>{
 for(const move of [-1,1])for(const gap of [.5,.82]){
  const floor=block(-10,-2,20,2),ledge=block(-2,gap,4,1);
  paint(floor,'top',10,20);
  paint(ledge,'left',.5,1);paint(ledge,'right',.5,1);
  const p=player(-3*move,0);
  p.ground=floor;
  run(p,[floor,ledge],.8,{...neutral,move,fluid:true});
  assert.ok(p.x*move>2);
  assert.equal(p.y,0);
 }
});

test('top-only shapes let both forms cross painted sides and jump through to land',()=>{
 for(const fluid of [true,false]){
  const floor=block(-10,-1,30,1),roof=block(0,0,12,1);
  roof.topOnly=true;
  paint(roof,'left',.5,1);
  const p=player(-1,0);
  p.ground=floor;
  run(p,[floor,roof],.8,{...neutral,move:1,fluid});
  assert.ok(p.x>0);
  assert.equal(p.wall,null);
  assert.equal(p.ground,floor);
  step(p,{...neutral,fluid,jumpPressed:true},[floor,roof],1/120);
  run(p,[floor,roof],.9,{...neutral,fluid});
  assert.equal(p.ground,roof);
  assert.equal(p.y,1);
 }
});

test('top-only walls require upward swim input and friendly ink, and release on horizontal input',()=>{
 for(const dir of [1,-1]){
  const floor=block(-10,-1,24,1),roof=block(0,0,4,5);
  roof.topOnly=true;
  paint(floor,'top',10,24);
  const face=dir===1?'left':'right';
  const tuning={...DEFAULT_PHYSICS,climbTopOnly:1,strictTopOnlyClimb:1};
  for(const owner of [0,2,1]){
   if(owner)paint(roof,face,2.5,6,owner);
   const p=player(dir===1?-1:5,0);
   p.ground=floor;
   const input={...neutral,fluid:true,move:dir,up:true};
   for(let i=0;i<60;i++)step(p,input,[floor,roof],1/120,tuning);
   if(owner!==1){assert.equal(p.y,0);assert.equal(p.wall,null);continue;}
   assert.ok(p.y>1);
   assert.equal(p.wall?.face,face);
   for(let i=0;i<160;i++)step(p,{...input,up:false},[floor,roof],1/120,tuning);
   assert.equal(p.wall,null);
   assert.ok(dir===1?p.x>4:p.x<0);
   const straight=player(dir===1?-HALF:4+HALF,0);
   straight.ground=floor;
   for(let i=0;i<60;i++)step(straight,{...input,move:0},[floor,roof],1/120,tuning);
   assert.equal(straight.y,0);
   assert.equal(straight.wall,null);
  }
 }
});

test('a passing squid can grab a painted top-only side and charge and release with a neutral stick',()=>{
 const tuning={...DEFAULT_PHYSICS,climbTopOnly:1};
 for(const dir of [1,-1]){
  const floor=block(-10,-1,24,1),roof=block(0,0,4,7);
  roof.topOnly=true;
  paint(floor,'top',10,24);
  paint(roof,dir===1?'left':'right',3.5,8);
  const p=player(dir===1?-1:5,0);
  p.ground=floor;
  const tick=(input:Partial<Parameters<typeof step>[1]>)=>step(p,{...neutral,fluid:true,...input},[floor,roof],1/120,tuning);
  for(let i=0;i<120&&Math.abs(p.x-(dir===1?0:4))>HALF/2;i++)tick({move:dir});
  assert.equal(p.wall,null);
  tick({up:true,move:dir});
  assert.equal(p.wall?.b,roof);
  for(let i=0;i<20;i++)tick({up:true,move:dir});
  for(let i=0;i<64;i++)tick({jump:true,jumpPressed:i===0});
  assert.ok(p.charge>.7);
  tick({jumpReleased:true});
  assert.equal(p.surgeCrest,7);
  for(let i=0;i<60;i++)tick({});
  assert.ok(p.y>7);
  assert.ok(p.surgeArmor>0);
 }
});

test('a charge retains its starting face across overlapping painted walls',()=>{
 const first=block(0,0,4,6),other=block(0,0,4,10);
 for(const b of [first,other])paint(b,'left',3,8);
 const p=player(-HALF,3);
 p.fluid=true;
 p.wall={b:first,face:'left'};
 const input={...neutral,fluid:true,jump:true};
 for(let i=0;i<90;i++)step(p,input,[first,other],1/120);
 assert.equal(p.wall?.b,first);
 assert.ok(p.y<3&&p.charge===1);
 step(p,{...input,jump:false,jumpReleased:true},[first,other],1/120);
 assert.equal(p.surgeCrest,6);
});
test('the strict top-only climb setting requires the upward stick threshold',()=>{
 const floor=block(-5,-1,10,1),wall=block(0,0,4,4);
 wall.topOnly=true;
 paint(wall,'left',2,4);
 const p=player(-HALF,0);
 p.ground=floor;
 const tuning={...DEFAULT_PHYSICS,climbTopOnly:1,strictTopOnlyClimb:1};
 const input={...neutral,fluid:true,up:true,move:.9,climbUp:false};
 step(p,input,[floor,wall],1/120,tuning);
 assert.equal(p.wall,null);
 step(p,{...input,climbUp:true},[floor,wall],1/120,tuning);
 assert.equal(p.wall?.b,wall);
 assert.ok(p.y>0);
});

test('strict top-only climbs require steering into the wall',()=>{
 for(const dir of [-1,1]){
  const floor=block(-10,-1,24,1),wall=block(0,0,4,6);
  wall.topOnly=true;
  const face=dir===1?'left':'right';
  wall.ink[face].fill(1);
  const p=player(dir===1?-.2:4.2,0);
  p.ground=floor;
  const input={...neutral,fluid:true,up:true,move:-dir};
  const tuning={...DEFAULT_PHYSICS,strictTopOnlyClimb:1};
  step(p,input,[floor,wall],1/120,tuning);
  assert.equal(p.wall,null);
  step(p,{...input,move:0},[floor,wall],1/120,tuning);
  assert.equal(p.wall,null);
  step(p,{...input,move:dir},[floor,wall],1/120,tuning);
  assert.equal(p.wall?.b,wall);
  step(p,input,[floor,wall],1/120,tuning);
  assert.equal(p.wall,null);
 }
});

test('default top-only climbs accept Up alone and shallow Up while moving away',()=>{
 for(const move of [0,-1]){
  const floor=block(-10,-1,24,1),wall=block(0,0,4,6);
  wall.topOnly=true;
  wall.ink.left.fill(1);
  const p=player(-HALF,0);
  p.ground=floor;
  const input={...neutral,fluid:true,up:true,climbUp:false,move};
  for(let i=0;i<15;i++)step(p,input,[floor,wall],1/120);
  assert.equal(p.wall?.b,wall);
  assert.ok(p.y>0);
 }
});
