import test from 'node:test';
import assert from 'node:assert/strict';
import {inBiteZone,mawsCanCatchBomb,MAWS_EXPOSED,MAWS_WINDUP} from '../src/enemy-tactics.ts';

test('Maws accepts bombs just outside the bite zone during windup and the first part of the rise',()=>{
 const maws={x:5,y:2,attackTime:MAWS_WINDUP,exposed:0};
 assert.equal(inBiteZone(maws,6.6,2),false);
 assert.equal(mawsCanCatchBomb(maws,6.6,2),true);
 assert.equal(mawsCanCatchBomb(maws,5,3.1),true);
 assert.equal(mawsCanCatchBomb(maws,5,3.3),false);
 maws.attackTime=0;
 assert.equal(mawsCanCatchBomb(maws,5,2),false);
 maws.exposed=MAWS_EXPOSED-.25;
 assert.equal(mawsCanCatchBomb(maws,5,2),true);
 maws.exposed=MAWS_EXPOSED-.5;
 assert.equal(mawsCanCatchBomb(maws,5,2),false);
});
