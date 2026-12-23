import test from 'node:test';
import assert from 'node:assert/strict';
import {bossCannons,bossArtStage,enemyMuzzle,enemyVertex} from '../src/enemy-motion.ts';

test('boss loses upper and lower cannons at successive damage thresholds and exposes its core',()=>{
 const max=42;
 assert.equal(bossCannons(42,max),2);
 assert.equal(bossCannons(29,max),2);
 assert.equal(bossCannons(28,max),1);
 assert.equal(bossArtStage(28,max),1);
 assert.equal(bossCannons(14,max),0);
 assert.equal(bossArtStage(14,max),2);
 assert.equal(bossArtStage(6,max),3);
 const top=enemyMuzzle('boss',4.3,3.2,-1,0),bottom=enemyMuzzle('boss',4.3,3.2,-1,1),core=enemyMuzzle('boss',4.3,3.2,-1,2);
 assert.ok(top.y>bottom.y&&Math.abs(core.x)<Math.abs(bottom.x));
 assert.equal(enemyMuzzle('boss',4.3,3.2,1,0).x,-top.x);
});

test('mechanical animation moves guns and legs independently',()=>{
 const still=enemyVertex('sentry',-.45,.2,0,0,0,0,false);
 const aim=enemyVertex('sentry',-.45,.2,0,.4,0,0,false);
 assert.ok(aim.y>still.y);
 const foot=enemyVertex('sentry',-.3,-.48,0,.4,1,0,false);
 assert.deepEqual(foot,{x:-.3,y:-.48});
 const recoil=enemyVertex('lobber',-.45,.15,0,0,1,0,false);
 assert.ok(recoil.x>-.45);
 const walking=enemyVertex('boss',-.3,-.48,1.5,0,0,0,true);
 assert.notDeepEqual(walking,{x:-.3,y:-.48});
});
