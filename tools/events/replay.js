// Optional, isolated Bun tool. No dependencies are added to the game.
import {LuaFactory} from 'wasmoon';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fresh} from '../../site/src/sim.js';
import {defaultSeed,width,validSeed} from '../../site/src/terrain.js';
import {interval,routes,flyTo} from '../../site/src/survey.js';

const here=import.meta.dir,args=Bun.argv.slice(2);
const paths=args.filter(a=>!a.startsWith('--'));
const script=await Bun.file(join(here,'flight.lua')).text();
const browser=args.includes('--browser'),godot=args.includes('--godot');
const factory=new LuaFactory();

function reference(){
  const state=fresh('sky',undefined,{terrain:true}),samples=[];
  for(let station=0;station<=20000;station+=interval){
    flyTo(state,defaultSeed,station);
    samples.push({station,tick:state.tick,x:state.plane.position[0],forward:state.s});
  }
  return {format:'3dlab.terrain/1',seed:defaultSeed,tileWidth:width,metres:20000,samples};
}

function stations(doc){
  assert(doc.format==='3dlab.terrain/1'&&validSeed(doc.seed)&&doc.tileWidth===width);
  assert(routes.includes(doc.metres)&&doc.samples.length===1+doc.metres/interval);
  return doc.samples.map(({tick,x,forward,station},i)=>{
    assert(Number.isSafeInteger(tick)&&tick>=0&&(!i||tick>doc.samples[i-1].tick));
    assert(Number.isFinite(x)&&Math.abs(x)<1e6&&Number.isFinite(forward));
    assert(station===i*interval&&forward>=station&&forward<station+1);
    return [tick,x,forward,station,width];
  });
}

// This same function runs with Bun and in a browser worker. Keep the bridge
// limited to primitive numbers and a single, fixed callback.
async function replay(factory,script,rows){
  const events=[],lua=await factory.createEngine({openStandardLibs:false,enableProxy:false});
  try{
    lua.global.set('emit',(...event)=>events.push(event));
    lua.doStringSync(script);
    const station=lua.global.get('station');
    for(const row of rows)station(...row);
    return events;
  }finally{lua.global.close();}
}
function run(cmd,input){
  const result=Bun.spawnSync(cmd,{stdin:input?new TextEncoder().encode(JSON.stringify(input)):'ignore'});
  const err=result.stderr.toString();
  if(!result.success||err.includes('SCRIPT ERROR'))throw Error(err||'Replay failed');
  return JSON.parse(result.stdout.toString().trim().split('\n').at(-1));
}

for(const path of paths.length?paths:[null]){
  if(path)assert(Bun.file(path).size<=1024*1024,'Survey exceeds 1 MiB');
  const doc=path?await Bun.file(path).json():reference();
  const rows=stations(doc);
  const events=await replay(factory,script,rows);
  assert.equal(events.filter(e=>e[0]==='kilometre').length,doc.metres/1000);
  assert.deepEqual(events[0],['enter',0,0,0]);
  if(godot){
    const folder=mkdtempSync(join(tmpdir(),'3dlab-events-'));
    try{
      const file=join(folder,'stations.json');
      await Bun.write(file,JSON.stringify(rows));
      const result=run([process.env.GODOT||'godot','--headless','--path',join(here,'../../godot'),
        '--script',join(here,'flight.gd'),'--',file]);
      assert.deepEqual(result,events);
    }finally{rmSync(folder,{recursive:true,force:true});}
  }
  if(browser){
    const result=run([process.env.PYTHON||'python3',join(here,'browser.py')],{source:replay.toString(),rows,script});
    assert.deepEqual(result,events);
  }
  console.log(JSON.stringify({seed:doc.seed,stations:rows.length,events:events.length,
    runtimes:['Bun + Wasmoon',...(browser?['Offline Chromium + Wasmoon']:[]),...(godot?['Godot + GDScript']:[])],
    ...(args.includes('--json')?{log:events}:{})}));
}
