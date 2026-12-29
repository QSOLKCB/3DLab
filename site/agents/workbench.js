// Inspect the saved project only. No renderer, files or mutable session state.
import {Level} from '../vendor/level.js';
import {terrainInput} from './terrain.js';

export function inspection({scene,map,world=[],config}){
  const {width,height,steps,reachableCells,walkableCells}=Level.check(map);
  const {time,haze,shadow,wire,resolution}=config[scene];
  const {seed,terrain,detail='reference'}=config.sky;
  const placements={};
  for(const [,,kind] of world)placements[kind]=(placements[kind]??0)+1;
  return {format:'3dlab.inspection/1',scene,settings:{time,haze,shadow,wire,resolution},
    sky:{seed,terrain,detail},placements,
    map:{width,height,steps,reachableCells,walkableCells,isolatedCells:walkableCells-reachableCells}};
}

// Preflight the entire job list before doing any simulations. No nested batches.
export function validBatch(plan){
  if(plan?.format!=='3dlab.batch/1'||Object.keys(plan).length!==2||
    !Array.isArray(plan.jobs)||!plan.jobs.length||plan.jobs.length>32)return false;
  const ids=new Set();
  let runs=0,metres=0;
  for(const job of plan.jobs){
    if(typeof job?.id!=='string'||!/^[a-zA-Z0-9_-]{1,48}$/.test(job.id)||ids.has(job.id)||
      !Object.hasOwn(job,'input'))return false;
    ids.add(job.id);
    const {command,input,lateral}=job;
    const keys=['id','command','input'];
    if(command==='replay'||command==='sweep')keys.push('ticks','lateral');
    if(!['validate','inspect','replay','sweep','terrain','lighting'].includes(command)||
      Object.keys(job).some(k=>!keys.includes(k)))return false;
    if(command!=='validate'&&command!=='inspect')runs++;
    if(command==='terrain')metres+=terrainInput(input)?.metres??0;
    if(command==='sweep'&&Array.isArray(lateral)&&lateral.length>8)return false;
  }
  return runs<=8&&metres<=100000;
}

export async function runBatch(plan,execute){
  const jobs=[];
  let passed=0;
  for(const {id,...job} of plan.jobs){
    const {command}=job;
    const reply=await execute(job);
    if(!reply.ok){
      jobs.push({id,command,ok:false,code:reply.error.code});
      continue;
    }
    let {result}=reply;
    if(command==='terrain'){
      const {seed,metres,samples,summary}=result;
      result={seed,metres,stations:samples.length,summary};
    }
    jobs.push({id,command,ok:true,result});
    passed++;
  }
  return {format:'3dlab.report/1',passed,failed:jobs.length-passed,jobs};
}
