// 3DL-002. Each run consumes the same controls on the same simulation tick.
// Only the chassis and the lateral axis of the tyre budget vary within a test.
import {advance,chassis,defaults,finish,fresh,gates,handlingLimits} from './sim.js';
import {HZ} from '../vendor/clock.js';
import {mako,rampart} from './steering.js';

export const maxTicks=90*HZ;
const format='3dlab.track/1';

// Fixed Jackal steering capture at 8 Hz, quantised to 1%. No feedback
// controller runs in the comparison. Hold straight after the last sample.
const steering=[
  0,0,0,0,0,0,0,0,0,1,0,1,0,1,0,1,1,1,0,1,
  1,0,0,0,0,0,0,0,-1,-1,-1,-2,-2,-2,-2,-2,-3,-3,-3,-3,
  -100,-100,-100,-100,-100,-69,-37,-17,-4,2,5,6,5,3,2,0,-2,-3,-4,-5,
  100,100,100,100,100,100,100,100,100,100,63,32,14,4,1,1,3,-100,-100,-100,
  -100,-81,-39,-12,3,12,14,13,10,7,3,-2,-7,-11,-14,-17,-20,-21,-21,-21,
  -20,-18,-15,-13,-10,-6,-3,1,4,8,-100,-100,-100,-100,-62,-26,-3,11,19,21,
  19,16,13,10,7,4,100,100,100,100,100,100,100,100,100,100,74,36,11,-4,
  -13,-100,-100,-100,-100,-100,-100,-100,-82,-50,-30,-16,-8,-3,1,3,6,8,11,14,
  16,19,21,23,24,24,24,22,20,17,14,10,-100,-100,-100,-100,-100,-94,-62,-41,
  -29,-22,-17,-15,-13,-11,-10,100,100,100,100,100,72,43,25
];

export function record(trace,input){
  const last=trace.at(-1);
  if(last&&last[1]===input.forward&&last[2]===input.side&&last[3]===input.brake)last[0]++;
  else trace.push([1,input.forward,input.side,input.brake]);
}

export function referenceTrace(model=0){
  const samples=[steering,mako,rampart][model];
  if(!samples)throw new RangeError("Unknown reference chassis");
  const trace=[];
  for(let t=0;t<60*HZ;t++){
    const seconds=t/HZ;
    record(trace,{
      forward:seconds>=8&&seconds<8.75 ? .35 : seconds>=14&&seconds<14.5 ? .65 : 1,
      side:(samples[Math.floor(t*8/HZ)]||0)/100,
      brake:seconds>=11&&seconds<11.25
    });
  }
  return trace;
}

function check(ok){
  if(!ok)throw Error('Choose a valid 3D Lab test track JSON.');
}
const range=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const axis=v=>Number.isFinite(v)&&Math.abs(v)<=1;

// Do not trust saved results. Reconstruct every run from bounded controls.
export function readTest(data){
  check(data?.format===format&&data.hz===HZ&&range(data.lateral,40,160));
  const {power,mass,grip}=data.setup||{};
  check(range(power,...handlingLimits.power)&&range(mass,...handlingLimits.mass)&&range(grip,...handlingLimits.grip));
  check(Array.isArray(data.trace)&&data.trace.length>0&&data.trace.length<=maxTicks);
  let ticks=0;
  const trace=data.trace.map(row=>{
    check(Array.isArray(row)&&row.length===4);
    const [n,forward,side,brake]=row;
    check(range(n,1,maxTicks)&&axis(forward)&&axis(side)&&typeof brake==='boolean');
    ticks+=n;
    check(ticks<=maxTicks);
    return [n,forward,side,brake];
  });
  return {format,hz:HZ,lateral:data.lateral,setup:{power,mass,grip},trace};
}

export function testInput(trace,options=defaults,lateral=60){
  return readTest({format,hz:HZ,lateral,trace,setup:options});
}

function sample(a){
  return {distance:Math.min(a.s,finish),speed:a.speed*3.6,offset:a.offset,
    use:a.grip*100,saturated:a.saturated,barrier:a.barrier};
}

function lap(inputs,options){
  const a=fresh('road'),frames=[sample(a)],crossings=[];
  let peak=0,used=0,saturatedTicks=0,barrierTicks=0;
  for(const input of inputs){
    const score=a.score;
    advance(a,input,options);
    const frame=sample(a);
    frames.push(frame);
    peak=Math.max(peak,frame.speed);
    used+=frame.use;
    if(a.saturated)saturatedTicks++;
    if(a.barrier)barrierTicks++;
    if(a.passed>crossings.length){
      const g=gates[a.passed-1];
      crossings.push({gate:a.passed,tick:a.tick,metres:g.s,hit:a.score>score,
        errorMetres:a.offset-g.x,kmh:frame.speed,usePct:frame.use});
    }
    if(a.done)break;
  }
  const elapsed=a.tick/HZ,metres=frames.at(-1).distance;
  const stats={chassis:chassis[options.model].name,lateral:options.lateral,
    ticks:a.tick,metres,finishSeconds:a.done?elapsed:null,averageKmh:metres/elapsed*3.6,peakKmh:peak,
    saturatedTicks,saturatedPct:100*saturatedTicks/a.tick,meanUsePct:used/a.tick,barrierTicks,
    missed:a.passed-a.score,unreached:gates.length-a.passed,crossings};
  return {stats,frames};
}

function runAll(inputs,setup,lateral){
  return chassis.map((_,model)=>lap(inputs,{...setup,model,lateral}));
}

export function experiment(input){
  const data=readTest(input),inputs=[];
  for(const [n,forward,side,brake] of data.trace){
    const command={forward,side,brake};
    for(let i=0;i<n;i++)inputs.push(command);
  }
  const stock=runAll(inputs,data.setup,100);
  function compare(lateral){
    check(range(lateral,40,160));
    const runs=lateral===100?stock:runAll(inputs,data.setup,lateral);
    const end=Math.max(...runs.map(run=>run.stats.ticks));
    const report={...data,lateral,stock:stock.map(r=>r.stats),runs:runs.map(r=>r.stats)};
    return {inputs,stock,runs,report,end};
  }
  return {compare};
}

export function telemetryCSV({inputs,stock,runs}){
  const rows=['setup,chassis,lateral_pct,tick,seconds,throttle,steering,drift,distance_m,speed_kmh,offset_m,tyre_use_pct,saturated,barrier,gate,result'];
  for(const [name,group] of [['stock',stock],['test',runs]]){
    for(const {stats,frames} of group){
      let gate=0;
      for(let t=1;t<frames.length;t++){
        const k=inputs[t-1],f=frames[t],cross=stats.crossings[gate];
        const fields=[name,stats.chassis,stats.lateral,t,(t/HZ).toFixed(6),k.forward,k.side,+k.brake,
          f.distance.toFixed(6),f.speed.toFixed(6),f.offset.toFixed(6),f.use.toFixed(6),+f.saturated,+f.barrier];
        if(cross?.tick===t){fields.push(cross.gate,cross.hit?'hit':'miss');gate++;}
        else fields.push('','');
        rows.push(fields.join(','));
      }
    }
  }
  return rows.join('\n')+'\n';
}
