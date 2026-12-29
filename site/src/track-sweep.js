import {chassis} from './sim.js';
import {experiment,referenceTrace,testInput} from './test-track.js';

export const references=['reference','mako','rampart'];
export const presets=[60,100,140];

// Retain only summaries. Replay frames belong to the active trace.
export function sweepRuns(input){
  const {compare}=experiment(input);
  return presets.flatMap(grip=>compare(grip).report.runs);
}

export function referenceRuns(){
  return references.flatMap((source,i)=>sweepRuns(testInput(referenceTrace(i)))
    .map(run=>({...run,source,traceName:chassis[i].name})));
}

export function sweepCSV(runs,includeTrace=false){
  const columns='lateral_pct,chassis,ticks,finish_s,distance_m,avg_kmh,peak_kmh,saturated_ticks,saturated_pct,barrier_ticks,misses,unreached,missed_gates';
  const rows=[(includeTrace?'trace,':'')+columns];
  for(const s of runs){
    const ids=s.crossings.filter(g=>!g.hit).map(g=>g.gate);
    const fields=[s.lateral,s.chassis,s.ticks,s.finishSeconds?.toFixed(3)??'DNF',s.metres.toFixed(3),
      s.averageKmh.toFixed(2),s.peakKmh.toFixed(2),s.saturatedTicks,s.saturatedPct.toFixed(2),
      s.barrierTicks,s.missed,s.unreached,ids.join(' ')];
    if(includeTrace)fields.unshift(s.traceName);
    rows.push(fields.join(','));
  }
  return rows.join('\n')+'\n';
}
