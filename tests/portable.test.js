import {expect,test} from 'bun:test';
import {initialMap} from '../site/src/sim.js';
import {opts,project,readProject} from '../site/src/project.js';
import {checkSizes,packProject,unpackProject,maxTotal,maxJSON} from '../site/src/portable.js';
import {readArchive,writeArchive} from '../site/src/archive.js';
import {maxBytes} from '../site/src/glb.js';

const settings=project('studio',initialMap,{studio:{...opts('studio'),sun:132,asset:'Imported GLB'}});
const fixture=async name=>({name,bytes:await Bun.file('site/media/'+name+'.glb').arrayBuffer()});
const paths=[['manifest.json',maxJSON],['project.json',maxJSON],['models/01.glb',maxBytes]];
const encode=doc=>new TextEncoder().encode(JSON.stringify(doc));
const decode=bytes=>JSON.parse(new TextDecoder().decode(bytes));
const binary=async blob=>new Uint8Array(await blob.arrayBuffer());

test('portable project without GLBs is a complete settings document',async()=>{
  const zip=await packProject(settings,[],null,false);
  expect(zip.type).toBe('application/zip');
  const [,json]=readArchive(await binary(zip),paths);
  expect(readProject(decode(json))).toEqual(settings);
  expect(await unpackProject(zip)).toEqual({project:settings,models:[],selected:null});
  await expect(packProject(settings,[],null,true)).rejects.toThrow('selection');
  await expect(packProject(settings,[],0,false)).rejects.toThrow('selection');
});

test('deterministic archives keep original GLBs, duplicate display names, pose and selection',async()=>{
  const rig=await fixture('skin'),rotor=await fixture('draco');
  rig.name=rotor.name='Pièce · 01';
  rig.pose={clip:0,time:.3,rate:.5,weights:[]};
  const args=[settings,[rig,rotor],1,true];
  const a=await packProject(...args),b=await packProject(...args);
  expect(await binary(a)).toEqual(await binary(b));
  const saved=await unpackProject(a);
  expect(saved.project.config.studio.asset).toBe('Imported GLB');
  expect(settings.config.studio.asset).toBe('Loadout');
  expect(saved.selected).toBe(1);
  expect(saved.models[0].pose).toEqual(rig.pose);
  expect(saved.models[1].info.draco).toBe(true);
  for(const [i,item] of [rig,rotor].entries()){
    expect(saved.models[i].name).toBe(item.name);
    expect(new Uint8Array(saved.models[i].bytes)).toEqual(new Uint8Array(item.bytes));
  }
});

test('models can accompany a different scene without overriding a built-in source',async()=>{
  const road=project('road',initialMap,{studio:{...opts('studio'),asset:'Kite'}});
  const zip=await packProject(road,[await fixture('meshopt')],0,false);
  const saved=await unpackProject(zip);
  expect(saved.project).toEqual(road);
  expect(saved.models[0].info.meshopt).toBe(true);
});

test('file, aggregate, count and archive size checks precede decoding',async()=>{
  checkSizes([maxBytes,maxBytes]);
  checkSizes(Array(8).fill(500));
  expect(()=>checkSizes(Array(9).fill(500))).toThrow('eight');
  expect(()=>checkSizes([maxBytes+1])).toThrow('32 MiB');
  expect(()=>checkSizes([maxBytes,maxBytes,1])).toThrow('64 MiB');
  await expect(unpackProject({size:maxTotal+2*maxJSON+4097})).rejects.toThrow('too large');
  await expect(packProject(settings,[{name:'../asset',bytes:new ArrayBuffer(1)}],0,true)).rejects.toThrow('name');
});

test('reject damaged ZIPs, extra entries, changed paths and unsupported archive features',async()=>{
  const bytes=await binary(await packProject(settings,[await fixture('draco')],0,true));
  for(const i of [0,6,8,14,18,30,65,bytes.length-32,bytes.length-12,bytes.length-6]){
    const changed=bytes.slice();changed[i]^=1;
    await expect(unpackProject(new Blob([changed]))).rejects.toThrow('ZIP');
  }
  for(const bad of [bytes.slice(0,15),bytes.slice(0,-1),new Uint8Array([...bytes,0])]){
    await expect(unpackProject(new Blob([bad]))).rejects.toThrow('ZIP');
  }
  const [manifest,json,model]=readArchive(bytes,paths);
  for(const path of ['../escape.glb','project.json','models/02.glb']){
    const forged=writeArchive([['manifest.json',manifest],['project.json',json],[path,model]]);
    await expect(unpackProject(forged)).rejects.toThrow('ZIP');
  }
  const extra=writeArchive([['manifest.json',manifest],['project.json',json],['models/01.glb',model],['other',model]]);
  await expect(unpackProject(extra)).rejects.toThrow('ZIP');
});

test('valid ZIP checksums cannot bypass manifest and content validation',async()=>{
  const zip=await packProject(settings,[await fixture('draco')],0,true);
  const [manifest,json,model]=readArchive(await binary(zip),paths);
  const forge=(m,doc=json,glb=model)=>writeArchive([['manifest.json',encode(m)],['project.json',doc],['models/01.glb',glb]]);
  for(const edit of [
    m=>m.format='3dlab.portable/2',m=>m.models=[],m=>m.selected=1,m=>m.selected=null,m=>m.showModel=1,
    m=>m.models[0].name='../x',m=>m.models[0].path='models/02.glb',m=>m.models[0].size++,
    m=>m.models[0].sha256='0'.repeat(64),m=>m.projectSHA256='0'.repeat(64)
  ]){
    const copy=decode(manifest);edit(copy);
    await expect(unpackProject(forge(copy))).rejects.toThrow();
  }
  const changed=model.slice();changed[changed.length-1]^=1;
  await expect(unpackProject(forge(decode(manifest),json,changed))).rejects.toThrow('manifest');
  await expect(unpackProject(forge(decode(manifest),encode({...settings,scene:'road'})))).rejects.toThrow('checksum');
});

test('even a correctly hashed model must pass local GLB preflight',async()=>{
  const item=await fixture('animation');
  const bytes=new Uint8Array(item.bytes);
  const key=new TextEncoder().encode('"generator"');
  const start=Buffer.from(bytes).indexOf(key);
  expect(start).toBeGreaterThan(19);
  bytes.set(new TextEncoder().encode('"uri"      '),start);
  const zip=await packProject(settings,[item],0,true);
  await expect(unpackProject(zip)).rejects.toThrow('Only embedded');
});
