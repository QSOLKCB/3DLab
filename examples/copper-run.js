// bun examples/copper-run.js [Copper-Run.json] [--compare]
import {sweep,compare} from '../site/agents/sdk.js';
import {failure,maxBytes} from '../site/agents/api.js';

async function load(path){
  const file=Bun.file(path);
  if(!await file.exists())return failure('IO','Cannot open input.');
  if(file.size>maxBytes)return failure('SIZE','Input exceeds 1 MiB.');
  let input;
  try{input=await file.json();}
  catch{return failure('JSON','Expected one UTF-8 JSON input.');}
  return sweep(input,{lateral:[60,100,140]});
}

const args=process.argv.slice(2);
const path=args.find(a=>a!=='--compare')??new URL('../site/agents/Copper-Run.json',import.meta.url);
const reply=await load(path);
if(args.includes('--compare')&&reply.ok)console.log(JSON.stringify(compare(reply.result,100,140)));
else console.log(JSON.stringify(reply));
if(!reply.ok)process.exitCode=reply.error.code==='IO'?3:2;
