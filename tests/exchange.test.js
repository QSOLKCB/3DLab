import {expect,test} from 'bun:test';
import {initialMap,advance,fresh} from '../site/src/sim.js';
import {inspectGLB} from '../site/src/glb.js';
import {bank,initialSound,synthesise} from '../site/src/audio.js';
import {opts,project,readProject} from '../site/src/project.js';

test('live mass, thrust and impulse affect the next physics tick',()=>{
  const step=(id,key,value)=>{
    const a=fresh(id);
    advance(a,{forward:id==='road'?1:0,side:0,jump:true},{...opts(id),[key]:value});
    return a;
  };
  expect(step('road','mass',65).speed).toBeGreaterThan(step('road','mass',155).speed);
  expect(step('sky','thrust',40).speed).toBeLessThan(step('sky','thrust',180).speed);
  for(const id of ['range','flag'])expect(step(id,'jump',160).y).toBeGreaterThan(step(id,'jump',60).y);
});

test('local synthesis is reproducible for each game cue and writes stereo PCM',async()=>{
  for(const [name,data] of Object.entries(bank)){
    const {wav,stats,recipe}=await synthesise(name,data);
    expect(recipe.format).toBe('demolab.v1');
    expect(stats.frames).toBe(data.duration*48);
    expect(stats.peak).toBeGreaterThan(0);
    expect(wav.length).toBe(44+stats.frames*4);
    expect(wav).toEqual((await synthesise(name,initialSound(name))).wav);
  }
  await expect(synthesise('drive',{...bank.drive,duration:1})).rejects.toThrow();
});

test('project JSON captures a validated map, controls and six effects, without file paths',()=>{
  const config={road:{...opts('road'),mass:145,wire:true,sun:135},studio:{...opts('studio'),asset:'Imported GLB'}};
  const saved=project('road',initialMap,config);
  expect(config.studio.asset).toBe('Imported GLB');
  expect(saved.config.studio.asset).toBe('Loadout');
  expect(saved.config.road).toEqual(config.road);
  expect(saved.sounds).toEqual(bank);
  expect(readProject(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  for(const corrupt of [
    p=>p.config.road.mass=2000,p=>p.config.sky.time='invalid',p=>p.config.flag.wire='true',
    p=>p.map.rows=[],p=>p.sounds.air.duration=-5,p=>p.scene='unknown',p=>p.config.studio.asset='Imported GLB'
  ]){
    const copy=structuredClone(saved);corrupt(copy);
    expect(()=>readProject(copy)).toThrow();
  }
});

test('shipped models are self-contained static triangles',async()=>{
  for(const name of ['swift','foundry','kite']){
    const bytes=await Bun.file('site/media/'+name+'.glb').arrayBuffer();
    expect(inspectGLB(bytes).triangles).toBeGreaterThan(4000);
    expect(()=>inspectGLB(bytes.slice(0,-1))).toThrow();
  }
});

test('reject external references, malformed clips, broken scene graphs and excessive mesh counts before parsing',async()=>{
  const bytes=await Bun.file('site/media/kite.glb').arrayBuffer();
  for(const edit of [
    d=>d.images=[{uri:'texture.png'}],d=>d.buffers[0].uri='external.bin',
    d=>d.animations=[{}],d=>d.nodes[0].children=[0],d=>d.accessors[0].count=3000001,
    d=>d.meshes[0].primitives[0].mode=1
  ]){
    expect(()=>inspectGLB(rewrite(bytes,edit))).toThrow();
  }
});

const fixture=name=>Bun.file('site/media/'+name+'.glb').arrayBuffer();
function rewrite(bytes,edit){
  const end=20+new DataView(bytes).getUint32(12,true);
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,end-20)));
  edit(doc);
  const json=new TextEncoder().encode(JSON.stringify(doc)),size=Math.ceil(json.length/4)*4;
  const packed=new Uint8Array(bytes.byteLength-end+20+size).fill(32);
  packed.set(new Uint8Array(bytes,0,20));packed.set(json,20);packed.set(new Uint8Array(bytes,end),20+size);
  const v=new DataView(packed.buffer);
  v.setUint32(8,packed.length,true);v.setUint32(12,size,true);
  return packed.buffer;
}

test('models exercise real clips, skin, morph, Draco and Meshopt paths',async()=>{
  for(const [name,triangles,clips,skins,morphs] of [
    ['animation',2776,2,0,0],['skin',6432,1,1,0],['morph',6432,1,0,1],
    ['draco',2776,0,0,0],['meshopt',2776,0,0,0]
  ]){
    const data=await fixture(name);
    expect(inspectGLB(data)).toMatchObject({triangles,clips,skins,morphs,draco:name==='draco',meshopt:name==='meshopt'});
    for(const uri of ['https://example.invalid/model.bin','file:///model.bin','../texture.png','data:,x']){
      expect(()=>inspectGLB(rewrite(data,d=>d.buffers[0].uri=uri))).toThrow('Only embedded');
      expect(()=>inspectGLB(rewrite(data,d=>d.images=[{uri}]))).toThrow('Only embedded');
    }
  }
});

test('reject malformed bindings, missing joints, mismatched shape data and unsafe compressed ranges',async()=>{
  const mutations=[
    ['animation',d=>d.animations[0].channels[0].target.node=999],
    ['animation',d=>d.animations[0].samplers[0].input=0],
    ['animation',d=>d.animations[0].samplers[0].interpolation='invalid'],
    ['skin',d=>d.skins[0].joints[0]=999],
    ['skin',d=>d.skins[0].inverseBindMatrices=0],
    ['skin',d=>delete d.meshes[0].primitives[0].attributes.JOINTS_0],
    ['morph',d=>d.meshes[0].primitives[0].targets[0].POSITION=3],
    ['morph',d=>d.animations[0].channels[0].target.path='translation'],
    ['draco',d=>d.meshes[0].primitives[0].extensions.KHR_draco_mesh_compression.bufferView=999],
    ['meshopt',d=>d.bufferViews[0].extensions.EXT_meshopt_compression.count=1e9],
    ['meshopt',d=>d.bufferViews[0].extensions.EXT_meshopt_compression.byteOffset=1e9],
    ['meshopt',d=>d.bufferViews[0].extensions.EXT_meshopt_compression.buffer=1],
    ['meshopt',d=>d.buffers[1].uri='remote.bin']
  ];
  for(const [name,mutate] of mutations){
    const data=await fixture(name);
    expect(()=>inspectGLB(rewrite(data,mutate))).toThrow();
  }
});
