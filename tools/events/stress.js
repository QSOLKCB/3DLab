// A long serpentine Signal Rush route near the scripted replay tick limit.
import {gameRun} from '../../site/src/game-kit.js';
import {scripted,format} from '../../site/src/triggers.js';
import assert from 'node:assert/strict';

const border='#'.repeat(33),rows=[border];
for(let i=0;i<15;i++){
  const lane=i===0?'S'+'.'.repeat(30):i===14?'.'.repeat(30)+'E':'.'.repeat(31);
  rows.push('#'+lane+'#');
  if(i<14)rows.push(i%2?'#.'+'#'.repeat(31):'#'.repeat(31)+'.#');
}
rows.push(border);
const run=gameRun({format:'le/1',name:'Bound',rows},{walk:69});
const rules=Array.from({length:16},(_,i)=>['zone',1,i+1,2,1]);
const doc=scripted(run,{format,rules});
assert.equal(doc.expected.checks.at(-1)[0],118704);
assert.equal(doc.expected.triggers.length,50);
await Bun.write('build/trigger-stress.json',JSON.stringify(doc));
console.log('build/trigger-stress.json · 118,704 ticks · 16 rules · 50 events');
