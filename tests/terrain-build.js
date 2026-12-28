// Separate CPU tile generation from streaming and drawing. Exclude first pass.
import {tile,forest} from '../site/src/terrain.js';
for(const living of [false,true]){
  const samples=[];
  for(let repeat=0;repeat<6;repeat++){
    let trees=0;
    const start=performance.now();
    for(let s=0;s<100;s++)for(let x=-3;x<=3;x++){
      const t=tile(1983,x,s,living);
      trees+=forest(t,1983,living).length;
    }
    if(repeat)samples.push({trees,ms:performance.now()-start});
  }
  console.log(JSON.stringify({living,tiles:700,samples}));
}
