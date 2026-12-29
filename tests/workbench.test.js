import {test,expect} from 'bun:test';
import {batch,inspect,validate,replay,sweep,terrain,lighting} from '../site/agents/sdk.js';
import {format,request} from '../site/agents/api.js';
import {serve} from '../tools/agent-api.js';

const read=name=>Bun.file(new URL('../site/agents/'+name+'.json',import.meta.url)).json();
const project=await read('Project'),example=await read('Workbench');
const [track,flight,light]=example.jobs;
const check={id:'map',command:'inspect',input:project};
const plan=(...jobs)=>({format:'3dlab.batch/1',jobs});
const repeat=(job,n)=>plan(...Array.from({length:n},(_,i)=>({...job,id:String(i)})));

test('inspect derives route and scenery from a checked map and saved scene',()=>{
  const r=inspect(project).result;
  expect(r.map).toEqual({width:15,height:11,reachableCells:91,walkableCells:91,isolatedCells:0,steps:34});
  expect(r.sky).toEqual({terrain:false,seed:1983,detail:'reference'});
  const edited={...project,scene:'sky',map:{format:'le/1',name:'Pocket',rows:['#######','#SaAE.#','#######']},
    world:[[5,1,'slate']]};
  const result=inspect(edited).result;
  expect(result.map).toEqual({width:7,height:3,reachableCells:4,walkableCells:5,isolatedCells:1,steps:3});
  expect(result.placements).toEqual({slate:1});
  expect(result.settings.time).toBe('Daylight');
  expect(inspect({...edited,world:[[3,1,'moss']]}).error.code).toBe('PROJECT');
  expect(inspect(flight.input).error.code).toBe('PROJECT');
  expect(validate(project).result).toEqual({format:project.format,scene:'road'});
});

test('ordered batch matches independent commands and snapshots input before awaiting',async()=>{
  const input=structuredClone(plan(light,check,{id:'bad',command:'validate',input:{}},
    {id:'lap',command:'replay',input:track.input},track,flight));
  const pending=batch(input);
  input.jobs[1].input.scene='sky';
  input.jobs.length=0;
  const {jobs,passed,failed}= (await pending).result;
  expect([passed,failed]).toEqual([5,1]);
  expect(jobs[0].result).toEqual((await lighting(light.input)).result);
  expect(jobs[1].result).toEqual(inspect(project).result);
  expect(jobs[2]).toEqual({id:'bad',command:'validate',ok:false,code:'TRACE'});
  expect(jobs[3].result).toEqual(replay(track.input).result);
  expect(jobs[4].result).toEqual(sweep(track.input,{ticks:120,lateral:[60,140]}).result);
  expect(jobs[5].result.summary).toEqual(terrain(flight.input).result.summary);
  expect(jobs[5].result.stations).toBe(26);
  expect(jobs[5].result.samples).toBeUndefined();
});

test('reject ambiguous, recursive and over-budget plans before execution',async()=>{
  const invalid=[null,{},plan(),plan(check,check),plan({...check,id:'bad id'}),plan({...check,id:'a'.repeat(49)}),
    plan({...check,command:'batch'}),plan({...check,ticks:1}),plan({...check,path:'Project.json'}),
    plan({...check,input:undefined}),plan({...track,lateral:Array(9).fill(50)}),repeat(check,33),repeat(track,9),
    repeat({...flight,input:{...flight.input,metres:20000}},6)];
  for(const input of invalid)expect((await batch(input)).error.code).toBe('REQUEST');
  expect((await batch(repeat(check,32))).result.passed).toBe(32);
  expect((await batch(repeat(track,8))).result.passed).toBe(8);
  expect((await batch(plan({...check,input:'x'.repeat(1048576)}))).error.code).toBe('SIZE');
  expect(request({format,command:'inspect',input:project,ticks:1}).error.code).toBe('REQUEST');
});

test('loopback POST returns a completed mixed report and rejects malformed envelopes',async()=>{
  const server=serve(0);
  try{
    for(const input of [plan(check,{...track,ticks:0}),plan(check,check)]){
      const reply=await fetch('http://127.0.0.1:'+server.port+'/v1',{method:'POST',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({format,command:'batch',input})});
      const expected=await batch(input);
      expect(reply.status).toBe(expected.ok?200:400);
      expect(await reply.json()).toEqual(expected);
    }
  }finally{server.stop(true);}
});
