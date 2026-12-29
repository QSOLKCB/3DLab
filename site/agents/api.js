// The same contract serves local scripts, stdin and loopback HTTP.
// Lighting and binary inputs are asynchronous. No live game state is read.
import {inspection,validBatch,runBatch} from './workbench.js';
import {inspectBinary,maxArchive} from './binary.js';
export {maxArchive};
import {terrainInput,surveyRoute} from './terrain.js';
import {lightingInput,measureLight,views,budgets} from './lighting.js';
import {routes,interval} from '../src/survey.js';
import {experiment,maxTicks,readTest} from '../src/test-track.js';
import {chassis,handlingLimits} from '../src/sim.js';
import {readProject} from '../src/project.js';
import {HZ} from '../vendor/clock.js';

export const format='3dlab.agent/1';
export const maxBytes=1048576;
const defaults=[60,100,140];
const settings={...handlingLimits,lateral:[40,160]};
const validGrip=n=>Number.isInteger(n)&&n>=40&&n<=160;
const count=trace=>trace.reduce((sum,[n])=>sum+n,0);
const round=(n,places)=>Number(n.toFixed(places));

export function failure(code,message){
  return {format,ok:false,error:{code,message}};
}

function summary(s){
  return {chassis:s.chassis,lateral:s.lateral,ticks:s.ticks,
    finishSeconds:s.finishSeconds===null?null:round(s.finishSeconds,3),
    metres:round(s.metres,3),averageKmh:round(s.averageKmh,2),peakKmh:round(s.peakKmh,2),
    saturatedTicks:s.saturatedTicks,saturatedPct:round(s.saturatedPct,2),
    barrierTicks:s.barrierTicks,missed:s.missed,unreached:s.unreached,
    missedGates:s.crossings.filter(g=>!g.hit).map(g=>g.gate)};
}

function prefix(trace,ticks){
  const rows=[];
  for(const [n,...controls] of trace){
    const length=Math.min(n,ticks);
    rows.push([length,...controls]);
    ticks-=length;
    if(!ticks)break;
  }
  return rows;
}

const binaryErrors={
  SIZE:'Input exceeds its byte limit.',GLB:'Invalid embedded GLB.',PORTABLE:'Invalid portable project ZIP.'
};
export async function validateBinary(input,kind){
  if(!(input instanceof Blob||input instanceof ArrayBuffer||input instanceof Uint8Array)||
      (kind!==undefined&&kind!=='zip'&&kind!=='glb'))return failure('REQUEST','Supply ZIP or GLB bytes.');
  try{
    const {result,code}=await inspectBinary(input,kind);
    return code?failure(code,binaryErrors[code]):{format,ok:true,command:'validate',result};
  }catch{return failure('IO','Cannot read binary input.');}
}

export function request(message){
  if(message?.format!==format)return failure('VERSION','Expected '+format+'.');
  const {command,input}=message;
  const success=result=>({format,ok:true,command,result});
  const keys=['format','command'];
  if(command!=='list')keys.push('input');
  if(command==='replay'||command==='sweep')keys.push('ticks','lateral');
  if(!['list','validate','inspect','batch','replay','sweep','terrain','lighting'].includes(command)||Object.keys(message).some(k=>!keys.includes(k))){
    return failure('REQUEST','Unknown command or field.');
  }
  if(command==='list')return success({experiments:[{id:'3DL-002',name:'Copper Run',
    input:'3dlab.track/1',hz:HZ,maxTicks,chassis:chassis.map(c=>c.name),
    settings:structuredClone(settings),sweep:[...defaults]},
    {id:'3DL-003',name:'Terrain',input:'3dlab.terrain/1',routes:[...routes],interval,seed:[0,4294967295]},
    {id:'3DL-004',name:'Lighting',input:'3dl-lighting/1',views:[...views],sizes:[...budgets],tick:480}]});

  if(command==='validate'&&(input instanceof Blob||input instanceof ArrayBuffer||input instanceof Uint8Array)){
    return validateBinary(input);
  }
  let data,total;
  const project=command==='inspect'||(command==='validate'&&input?.format==='3dlab.project/1');
  try{
    const json=JSON.stringify(input);
    if(new TextEncoder().encode(json).length>maxBytes){
      return failure('SIZE','Input exceeds 1 MiB.');
    }
    if(command==='batch'){
      // Snapshot once before the first await, including for in-process SDK callers.
      const plan=JSON.parse(json);
      if(!validBatch(plan))return failure('REQUEST','Invalid batch structure or work budget.');
      return runBatch(plan,job=>request({format,...job})).then(success);
    }
    if(command==='terrain'||(command==='validate'&&input?.format==='3dlab.terrain/1')){
      const options=terrainInput(input);
      if(!options)return failure('TERRAIN','Invalid terrain survey.');
      return success(command==='validate'?options:surveyRoute(options));
    }
    if(command==='lighting'||(command==='validate'&&input?.format==='3dl-lighting/1')){
      const options=lightingInput(input);
      if(!options)return failure('LIGHTING','Invalid lighting capture.');
      if(command==='validate')return success(options);
      return measureLight(options).then(success).catch(()=>failure('IO','Cannot rebuild lighting prepass.'));
    }
    if(project){
      const checked=readProject(input);
      if(command==='inspect')return success(inspection(checked));
      const {format,scene}=checked;
      return success({format,scene});
    }
    data=readTest(input);
    total=count(data.trace);
  }catch{
    if(command==='batch')return failure('REQUEST','Invalid batch structure or work budget.');
    return project?failure('PROJECT','Invalid 3D Lab project.'):failure('TRACE','Invalid Copper Run trace.');
  }
  if(command==='validate')return success({format:data.format,hz:HZ,ticks:total});

  const {ticks=total,lateral=command==='replay'?data.lateral:defaults}=message;
  if(!Number.isInteger(ticks)||ticks<1||ticks>total)return failure('TICKS','Choose 1 to '+total+' input ticks.');
  const grips=command==='replay'?[lateral]:lateral;
  if(!Array.isArray(grips)||!grips.length||grips.length>121||new Set(grips).size!==grips.length||
     !Array.from(grips).every(validGrip)){
    return failure('LATERAL','Use distinct whole percentages from 40 to 160. Replay takes one value and sweep takes an array.');
  }
  // Validate the whole capture before applying a prefix. Always discard saved scores.
  const {compare}=experiment({...data,trace:prefix(data.trace,ticks)});
  const runs=grips.flatMap(grip=>compare(grip).report.runs.map(summary));
  return success({hz:HZ,ticks,setup:data.setup,runs});
}

// A little space for the envelope in addition to the browser's 1 MiB trace.
export const maxRequest=maxBytes+4096;
export function binaryKind(bytes){
  if(bytes[0]===80&&bytes[1]===75)return 'zip';
  if(bytes[0]===103&&bytes[1]===108&&bytes[2]===84&&bytes[3]===70)return 'glb';
}
export function handle(bytes){
  const kind=binaryKind(bytes);
  if(kind)return validateBinary(bytes,kind);
  if(bytes.byteLength>maxRequest)return failure('SIZE','Request exceeds the byte limit.');
  let message;
  try{message=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
  catch{return failure('JSON','Expected one UTF-8 JSON request.');}
  return request(message);
}
