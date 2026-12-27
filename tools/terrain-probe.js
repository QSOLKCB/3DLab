// Compare a numeric subset of the real generator across JavaScript and AOT builds.
// Emit millimetres as integers to avoid differences in number formatting.
import {elevation} from '../site/src/terrain.js';
for(let i=0;i<1000;i++){
  const seed=i%3===0?1983:i%3===1?42:2026;
  const x=(i*83%151-75)*8,s=(i*197%2551-50)*8;
  console.log(Math.round(elevation(seed,x,s)*1000));
}
