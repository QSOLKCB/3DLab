import {expect,test} from 'bun:test';
import {rustGrid,generator} from '../site/src/accelerator.js';
import {heightGrid,tile,stream,width,border,forest} from '../site/src/terrain.js';

test('Rust Wasm and JS match every halo value, mesh attribute and tree across 1,000 tiles',()=>{
  const grid=rustGrid();
  for(let i=0;i<1000;i++){
    const seed=i<4?[0,42,1983,4294967295][i]:Math.imul(0x9e3779b9,i)>>>0;
    const x=i<3?i-1:i*3571%2000001-1000000,s=i<3?-i:1000000-i*6521%2000001;
    const living=!!(i%2);
    const reference=heightGrid(seed,x,s);
    expect(grid(seed,x,s).every((v,j)=>Object.is(v,reference[j]))).toBe(true);
    const a=tile(seed,x,s,living,grid),b=tile(seed,x,s,living);
    const other=tile(seed,x,s+1,living);
    expect(border(a,other).first).toBeNull();
    expect(a).toEqual(b);
    expect(forest(a,seed,living)).toEqual(forest(b,seed,living));
  }
});

test('independent scratch buffers, extreme coordinates and a trapped kernel',()=>{
  const a=generator(true),b=generator(true);
  expect(a.grid(0,0,0).buffer).not.toBe(b.grid(0,0,0).buffer);
  for(const x of [-1000000,1000000,1000001,-1000001,2**38]){
    expect(a.grid(1983,x,0)).toEqual(heightGrid(1983,x,0));
  }
  expect(a.stats).toEqual({wasm:3,js:3,failed:false});
  for(const create of [()=>rustGrid(null),()=>rustGrid({Module:class{constructor(){throw Error('blocked');}}}),
    ()=>()=>{throw Error('trap');}]){
    const fallback=generator(true,create);
    expect(tile(1983,0,3,true,fallback.grid)).toEqual(tile(1983,0,3,true));
    expect(fallback.stats).toEqual({wasm:0,js:1,failed:true});
  }
});

test('alternating kernels, eviction and regeneration preserve all border checks',()=>{
  const fast=generator(true),slow=generator(false);
  let i=0;
  const field=stream(42,undefined,undefined,true,(...args)=>(i++%2?fast:slow).grid(...args));
  field.move(0,0);
  const first=field.tiles.get('0,0');
  for(const x of [-width,1000000*width,-1000001*width,0]){
    field.move(x,-x);
    expect(field.tiles.size).toBe(49);
    expect(field.stats.mismatches).toBe(0);
  }
  expect(field.tiles.get('0,0')).toEqual(first);
  expect(fast.stats.wasm+fast.stats.js+slow.stats.js).toBe(field.stats.generated);
});
