import {test,expect} from 'bun:test';
import {initialMap} from '../site/src/sim.js';
import {gameRun} from '../site/src/game-kit.js';
import {compareLog,importedProgram,format,limits,observer,preset,scripted,trace,validateProgram} from '../site/src/triggers.js';
import {plan,cases} from './kit-fixtures.js';

test('spawn, zone boundaries and checkpoint latch precede objectives at 120 Hz',()=>{
  const run=gameRun(initialMap);
  const original=structuredClone(run),first=scripted(run);
  expect(first.expected.triggers).toEqual([[0,'spawn',0,142],[0,'enter',1,142],[129,'leave',1,112],
    [215,'checkpoint',2,97],[815,'relay B',0,72],[2017,'relay A',0,62],[2874,'flag',0,22],
    [5704,'enter',1,127],[5790,'capture',0,142]]);
  expect(run).toEqual(original);
  expect(scripted(gameRun(plan)).script.rules[1]).toEqual(['checkpoint',4,2,1,1]);
  const log=observer(run.level,{format,rules:[['zone',1,1,2,1],['checkpoint',3,1,1,1],['zone',3,1,1,1]]});
  log.step(0,16,0,false,false);
  log.step(1,17,0,false,false);
  log.step(2,18,1,false,false);
  log.step(3,17,1,false,false);
  log.step(4,18,1,true,false);
  expect(log.events.slice(2)).toEqual([[2,'leave',1,18],[2,'checkpoint',2,18],[2,'enter',3,18],
    [2,'relay A',0,18],[3,'enter',1,17],[3,'leave',3,17],[4,'leave',1,18],[4,'enter',3,18],[4,'flag',0,18]]);
  expect(()=>log.step(6,17,0,false,false)).toThrow();
});

test('program shape, coordinates, cancellation and hard event and tick limits',()=>{
  const run=gameRun(initialMap),zone=['zone',7,9,1,1];
  for(const p of [null,{}, {format,rules:[],code:'x'}, {format,rules:Array(17).fill(zone)},
    ...[null,[],['other',1,1,1,1],['zone',1,1,0,1],['zone',-1,1,1,1],['zone',1.2,0,1,1],
      ['zone',1,1,Infinity,1],['checkpoint',7,9,2,1],['zone',14,10,1,2]].map(r=>({format,rules:[r]}))])
    expect(()=>validateProgram(initialMap,p)).toThrow();
  const job=trace(run,preset(run));
  expect(job.next().value).toBe(0);
  expect(job.next().value).toBe(240);
  job.return();
  expect(job.next().done).toBe(true);
  expect(scripted(run).expected.triggers.length).toBe(9);
  const log=observer(initialMap,{format,rules:[zone]});
  for(let i=0;i<limits.events-1;i++)log.step(i,142+i%2,0,false,false);
  expect(log.events.length).toBe(limits.events);
  expect(()=>log.step(limits.events-1,143,0,false,false)).toThrow(/budget/);
  expect(()=>scripted({...run,commands:[[limits.ticks+1,0,0,false,false,0]]})).toThrow(/120,000/);
});

test('seeded movement probes replay without changing the original outcomes',()=>{
  let count=0;
  for(const run of cases()){
    const a=scripted(run),b=scripted(run);
    expect(a.expected.triggers).toEqual(b.expected.triggers);
    expect(a.expected.triggers.filter(e=>['relay A','relay B','flag','capture'].includes(e[1])).map(([t,k,,c])=>[t,k,c]))
      .toEqual(run.expected.events.filter(e=>['relay A','relay B','flag','capture'].includes(e[1])));
    count++;
  }
  expect(count).toBe(1022);
});

test('wire replay checks the local route and reports the first divergent event',()=>{
  const run=gameRun(initialMap),file=JSON.parse(JSON.stringify(scripted(run)));
  const {program,log}=importedProgram(run,file);
  const actual=scripted(run,program).expected.triggers;
  compareLog(actual,log);
  log[3][0]++;
  expect(()=>compareLog(actual,log)).toThrow(/event 4/);
  file.commands[0][0]++;
  expect(()=>importedProgram(run,file)).toThrow(/same map/);
});
