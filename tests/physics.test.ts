import test from 'node:test';
import assert from 'node:assert/strict';
import {block,level,paint,sample,player,step,hitBlock} from '../src/physics.ts';
const neutral={move:0,up:false,down:false,fluid:false,jump:false,jumpPressed:false,jumpReleased:false};
const run=(p:ReturnType<typeof player>,bs:ReturnType<typeof level>,seconds:number,input=neutral)=>{for(let i=0;i<seconds*120;i++)step(p,input,bs,1/120)};
test('paint is local, overwriteable, and shared by collision queries',()=>{const b=block(0,0,4,2);paint(b,'left',1,.4);assert.equal(sample(b,'left',1),1);assert.equal(sample(b,'top',1),0);paint(b,'left',1,.4,2);assert.equal(sample(b,'left',1),2);assert.equal(hitBlock([b],-2,1,2,1)?.face,'left');});
test('fluid acceleration and momentum jump cross the runway gap',()=>{const bs=level(),p=player(2,0);run(p,bs,.1);run(p,bs,1,{...neutral,move:1,fluid:true});assert.ok(p.vx>12);while(p.x<14&&p.ground)step(p,{...neutral,move:1,fluid:true},bs,1/120);step(p,{...neutral,move:1,fluid:true,jumpPressed:true},bs,1/120);run(p,bs,.85,{...neutral,move:1,fluid:true});assert.ok(p.x>21);run(p,bs,.5,{...neutral,move:1,fluid:true});assert.ok(p.y>=0);});
test('painted wall attaches, charges and surges above the lip',()=>{const b=block(4,-2,4,8);paint(b,'left',4,10);const ground=block(-8,-2,12,2);const bs=[ground,b];const p=player(3.61,0);run(p,bs,.04,{...neutral,fluid:true,move:1,up:true});run(p,bs,.6,{...neutral,fluid:true,move:1,up:true});assert.ok(p.y>2);run(p,bs,.75,{...neutral,fluid:true,up:true,jump:true});assert.ok(p.charge>.9);step(p,{...neutral,fluid:true,up:true,jumpReleased:true},bs,1/120);assert.ok(p.vy>18);run(p,bs,.7,{...neutral,fluid:true,up:true,move:1});assert.ok(p.y>6);});
test('unpainted wall does not grant wall swimming',()=>{const b=block(4,-2,4,8), ground=block(-8,-2,12,2),p=player(3.61,0);run(p,[ground,b],.8,{...neutral,fluid:true,up:true,move:1});assert.ok(p.y<.1);});
test('a fall flags player for reconstitution',()=>{const p=player(0,0);run(p,[],1.2);assert.equal(p.dead,true);});

test('backward input no longer launches a wild reverse surge on either wall',()=>{
 for(const face of ['left','right'] as const){
  const b=block(face==='left'?4:-4,-2,4,8);paint(b,face,4,12);
  const away=face==='left'?-1:1,p=player(face==='left'?3.61:.39,2);p.fluid=true;p.wall={b,face};p.charge=1;
  step(p,{...neutral,move:away,fluid:true,jumpReleased:true},[b],1/120);
  assert.ok(Math.abs(p.vx)<=2.4);assert.ok(p.vy>20);assert.equal(p.surgeFlight,0);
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
  assert.ok(p.y>3,face+' should climb with horizontal input only');
  assert.ok(p.wall);
 }
});
test('holding toward an unpainted wall cannot climb it; down still overrides auto climb',()=>{
 const wall=block(4,-2,4,9),ground=block(-8,-2,12,2),p=player(2,0);
 const bs=[ground,wall];run(p,bs,.8,{...neutral,fluid:true,move:1});assert.ok(p.y<.1);
 paint(wall,'left',4,10);run(p,bs,.6,{...neutral,fluid:true,move:1});const high=p.y;assert.ok(high>2);
 run(p,bs,.25,{...neutral,fluid:true,move:1,down:true});assert.ok(p.y<high-1);
});
