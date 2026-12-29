import {heightModule} from '../vendor/height.js';
import {heightGrid,validSeed} from './terrain.js';

// Only instantiate the small bundled kernel. Never take Wasm from projects.
// A new instance owns its scratch buffer. tile() finishes reading the grid
// before requesting another, and no tile retains this view.
export function rustGrid(wasm=globalThis.WebAssembly){
  const bytes=Uint8Array.from(atob(heightModule),c=>c.charCodeAt(0));
  const {memory,generate}=new wasm.Instance(new wasm.Module(bytes)).exports;
  const ptr=generate(0,0,0);
  if(!ptr)throw Error('Missing height buffer');
  const data=new Float64Array(memory.buffer,ptr,729);
  for(const args of [[0,0,0],[4294967295,-1,521]]){
    const reference=heightGrid(...args);
    if(generate(...args)!==ptr||!reference.every((h,i)=>Object.is(h,data[i])))
      throw Error('Terrain self-check failed');
  }
  return (seed,x,s)=>{
    if(!validSeed(seed)||!Number.isInteger(x)||!Number.isInteger(s)||
       Math.max(Math.abs(x),Math.abs(s))>1000000)return null;
    if(generate(seed,x,s)!==ptr||memory.buffer!==data.buffer)throw Error('Height buffer changed');
    return data;
  };
}

export function generator(useRust,create=rustGrid){
  let fast=null;
  const stats={wasm:0,js:0,failed:false};
  if(useRust){
    try{fast=create();}
    catch{stats.failed=true;}
  }
  function grid(seed,x,s){
    if(fast){
      try{
        const values=fast(seed,x,s);
        if(values){stats.wasm++;return values;}
      }catch{fast=null;stats.failed=true;}
    }
    stats.js++;
    return heightGrid(seed,x,s);
  }
  return {grid,stats};
}
