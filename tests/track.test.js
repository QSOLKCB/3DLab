import {expect,test} from 'bun:test';
import {advance,chassis,defaults,dt,fresh,gateRadius,gates,slope} from '../site/src/sim.js';
import {experiment,maxTicks,readTest,record,referenceTrace,telemetryCSV,testInput} from '../site/src/test-track.js';
import {HZ} from '../site/vendor/clock.js';
import {clamp,seededRandom} from '../site/vendor/modules/math/index.js';
import {sweep} from '../tools/test-track.js';

const input=testInput(referenceTrace());
const {compare}=experiment(input);

test('fixed capture matches the original 8 Hz Jackal steering decisions at every tick',()=>{
  const a=fresh('road'),trace=[];
  let k;
  for(let t=0;t<60*HZ;t++){
    if(t%15===0){
      const target=gates[a.passed]?.x||0;
      const side=a.done?0:Math.round(100*clamp((target-a.offset)*.65-a.vx*.22,-1,1))/100;
      k={side,forward:t>=960&&t<1050 ? .35 : t>=1680&&t<1740 ? .65 : 1,brake:t>=1320&&t<1350};
    }
    record(trace,k);
    advance(a,k,defaults);
  }
  expect([a.tick,a.score]).toEqual([2922,10]);
  expect(trace).toEqual(input.trace);
});

test('nine laps reproduce the published sweep, including the missed gate IDs',async()=>{
  expect(sweep(input)).toBe(await Bun.file(new URL('../docs/test-track.csv',import.meta.url)).text());
  const base=compare(100);
  expect(base.inputs.length).toBe(7200);
  for(const grip of [60,100,140]){
    const trial=compare(grip);
    expect(trial.inputs).toBe(base.inputs);
    expect(trial.report.stock).toEqual(base.report.runs);
    for(const {stats:s,frames} of trial.runs){
      expect(s.ticks+1).toBe(frames.length);
      expect(s.finishSeconds).toBe(s.ticks/HZ);
      expect(s.averageKmh).toBeCloseTo(3600/s.finishSeconds,9);
      expect(s.peakKmh).toBe(Math.max(...frames.map(f=>f.speed)));
      expect(s.saturatedTicks).toBe(frames.filter(f=>f.saturated).length);
      expect(s.saturatedPct).toBeCloseTo(100*s.saturatedTicks/s.ticks,9);
      expect(s.crossings.length).toBe(10);
      for(const g of s.crossings){
        const gate=gates[g.gate-1],f=frames[g.tick];
        expect(frames[g.tick-1].distance).toBeLessThan(gate.s);
        expect(f.distance).toBeGreaterThanOrEqual(gate.s);
        expect(g.hit).toBe(Math.abs(f.offset-gate.x)<gateRadius);
        expect(g.kmh).toBe(f.speed);
        expect(g.usePct).toBe(f.use);
      }
    }
  }
  expect(compare(140).report.runs[2].crossings[2].hit).toBe(false);
  expect(base.report.runs[2].crossings[2].hit).toBe(true);
});

test('1,000 steering and pedal combinations share the elliptical force budget',()=>{
  const random=seededRandom(2002),a=fresh('road');
  for(let i=0;i<1000;i++){
    const model=i%3,lateral=40+Math.floor(random()*121);
    const k={forward:2*random()-1,side:2*random()-1,brake:random()<.3};
    const m=chassis[model].mass,limit=9.81*m*defaults.grip/100;
    // Reset speed and offset so no barrier, launch damping or speed clamp interferes.
    Object.assign(a,{s:0,offset:0,vx:random()*10-5,speed:15});
    const vx=a.vx,ax=k.forward*(k.forward>0?10:16)-(k.brake?7:0);
    const ay=14*k.side-vx*(k.brake?1.2:2.4);
    const usage=Math.hypot(ax/limit,ay/(limit*lateral/100));
    const scale=Math.max(1,usage);
    advance(a,k,{...defaults,model,lateral});
    expect(a.saturated).toBe(usage>=1);
    expect(a.grip).toBeCloseTo(Math.min(1,usage),11);
    expect(a.speed).toBeCloseTo(15+(ax/scale/m-.55-15*15*.003)*dt,11);
    const bend=(slope(1)-slope(-1))/2;
    expect(a.vx).toBeCloseTo(vx+(ay/scale/m-.063*bend*a.speed*a.speed)*dt,11);
  }
});

test('partial laps keep barrier contacts, misses and unseen gates distinct',()=>{
  const {runs,end}=experiment(testInput([[420,1,0,false],[420,1,1,false]])).compare(60);
  expect(end).toBe(840);
  for(const {stats:s,frames} of runs){
    expect(s.finishSeconds).toBeNull();
    expect(s.barrierTicks).toBeGreaterThan(0);
    expect(s.barrierTicks).toBe(frames.filter(f=>f.barrier).length);
    expect(s.missed).toBeGreaterThan(0);
    expect(s.unreached).toBeGreaterThan(0);
    expect(s.unreached+s.crossings.length).toBe(10);
    expect(s.averageKmh).toBeCloseTo(s.metres*3.6/7,9);
  }
  const one=experiment(testInput([[1,0,0,false]])).compare(100);
  expect(one.runs[0].stats).toMatchObject({ticks:1,averageKmh:0,missed:0,unreached:10});
});

test('imports bound the timeline and controls, discard saved results and do not mutate the capture',()=>{
  const saved=JSON.parse(JSON.stringify(compare(60).report));
  saved.runs[0].missed=999;
  const load=experiment(saved);
  saved.trace[0][1]=-1;
  expect(load.compare(60).report).toEqual(compare(60).report);
  expect(testInput([[maxTicks,-.5,.35,true]]).trace.length).toBe(1);
  for(const trace of [null,[],[null],[[0,0,0,false]],[[1.5,0,0,true]],[[1,0,0,1]],
    [[1,0,NaN,true]],[[1,-1.01,0,false]],[[1,0,0,true,1]],[[maxTicks,1,0,true],[1,0,0,false]]]){
    expect(()=>testInput(trace)).toThrow();
  }
  for(const patch of [{format:'3dlab.project/1'},{hz:60},{lateral:39},{setup:{...defaults,power:166}},
    {setup:{...defaults,mass:0}},{setup:{...defaults,grip:'110'}}]){
    expect(()=>readTest({...input,...patch})).toThrow();
  }
  expect(()=>compare(161)).toThrow();
});

test('CSV has one row per simulated tick with the exact command, crossings and saturation flag',()=>{
  const session=compare(60),rows=telemetryCSV(session).trimEnd().split('\n');
  let index=1;
  for(const [name,runs] of [['stock',session.stock],['test',session.runs]]){
    for(const {stats:s} of runs){
      const results=[];
      let saturated=0;
      for(let tick=1;tick<=s.ticks;tick++){
        const row=rows[index++].split(','),k=session.inputs[tick-1];
        expect(row.slice(0,4).join(',')).toBe([name,s.chassis,s.lateral,tick].join(','));
        expect(row.slice(5,8).join(',')).toBe([k.forward,k.side,+k.brake].join(','));
        saturated+=Number(row[12]);
        if(row[14])results.push([tick,Number(row[14]),row[15]]);
      }
      expect(results).toEqual(s.crossings.map(g=>[g.tick,g.gate,g.hit?'hit':'miss']));
      expect(saturated).toBe(s.saturatedTicks);
    }
  }
  expect(rows.length).toBe(index);
});
