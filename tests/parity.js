// Generate native test inputs with the actual browser simulation, never Godot.
import {scripted} from '../site/src/triggers.js';
import {cases,failures} from './kit-fixtures.js';
import {Level} from '../site/vendor/level.js';
const out=Bun.file('build/parity.ndjson').writer();
let count=0;
for(const run of cases()){
  out.write(JSON.stringify({valid:true,run})+'\n');
  const observed=scripted(run);
  out.write(JSON.stringify({valid:true,run:observed})+'\n');
  count++;
  if(count===1){
    const bad=structuredClone(run);
    bad.expected.events[1][0]++;
    await Bun.write('build/mismatch.json',JSON.stringify(bad));
    observed.expected.triggers[3][0]++;
    await Bun.write('build/trigger-mismatch.json',JSON.stringify(observed));
  }
}
for(const map of failures){
  if(Level.check(map).ok)throw Error('Expected invalid map');
  out.write(JSON.stringify({valid:false,run:map})+'\n');
}
await out.end();
console.log(count*2,'browser traces and',failures.length,'invalid maps');
