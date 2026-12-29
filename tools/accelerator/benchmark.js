// Linux control. Never load a model, project or network path as native code.
import {dlopen,toArrayBuffer} from 'bun:ffi';
import {heightGrid,tile} from '../../site/src/terrain.js';
import assert from 'node:assert/strict';

const methods={js:heightGrid},info={},out='build/accelerator/';
for(const file of ['rust.so','cpp.so','rust.wasm','clang.wasm','em.wasm']){
  const path=out+file;
  if(file==='em.wasm'&&!Bun.argv.includes('--em'))continue;
  const native=file.endsWith('.so');
  const bytes=await Bun.file(path).arrayBuffer();
  const start=performance.now();
  const api=native?dlopen(path,{generate:{args:['u32','i32','i32'],returns:'ptr'}}).symbols:
    new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
  api._initialize?.();
  const pointer=api.generate(0,0,0);
  assert(pointer);
  const grid=native?new Float64Array(toArrayBuffer(pointer,0,729*8)):
    new Float64Array(api.memory.buffer,pointer,729);
  info[file]={firstGridMs:performance.now()-start,fileBytes:bytes.byteLength,
    linearBytes:api.memory?.buffer.byteLength};
  assert(!api.generate(0,-1000001,0));
  methods[file]=(seed,x,s)=>{
    if(api.generate(seed,x,s)!==pointer)throw Error('Scratch buffer moved');
    return grid;
  };
}
for(let i=0;i<1000;i++){
  const seed=[0,42,1983,2026,4294967295][i%5];
  const x=(i*3571)%2000001-1000000,s=1000000-(i*6521)%2000001;
  const expected=heightGrid(seed,x,s);
  for(const [name,run] of Object.entries(methods)){
    const actual=run(seed,x,s);
    for(let j=0;j<729;j++)if(!Object.is(actual[j],expected[j]))
      throw Error([name,seed,x,s,j,actual[j],expected[j]].join(' '));
  }
}

const names=Object.keys(methods),results={};
for(const stage of ['grid','livingTile']){
  const times=results[stage]={};
  let expected;
  for(let round=0;round<=names.length;round++){
    for(const name of names){
      const generate=methods[name];
      let sum=0;
      const start=performance.now();
      for(let s=0;s<100;s++)for(let x=-3;x<=3;x++){
        if(stage==='grid')sum+=generate(1983,x,s)[364];
        else sum+=tile(1983,x,s,true,generate).normal[937];
      }
      const ms=performance.now()-start;
      expected??=sum;
      assert.equal(sum,expected);
      if(round)(times[name]??=[]).push(ms);
    }
    names.push(names.shift());
  }
}
console.log(JSON.stringify({bun:Bun.version,gridsChecked:1000,tilesPerPass:700,info,results},null,2));
