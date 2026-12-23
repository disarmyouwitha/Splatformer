import {test} from 'node:test';
import assert from 'node:assert/strict';
import {illustratedStyles} from '../src/character-styles.ts';
import {frameMetrics,variantFrameCount,type VariantRow} from '../src/variant-atlas.ts';
import {atlasRows} from '../src/inkling-motion.ts';

test('all three illustrated styles provide each source frame plus eight roll views, charger and bomb poses',()=>{
 const rows:VariantRow[]=['idle','walk','squid','shoot','walkshoot','jump','fall','land','roll','charger','bomb'];
 for(const style of illustratedStyles){
  let count=0;const seen=new Set<string>();
  for(const row of rows){
   const expected=row==='roll'?8:row==='charger'?5:row==='bomb'?6:atlasRows[row].length;
   assert.equal(variantFrameCount(row),expected);
   for(let index=0;index<expected;index++){
    const m=frameMetrics(style,{row,index});
    assert.ok(m.width>0&&m.height>0&&m.height<=1.55);
    assert.ok(!seen.has(m.sheet+'/'+m.index));seen.add(m.sheet+'/'+m.index);count++;
   }
  }
  assert.equal(count,69);
 }
});
