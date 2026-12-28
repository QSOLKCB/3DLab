import {test,expect} from 'bun:test';
import {format,handle,request,maxBytes,maxRequest} from '../site/agents/api.js';
import {list,validate,replay,sweep,compare} from '../site/agents/sdk.js';
import {project} from '../site/src/project.js';
import {initialMap} from '../site/src/sim.js';
import {testInput,referenceTrace} from '../site/src/test-track.js';
import {serve} from '../tools/agent-api.js';

const input=await Bun.file(new URL('../site/agents/Copper-Run.json',import.meta.url)).json();
const message={format,command:'sweep',input};

function rejected(reply,code){
  expect(reply).toEqual({format,ok:false,error:{code,message:expect.any(String)}});
}

test('the exported Copper Run controls are the actual 3DL-002 capture',()=>{
  const raw=testInput(referenceTrace());
  expect(input).toMatchObject(raw);
  expect(input.runs.length).toBe(3);
  const stock=sweep(raw);
  expect(stock.ok).toBe(true);
  expect(stock.result.runs).toHaveLength(9);
  const tampered=structuredClone(input);
  tampered.runs[0].ticks=1;
  tampered.stock=null;
  expect(sweep(tampered)).toEqual(stock);
  expect(tampered.runs[0].ticks).toBe(1);
  expect(validate(input).result).toEqual({format:'3dlab.track/1',ticks:7200,hz:120});
  const item=list().result.experiments[0];
  expect(item.chassis).toEqual(['Jackal','Mako','Rampart']);
  item.settings.grip[0]=1;
  item.sweep.reverse();
  expect(list().result.experiments[0].settings.grip).toEqual([40,160]);
  expect(list().result.experiments[0].sweep).toEqual([60,100,140]);
});

test('validate uses the project loader without loading assets or executing a replay',()=>{
  const data=project('road',initialMap,{});
  expect(validate(data).result).toEqual({format:'3dlab.project/1',scene:'road'});
  rejected(replay(data),'TRACE');
  data.config.road.grip=10;
  rejected(validate(data),'PROJECT');
  data.config.road.grip=100;
  data.map.rows=['#'];
  rejected(validate(data),'PROJECT');
});

test('SDK handles prefixes, early finishes, grip order and gate deltas',()=>{
  const partial=replay(input,{lateral:100,ticks:2800}).result;
  expect(partial.runs.map(r=>r.ticks)).toEqual([2800,2753,2800]);
  expect(partial.runs.map(r=>r.finishSeconds)).toEqual([null,22.942,null]);
  const one=replay(input,{ticks:1}).result;
  expect(one.runs[0]).toMatchObject({lateral:60,ticks:1,unreached:10,missedGates:[],finishSeconds:null});
  const result=sweep(input,{lateral:[140,100]}).result;
  expect(result.runs.map(r=>r.lateral)).toEqual([140,140,140,100,100,100]);
  expect(compare(result,100,140)[2]).toEqual({chassis:'Rampart',finishTickDelta:-11,
    saturatedTickDelta:-182,averageKmhDelta:.43,peakKmhDelta:.73,addedMisses:[3],recovered:[]});
  expect(compare(result,140,100)[2].recovered).toEqual([3]);
  expect(()=>compare(result,60,100)).toThrow(RangeError);
  const short=sweep(input,{ticks:1323}).result;
  expect(compare(short,100,140)[2]).toMatchObject({finishTickDelta:null,addedMisses:[],recovered:[]});
});

test('invalid requests never return partial runs, even after a valid prefix',()=>{
  rejected(request({...message,format:'3dlab.agent/2'}),'VERSION');
  rejected(request({...message,command:'run-script'}),'REQUEST');
  rejected(request({...message,filename:'local.json'}),'REQUEST');
  rejected(request({format,command:'list',ticks:1}),'REQUEST');
  rejected(handle(new Uint8Array([255,0])),'JSON');
  rejected(handle(new Uint8Array(maxRequest+1)),'SIZE');
  rejected(validate({...input,notes:' '.repeat(maxBytes)}),'SIZE');
  for(const x of [null,0,1.5,7201,'2'])rejected(replay(input,{ticks:x}),'TICKS');
  for(const x of [[],[60,60],[60,false],[60,161],null,60,[55.1]])rejected(sweep(input,{lateral:x}),'LATERAL');
  for(const x of [[],[140],true,39,161])rejected(replay(input,{lateral:x}),'LATERAL');
  for(const tail of [[0,1,0,false],[10800,0,0,true],[1,0,2,false],[1,1,0,1],null]){
    rejected(sweep({...input,trace:[[1,1,0,false],tail]},{ticks:1}),'TRACE');
  }
});

test('opt-in loopback endpoint accepts only bounded JSON POST requests from local clients',async()=>{
  const server=serve(0);
  try{
    const post=(body,headers={},path='v1')=>fetch(server.url+path,{method:'POST',
      headers:{'content-type':'application/json',...headers},body});
    const valid=await post(JSON.stringify(message));
    expect(valid.status).toBe(200);
    expect(await valid.json()).toEqual(sweep(input));
    const invalid=await post(JSON.stringify({...message,input:{...input,trace:[]}}));
    expect(invalid.status).toBe(400);
    rejected(await invalid.json(),'TRACE');
    for(const [status,response] of [[403,await post('{}',{origin:'https://example.invalid'})],
      [415,await post('{}',{'content-type':'text/plain'})],[404,await post('{}',{},'other')],
      [400,await post('{')],[413,await post(' '.repeat(maxRequest+1))]]){
      expect(response.status).toBe(status);
      expect((await response.json()).ok).toBe(false);
    }
  }finally{server.stop(true);}
});

test('agent discovery and validation cover both surveys without running them',async()=>{
  const terrain={format:'3dlab.terrain/1',seed:0,metres:5000};
  const light={format:'3dl-lighting/1',view:'kerb'};
  const [,flight,shadow]=list().result.experiments;
  expect(flight.routes).toEqual([1000,5000,20000,100000]);
  expect(shadow.views).toEqual(['chase','overhead','kerb']);
  shadow.sizes.length=0;
  flight.routes.reverse();
  expect(list().result.experiments[2].sizes).toEqual([1024,512,256,128,0]);
  expect(validate({...terrain,summary:{mismatches:1}}).result).toEqual(terrain);
  expect(validate(light).result).toEqual({...light,selectedSize:256,baked:true,contacts:true});
  for(const [command,input] of [['terrain',terrain],['lighting',light]]){
    for(const extra of [{ticks:1},{lateral:100},{url:'remote'}]){
      rejected(await request({format,command,input,...extra}),'REQUEST');
    }
    rejected(validate({...input,tick:0,simulationHz:0}),command.toUpperCase());
  }
  rejected(await request({format,command:'terrain',input:light}),'TERRAIN');
  rejected(await request({format,command:'lighting',input:terrain}),'LIGHTING');
});

test('loopback replays surveys from the local inputs and waits for lighting',async()=>{
  const server=serve(0);
  try{
    const post=async(command,input)=>{
      const response=await fetch(server.url+'v1',{method:'POST',
        headers:{'content-type':'application/json'},body:JSON.stringify({format,command,input})});
      expect(response.status).toBe(200);
      return (await response.json()).result;
    };
    const sample=await post('terrain',{format:'3dlab.terrain/1',seed:1983,metres:1000});
    expect(sample.samples).toHaveLength(26);
    expect(sample.samples[0]).toMatchObject({softwareCalls:24,softwareTriangles:29839,webgl2Calls:25,webgl2Triangles:31359});
    const [chase]=await Bun.file(new URL('../docs/lighting.json',import.meta.url)).json();
    const capture=await post('lighting',{format:'3dl-lighting/1',view:'chase'});
    expect(capture).toEqual(chase);
  }finally{server.stop(true);}
},15000);

test('raw binary validation preserves the JSON limits and supports local HTTP',async()=>{
  const {validateBinary}=await import('../site/agents/sdk.js');
  const {packProject}=await import('../site/src/portable.js');
  const bytes=await Bun.file('site/media/kite.glb').arrayBuffer();
  const models=Array.from({length:4},(_,i)=>({name:'Kite '+i,bytes}));
  const zip=await packProject(project('studio',initialMap,{}),models,2,true);
  expect(zip.size).toBeGreaterThan(maxRequest);
  const reply=await validate(zip);
  expect(reply.result).toMatchObject({format:'3dlab.portable/1',selected:2,showModel:true,triangles:4*4436});
  const padded=new Uint8Array(zip.size+8);
  padded.set(new Uint8Array(await zip.arrayBuffer()),4);
  expect(await handle(padded.subarray(4,-4))).toEqual(reply);
  expect(await validateBinary(bytes,'glb')).toEqual(await validate(new Uint8Array(bytes)));
  rejected(await validateBinary('file.glb'),'REQUEST');
  rejected(await validateBinary(zip,'glb'),'GLB');
  rejected(await validateBinary(new Uint8Array(10),'zip'),'PORTABLE');
  rejected(await validateBinary(new Blob([new Uint8Array(32*1024*1024+1)]),'glb'),'SIZE');
  const server=serve(0);
  try{
    const post=async(type,body,status)=>{
      const res=await fetch(server.url+'v1',{method:'POST',headers:{'Content-Type':type},body});
      expect(res.status).toBe(status);
      return res.json();
    };
    expect(await post('application/zip',zip,200)).toEqual(reply);
    expect(await post('model/gltf-binary',bytes,200)).toEqual(await validate(bytes));
    rejected(await post('application/zip',zip.slice(0,-1),400),'PORTABLE');
    rejected(await post('model/gltf-binary',zip,400),'GLB');
    rejected(await post('application/json',zip,413),'SIZE');
    rejected(await post('application/octet-stream',bytes,415),'REQUEST');
  }finally{server.stop(true);}
},15000);
