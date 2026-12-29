// bun examples/workbench.js [plan.json [project.json ...]]
import {batch} from '../site/agents/sdk.js';

const [path='site/agents/Workbench.json',...projects]=Bun.argv.slice(2);
const plan=await Bun.file(path).json();
for(const [index,file] of projects.entries()){
  plan.jobs.push({id:'project-'+index,command:'inspect',input:await Bun.file(file).json()});
}
const reply=await batch(plan);
console.log(JSON.stringify(reply));
if(!reply.ok||reply.result.failed)process.exitCode=1;
