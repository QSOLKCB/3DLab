// Run from the repository root with bun tools/test-track.js [Copper-Run.json].
import {experiment,referenceTrace,testInput} from '../site/src/test-track.js';

export function sweep(input){
  const {compare}=experiment(input);
  const rows=['lateral_pct,chassis,ticks,finish_s,distance_m,avg_kmh,peak_kmh,saturated_ticks,saturated_pct,barrier_ticks,misses,unreached,missed_gates'];
  for(const grip of [60,100,140]){
    for(const s of compare(grip).report.runs){
      const ids=s.crossings.filter(g=>!g.hit).map(g=>g.gate);
      rows.push([grip,s.chassis,s.ticks,s.finishSeconds?.toFixed(3)??'DNF',s.metres.toFixed(3),
        s.averageKmh.toFixed(2),s.peakKmh.toFixed(2),s.saturatedTicks,s.saturatedPct.toFixed(2),
        s.barrierTicks,s.missed,s.unreached,ids.join(' ')].join(','));
    }
  }
  return rows.join('\n')+'\n';
}

if(import.meta.main){
  const input=process.argv[2]?await Bun.file(process.argv[2]).json():testInput(referenceTrace());
  process.stdout.write(sweep(input));
}
