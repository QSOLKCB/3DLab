import {advance,defaults,dt} from './sim.js';
import {cells,width,radius} from './terrain.js';

export const interval=40;
export const routes=[1000,5000,20000,100000];

// Fly the ordinary 120 Hz simulation up to the first tick at each station.
// Identical horizontal inputs across seeds. Height assistance remains active.
export function flyTo(a,seed,metres){
  const o={...defaults,terrain:true,seed};
  while(a.s<metres){
    const t=a.tick*dt;
    advance(a,{forward:.15*Math.sin(t*.19),side:.54*Math.cos(t*.11),brake:false},o);
  }
}

export function survey(seed,metres,renderer,settings){
  if(!routes.includes(metres))throw Error('Unknown survey length');
  const samples=[];
  const report={format:'3dlab.terrain/1',seed,metres,renderer,settings,
    interval,simulationHz:1/dt,tileWidth:width,cells,residentTiles:(radius*2+1)**2,samples};
  function add(a,stats,render,canvas){
    const [x,y]=a.plane.position;
    const station=samples.length*interval;
    if(station>metres||a.s<station||a.s-station>=1)throw Error('Missed survey station');
    const sample={station,tick:a.tick,x,y,forward:a.s,tileX:Math.floor(x/width),tileS:Math.floor(a.s/width),
      calls:render.calls,triangles:render.triangles,generated:stats.generated,retired:stats.retired,
      edges:stats.edges,pairs:stats.pairs,maxGap:stats.maxGap,maxNormal:stats.maxNormal,
      maxColor:stats.maxColor,mismatches:stats.mismatches,width:canvas.width,height:canvas.height};
    samples.push(sample);
    if(station<metres)return;
    const calls=samples.map(s=>s.calls).sort((a,b)=>a-b);
    const clean=samples.findLast(s=>!s.mismatches);
    report.summary={...stats,verifiedMetres:clean?.station??0,
      min:calls[0],median:calls[Math.floor(calls.length/2)],max:calls.at(-1),
      mean:calls.reduce((a,b)=>a+b,0)/calls.length,peakAt:samples.find(s=>s.calls===calls.at(-1)).station};
    return report;
  }
  return {add,report};
}

export function surveyCSV({seed,renderer,samples}){
  const keys=Object.keys(samples[0]);
  return ['seed,renderer,'+keys.join(','),...samples.map(s=>[seed,renderer,...keys.map(k=>s[k])].join(','))].join('\n')+'\n';
}
