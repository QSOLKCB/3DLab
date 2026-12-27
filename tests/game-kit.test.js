import {test,expect} from 'bun:test';
import {gameRun,customiseKit,kitName} from '../site/src/game-kit.js';
import {initialMap} from '../site/src/sim.js';
import {FlagRun,runTime} from '../site/vendor/flag-run.js';
import {gates,plan,probes,failures} from './kit-fixtures.js';

test('the actual 120 Hz route includes the return leg and the 60 Hz clock split',()=>{
  const {route,commands,expected}=gameRun(initialMap);
  expect(route.length).toBe(34);
  expect(commands.length).toBe(68);
  expect(expected.events).toEqual([[0,'spawn',142],[815,'relay B',72],[815,'open B',53],
    [2017,'relay A',62],[2017,'open A',51],[2874,'flag',22],[5790,'capture',142]]);
  expect(expected.split).toBe(1437);
  expect(expected.finish).toBe(2895);
  expect(runTime(expected.finish)).toBe('0:48.25');
  for(let walk=60;walk<=160;walk++){
    const replay=gameRun(initialMap,{walk});
    const last=replay.expected.checks.at(-1);
    expect(last.slice(5,7)).toEqual([0,0]);
    expect(last[0]).toBe(replay.expected.finish*2);
  }
});

test('every matching gate opens once, allows backtracking and keeps its cell index',()=>{
  const {events}=gameRun(gates).expected;
  expect(events.filter(e=>e[1].startsWith('open'))).toEqual([[43,'open A',13],[43,'open A',14],[386,'open B',17]]);
  expect(events.filter(e=>e[1].startsWith('cross')).map(e=>e[2])).toEqual([13,14,17,17,14,13]);
  expect(events.at(-1)).toEqual([1158,'capture',11]);
});

test('walls, lava, both gate colours and locked flags block movement, including during jumps',()=>{
  const [wall,...rest]=probes();
  const last=r=>r.expected.checks.at(-1);
  expect(last(wall)[6]).toBe(75);
  expect(last(wall)[3]).toBeGreaterThan(0);
  for(const run of rest.slice(0,4)){
    expect(last(run)[5]).toBe(75);
    expect(last(run)[1]).toBeLessThan(6-.34);
    expect(run.expected.taken).toBe(false);
    expect(run.expected.events.length).toBe(1);
  }
  const [slide,corner,,jump,stopped]=rest.slice(4);
  expect(last(slide)[5]).toBe(0);expect(last(slide)[6]).toBe(60);
  expect(last(slide)[1]).toBeGreaterThan(7);
  expect(last(corner)[5]).toBe(59);expect(last(corner)[6]).toBe(0);
  expect(last(jump).slice(3,5)).toEqual([0,0]);
  expect(stopped.expected.checks.length).toBe(2);
  expect(last(stopped)[0]).toBe(298);
});

test('export compiles plans, preserves surveys and rejects malformed or blocked levels',()=>{
  const run=gameRun(plan,{walk:137,jump:121,sens:145,invert:true});
  expect(run.level.format).toBe('le/1');
  expect(run.level.survey).toEqual(plan.survey);
  expect(run.level.rooms).toEqual(plan.rooms);
  expect(run.settings).toEqual({walk:137,jump:121,sens:145,invert:true});
  expect(run.expected.finish).toBe(359.5);
  for(const map of failures)expect(()=>gameRun(map)).toThrow();
});

test('replays leave records alone and records ending on odd simulation ticks reload',()=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  let reads=0,writes=0,value=null;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem(){reads++;return value;},setItem(k,v){writes++;value=v;}
  }});
  try{
    gameRun(initialMap);
    expect([reads,writes]).toEqual([0,0]);
    const run=new FlagRun('map','solo','runner');
    run.event({type:'spawn',tick:0});run.event({type:'flagtake',tick:172.5});
    run.event({type:'capture',tick:359.5});
    expect(new FlagRun('map','solo','runner').best).toBe(359.5);
    expect([reads,writes]).toEqual([2,1]);
  }finally{
    if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);
    else delete globalThis.localStorage;
  }
});

test('default export matches the downloadable project and a damaged template fails closed',async()=>{
  const bytes=new Uint8Array(await Bun.file('site/media/'+kitName).arrayBuffer());
  const zip=customiseKit(bytes,gameRun(initialMap));
  expect(Buffer.from(await zip.arrayBuffer()).equals(Buffer.from(bytes))).toBe(true);
  bytes[100]^=1;
  expect(()=>customiseKit(bytes,gameRun(gates))).toThrow();
});
