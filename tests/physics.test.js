import {expect,test} from 'bun:test';
import {advance,chassis,defaults,dt,fresh} from '../site/src/sim.js';
import {referenceTrace,testInput} from '../site/src/test-track.js';
import {referenceRuns,sweepCSV} from '../site/src/track-sweep.js';
import {stop,suspension} from '../tools/physics.js';
import {capture} from '../tools/record-steering.js';
import {createBody,integrateBody} from '../site/vendor/modules/flight/index.js';
import {aabb} from '../site/vendor/modules/collision/index.js';

test('frozen captures match the recording policy at every tick, including neutral tails',async()=>{
  for(const [i,{name}] of chassis.entries()){
    const samples=capture(i),trace=referenceTrace(i);
    let t=0;
    for(const [count,pedal,side,drift] of trace){
      for(let j=0;j<count;j++,t++){
        expect(side).toBe((samples[Math.floor(t/15)]||0)/100);
        expect(pedal).toBe(t>=960&&t<1050 ? .35 : t>=1680&&t<1740 ? .65 : 1);
        expect(drift).toBe(t>=1320&&t<1350);
      }
    }
    expect(t).toBe(7200);
    const file=i?name:'Copper-Run';
    expect(await Bun.file('site/agents/'+file+'.json').json()).toMatchObject(testInput(trace));
  }
});

test('27 laps preserve the Jackal sweep and separate the steering clock from grip',async()=>{
  const runs=referenceRuns();
  expect(runs).toHaveLength(27);
  expect(sweepCSV(runs,true)).toBe(await Bun.file('docs/physics.csv').text());
  expect(sweepCSV(runs.slice(0,9))).toBe(await Bun.file('docs/test-track.csv').text());
  for(const s of runs){
    expect(s.crossings).toHaveLength(10);
    if(s.lateral===100)expect(s.missed===0).toBe(s.chassis===s.traceName);
  }
  const gate=runs[8].crossings[2];
  expect(gate.tick).toBe(1323);
  expect(Math.abs(gate.errorMetres)-2.8).toBeCloseTo(.026,3);
});

test('100 km/h braking converges to the continuous drag solution within two ticks of travel',()=>{
  for(const model of chassis.keys()){
    const s=stop(model);
    expect(Math.abs(s.seconds-s.exactSeconds)).toBeLessThan(dt);
    expect(Math.abs(s.metres-s.exactMetres)).toBeLessThan(2*dt*100/3.6);
  }
});

test('sprung mass peak error falls with timestep and stays below 2 mm at 120 Hz',()=>{
  const [coarse,normal,fine]=[60,120,240].map(hz=>suspension(hz).maxErrorMm);
  expect(normal).toBeLessThan(2);
  expect(normal).toBeLessThan(.55*coarse);
  expect(fine).toBeLessThan(.55*normal);
});

test('road barrier reverses one quarter of post-force lateral speed and removes 1.6% forward',()=>{
  for(const sign of [-1,1]){
    const free=Object.assign(fresh('road'),{speed:30,vx:sign*4});
    const impact={...free,offset:sign*5.64};
    for(const a of [free,impact])advance(a,{side:sign,forward:1,brake:false},defaults);
    expect(impact.barrier).toBe(true);
    expect(impact.offset).toBe(sign*5.65);
    expect(impact.vx).toBeCloseTo(-free.vx/4,12);
    expect(impact.speed).toBeCloseTo(free.speed*.984,12);
  }
});

test('a fast box slides along a 1 mm wall without crossing it or losing tangential motion',()=>{
  const wall=aabb([2,-10,-10],[2.001,10,10]);
  const body=createBody({halfSize:.25,velocity:[600,3,0]});
  const result=integrateBody(body,{},dt,[wall]);
  expect(result.truncated).toBe(false);
  expect(body.position[0]).toBeCloseTo(1.75,5);
  expect(body.position[1]).toBeCloseTo(3*dt,12);
  expect(body.velocity).toEqual([0,3,0]);
});

test('assisted Cloudbreak thrust follows the exact discrete response after the acceleration cap',()=>{
  const a=fresh('sky');
  const capped=Math.ceil((28-52/3.3)/(52*dt));
  for(let i=1;i<=600;i++){
    advance(a,{forward:0,side:0,brake:false},defaults);
    const v=i<=capped?52*i*dt:28-(28-52*capped*dt)*(1-3.3*dt)**(i-capped);
    expect(a.speed).toBeCloseTo(v,10);
  }
});

test('spherical inertia preserves free spin over one revolution',()=>{
  const body=createBody({angularVelocity:[0,2*Math.PI,0]});
  for(let i=1;i<=120;i++){
    integrateBody(body,{},dt);
    expect(body.orientation[1]).toBeCloseTo(Math.sin(i*Math.PI/120),12);
    expect(body.orientation[3]).toBeCloseTo(Math.cos(i*Math.PI/120),12);
  }
});
