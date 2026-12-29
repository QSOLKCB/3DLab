// Recreate a browser kit route from its level and settings, never from user code.
import assert from 'node:assert/strict';
import {LuaFactory} from 'wasmoon';
import {join} from 'node:path';
import {initialMap} from '../../site/src/sim.js';
import {gameRun} from '../../site/src/game-kit.js';
import {samples,scripted} from '../../site/src/triggers.js';

const here=import.meta.dir,args=Bun.argv.slice(2),file=args.find(a=>!a.startsWith('--'));
let run;
if(file){
  const input=Bun.file(file);
  assert(input.size<=4194304,'Run exceeds 4 MiB');
  const doc=await input.json();
  assert(doc.format==='3dlab.game/1'&&doc.script,'Expected a scripted Signal Rush run');
  for(const [key,min,max] of [['walk',60,160],['jump',50,160],['sens',25,200]]){
    const n=doc.settings[key];
    assert(Number.isInteger(n)&&n>=min&&n<=max,'Invalid '+key);
  }
  assert(typeof doc.settings.invert==='boolean');
  run=scripted(gameRun(doc.level,doc.settings),doc.script);
  // JSON represents both signs of zero as 0. Compare the wire values.
  assert.deepEqual(doc.commands,JSON.parse(JSON.stringify(run.commands)));
  assert.deepEqual(doc.route,run.route);
  assert.deepEqual(doc.expected,run.expected);
}else run=scripted(gameRun(initialMap));

const script=await Bun.file(join(here,'route.lua')).text();
const width=run.level.rows[0].length;
const rules=run.script.rules.map(([kind,...area])=>[Number(kind==='zone'),...area]);
const ticks=Array.from(samples(run),([t,c,m,f,d])=>[t,c,m,+f,+d,width]);
// Cell in the high bits, then relay mask (2 bits), flag and capture.
const rows=args.includes('--scalar')?{rules,ticks}:{rules,width,
  packed:ticks.map(([,cell,mask,flag,done])=>cell*16+mask*4+flag*2+done)};

// This function is also serialized into the existing offline browser worker.
async function replay(factory,script,{rules,ticks,width,packed}){
  const events=[],lua=await factory.createEngine({openStandardLibs:false,enableProxy:false,
    traceAllocations:true,functionTimeout:100});
  try{
    lua.global.setMemoryMax(4*1024*1024);
    lua.global.set('emit',(...event)=>{
      if(events.length>=2048)throw Error('Trigger event budget exceeded');
      events.push(event);
    });
    lua.doStringSync(script);
    const add=lua.global.get('rule');
    for(const r of rules)add(...r);
    if(packed){
      const batch=lua.global.get('batch');
      for(let i=0;i<packed.length;i+=12)batch(i,width,...packed.slice(i,i+12));
    }else{
      const step=lua.global.get('step');
      for(const row of ticks)step(...row);
    }
    return events;
  }finally{lua.global.close();}
}

function compare(cmd,input){
  const result=Bun.spawnSync(cmd,{stdin:new TextEncoder().encode(input),timeout:20000});
  if(!result.success)throw Error(result.stderr.toString()||'Replay failed');
  assert.deepEqual(JSON.parse(result.stdout.toString().trim()),run.expected.triggers);
}
const timings={};
let start=performance.now();
const log=await replay(new LuaFactory(),script,rows);
timings.wasmoon=performance.now()-start;
assert.deepEqual(log,run.expected.triggers);
if(args.includes('--native')){
  const input=[[rules.length,ticks.length],...rules,...ticks].map(r=>r.join(' ')).join('\n')+'\n';
  start=performance.now();
  compare([process.env.LUA||'lua',join(here,'native.lua'),join(here,'route.lua')],input);
  timings.native=performance.now()-start;
}
if(args.includes('--browser')){
  const job=JSON.stringify({source:replay.toString(),script,rows});
  start=performance.now();
  compare([process.env.PYTHON||'python3',join(here,'browser.py')],job);
  timings.browser=performance.now()-start;
}
console.log(JSON.stringify({samples:ticks.length,events:log.length,elapsedMs:timings,
  ...(args.includes('--json')?{log}:{})}));
