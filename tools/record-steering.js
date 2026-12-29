// Recreate the 3DL-002 recording policy. Only this offline tool sees gate targets.
import {advance,chassis,defaults,fresh,gates} from '../site/src/sim.js';
import {clamp} from '../site/vendor/modules/math/index.js';
import {HZ} from '../site/vendor/clock.js';

export function capture(model){
  const a=fresh('road'),options={...defaults,model},samples=[];
  for(let t=0;t<60*HZ&&!a.done;t++){
    if(t%15===0){
      const target=gates[a.passed]?.x||0;
      samples.push(Math.round(100*clamp((target-a.offset)*.65-a.vx*.22,-1,1)));
    }
    advance(a,{side:samples.at(-1)/100,forward:t>=960&&t<1050 ? .35 : t>=1680&&t<1740 ? .65 : 1,
      brake:t>=1320&&t<1350},options);
  }
  if(!a.done)throw Error('Recording did not finish');
  return samples;
}

if(import.meta.main){
  console.log('// Frozen 8 Hz steering percentages. Reproduce with bun tools/record-steering.js');
  for(const model of [1,2]){
    const samples=capture(model);
    console.log('export const '+chassis[model].name.toLowerCase()+'=[');
    for(let i=0;i<samples.length;i+=20)console.log('  '+samples.slice(i,i+20).join(',')+(i+20<samples.length?',':''));
    console.log('];');
  }
}
