import {gates} from '../src/sim.js';
import {format,request} from './api.js';
export {validateBinary} from './api.js';

export const list=()=>request({format,command:'list'});
export const inspect=input=>request({format,command:'inspect',input});
export const batch=async input=>request({format,command:'batch',input});
export const validate=input=>request({format,command:'validate',input});
export const terrain=input=>request({format,command:'terrain',input});
export const lighting=async input=>request({format,command:'lighting',input});
export const replay=(input,options={})=>request({...options,format,command:'replay',input});
export const sweep=(input,options={})=>request({...options,format,command:'sweep',input});

// Match by chassis in a single sweep, so setup, trace and tick cap are shared.
// A gate beyond either run's last crossing is never counted as a recovered miss.
export function compare(result,from,to){
  const rows=result.runs.filter(r=>r.lateral===from);
  if(!rows.length)throw new RangeError('Grip missing from sweep.');
  return rows.map(a=>{
    const b=result.runs.find(r=>r.chassis===a.chassis&&r.lateral===to);
    if(!b)throw new RangeError('Grip missing from sweep.');
    const reached=gates.length-Math.max(a.unreached,b.unreached);
    return {chassis:a.chassis,
      finishTickDelta:a.finishSeconds===null||b.finishSeconds===null?null:b.ticks-a.ticks,
      averageKmhDelta:Number((b.averageKmh-a.averageKmh).toFixed(2)),
      peakKmhDelta:Number((b.peakKmh-a.peakKmh).toFixed(2)),
      saturatedTickDelta:b.saturatedTicks-a.saturatedTicks,
      addedMisses:b.missedGates.filter(n=>n<=reached&&!a.missedGates.includes(n)),
      recovered:a.missedGates.filter(n=>n<=reached&&!b.missedGates.includes(n))};
  });
}
