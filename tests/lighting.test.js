import {expect,test} from 'bun:test';
import {bakeGround,budget,combine,compareTo,contactMask,sizes,splits} from '../site/src/lighting.js';

test('three directional depth maps quarter their texel count on each step',()=>{
  expect(splits).toEqual([0,12,32,90]);
  expect(sizes.map(n=>budget(n,true,true).depthBytes)).toEqual([12582912,3145728,786432,196608]);
  expect(budget(0,true,true)).toEqual({size:0,depthTexels:0,depthBytes:0,bakeBytes:147456,contactSteps:16});
  expect(budget(0,false,false)).toEqual({size:0,depthTexels:0,depthBytes:0,bakeBytes:0,contactSteps:0});
});

test('contact fills direct gaps once, baked occlusion affects ambient only',()=>{
  const direct=[255,255,0,255],ray=[255,0,255,0],bake=[0,255,0,255];
  const receivers=[0,256+128,256+128,256+255];
  expect([...combine(receivers,direct,bake,ray)]).toEqual([0,255,128,255]);
  expect([...combine(receivers,null,bake,null)]).toEqual([0,127,0,0]);
  expect([...combine(receivers,direct,null,direct)]).toEqual([0,128,0,255]);
});

test('a nearby ridge shades both sides of the ground and leaves distant points clear',()=>{
  const n=80,h=new Float32Array(n*n);
  expect(bakeGround(h,n,.1).some(Boolean)).toBe(false);
  for(let y=0;y<n;y++)h[40+n*y]=2;
  const a=bakeGround(h,n,.1);
  expect(a[40*n+42]).toBeGreaterThan(a[40*n+48]);
  expect(a[40*n+38]).toEqual(a[40*n+42]);
  expect(a[40*n+1]).toBe(0);
});

test('contact rays stop at screen edges and reject distant surfaces and empty depth',()=>{
  const g={w:8,h:1,f:100,depth:new Float32Array(8).fill(.25),
    receivers:[1,0,0,0,0,0,0,1],light:{x:1,y:0,z:0}};
  expect(contactMask(g).mask.some(Boolean)).toBe(false);
  g.depth[1]=1/3.86;
  const {mask,samples}=contactMask(g);
  expect(mask[0]).toBeGreaterThan(200);
  expect(mask[7]).toBe(0);
  expect(samples).toBe(1);
  for(const wrong of [0,.5,1/4.1]){
    g.depth[1]=wrong;
    expect(contactMask(g).mask[0]).toBe(0);
  }
});

test('the error metric ignores empty background and penalises extra or missing edges',()=>{
  const scene=(...indices)=>Uint8Array.from({length:35},(_,i)=>indices.includes(i)?200:0);
  const ref=scene(7,11),score=compareTo(ref,7);
  expect(score(ref)).toEqual({overlap:1,edgePixels:2,precision:1,recall:1,edgeF1:1});
  expect(score(scene()).edgeF1).toBe(0);
  expect(score(scene()).overlap).toBe(0);
  expect(score(scene(8,10)).edgeF1).toBe(1);
  expect(score(scene(7,11,29)).edgeF1).toBeCloseTo(.8);
  expect(score(scene(7)).recall).toBe(.5);
  expect(score(scene(7,11).map(x=>x/2)).overlap).toBe(.5);
  expect(compareTo(scene(7),7)(scene(6)).edgeF1).toBe(0);
  expect(compareTo(scene(0),7)(scene(8)).edgeF1).toBe(1);
  expect(compareTo(scene(),7)(scene()).edgeF1).toBe(1);
  expect(()=>score(new Uint8Array(3))).toThrow();
});
