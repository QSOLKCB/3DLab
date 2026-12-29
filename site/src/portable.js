import {readArchive,writeArchive} from './archive.js';
import {readProject} from './project.js';
import {readGLB,maxBytes} from './glb.js';

const format='3dlab.portable/1';
export const maxModels=8,maxTotal=64*1024*1024,maxJSON=256*1024;
const paths=[['manifest.json',maxJSON],['project.json',maxJSON],
  ...Array.from({length:maxModels},(_,i)=>['models/0'+(i+1)+'.glb',maxBytes])];
const text=new TextDecoder('utf-8',{fatal:true});
function json(data){
  const raw=new TextEncoder().encode(JSON.stringify(data,null,2)+'\n');
  if(raw.length>maxJSON)throw Error('Project metadata exceeds 256 KiB.');
  return raw;
}
export async function hash(bytes){
  if(!globalThis.crypto?.subtle)throw Error('Open 3D Lab from the offline HTML, localhost or HTTPS to use portable projects.');
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');
}
export function checkSizes(sizes){
  if(sizes.length>maxModels)throw Error('A project can hold up to eight GLBs.');
  if(sizes.some(n=>n>maxBytes))throw Error('Maximum GLB size is 32 MiB.');
  if(sizes.reduce((sum,n)=>sum+n,0)>maxTotal)throw Error('Combined GLBs exceed 64 MiB.');
}
function checkName(name){
  if(typeof name!=='string'||!name.trim()||name.length>128||/[\\/\x00-\x1f\x7f]/.test(name))
    throw Error('Invalid model name.');
}
function checkSelection(count,selected,showModel){
  if(typeof showModel!=='boolean'||(count===0?selected!==null||showModel:
    !Number.isInteger(selected)||selected<0||selected>=count))throw Error('Invalid model selection.');
}

// project.json is a complete v1 settings file when extracted on its own.
// The manifest binds the studio to the exact original GLB bytes in the ZIP.
export async function packProject(project,models,selected,showModel){
  checkSizes(models.map(m=>m.bytes.byteLength));
  checkSelection(models.length,selected,showModel);
  const settings=json(readProject(project)),assets=[],entries=[];
  for(const [i,m] of models.entries()){
    checkName(m.name);
    const bytes=new Uint8Array(m.bytes),path=paths[i+2][0];
    assets.push({path,name:m.name,size:bytes.length,sha256:await hash(bytes),pose:m.pose??null});
    entries.push([path,bytes]);
  }
  const manifest=json({format,projectSHA256:await hash(settings),selected,showModel,models:assets});
  return writeArchive([['manifest.json',manifest],['project.json',settings],...entries]);
}

export const maxArchive=maxTotal+2*maxJSON+4096;
export async function readPortable(file,checkModel){
  if(file.size>maxArchive)throw Error('Project archive is too large.');
  const [manifest,settings,...parts]=readArchive(new Uint8Array(await file.arrayBuffer()),paths);
  const m=JSON.parse(text.decode(manifest));
  if(m?.format!==format||!Array.isArray(m.models)||m.models.length!==parts.length)
    throw Error('Invalid project manifest.');
  checkSizes(parts.map(p=>p.length));
  checkSelection(parts.length,m.selected,m.showModel);
  if(m.projectSHA256!==await hash(settings))throw Error('Project JSON checksum mismatch.');
  const project=readProject(JSON.parse(text.decode(settings))),models=[];
  let triangles=0;
  for(const [i,part] of parts.entries()){
    const entry=m.models[i];
    checkName(entry?.name);
    if(entry.path!==paths[i+2][0]||entry.size!==part.length||entry.sha256!==await hash(part))
      throw Error('Model '+(i+1)+' does not match its manifest.');
    const bytes=part.slice().buffer;
    const parsed=readGLB(bytes),{info}=parsed;
    triangles+=info.triangles;
    if(triangles>1500000)throw Error('Combined models exceed 1,500,000 triangles.');
    const pose=checkModel?await checkModel(bytes,parsed,entry.pose):entry.pose;
    models.push({name:entry.name,bytes,info,pose});
  }
  if(m.showModel)project.config.studio.asset='Imported GLB';
  return {manifest:m,bundle:{project,models,selected:m.selected}};
}

export async function unpackProject(file){
  return (await readPortable(file)).bundle;
}

export function validatedPose(pose,durations,count){
  if(pose==null)return null;
  const {clip,time,rate,weights}=pose;
  if(!Number.isInteger(clip)||clip< -1||clip>=durations.length||
     !Number.isFinite(time)||time<0||time>(durations[clip]??0)||
     ![.25,.5,1,2].includes(rate)||!Array.isArray(weights)||weights.length!==count||
     !weights.every(Number.isFinite))throw Error('Invalid saved model pose.');
  const result={clip,time,rate,weights};
  if(pose.blend!==undefined){
    const b=pose.blend;
    if(!b||clip<0||!Number.isInteger(b.clip)||b.clip<0||b.clip>=durations.length||b.clip===clip||
       !Number.isFinite(b.weight)||b.weight<0||b.weight>1)throw Error('Invalid clip blend.');
    result.blend={clip:b.clip,weight:b.weight};
  }
  return result;
}
