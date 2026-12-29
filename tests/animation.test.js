import {test,expect} from 'bun:test';
import {validatedPose} from '../site/src/portable.js';
import {readGLB} from '../site/src/glb.js';
import {viewOf} from '../site/src/surface.js';
import {validate} from '../site/agents/sdk.js';

const file=name=>Bun.file('site/media/'+name+'.glb');
test('Lift has the same ordered bytes in every decoded buffer view, including morph and animation keys',async()=>{
  const a=await file('lift').arrayBuffer(),b=await file('lift-packed').arrayBuffer();
  const {doc:x,info}=readGLB(a),{doc:y,info:packed}=readGLB(b);
  expect(packed).toEqual({...info,meshopt:true});
  expect(info).toMatchObject({skins:1,clips:2,morphs:4,triangles:2476});
  expect(b.byteLength).toBeLessThan(a.byteLength);
  for(const field of ['animations','nodes','meshes','accessors','materials','skins'])
    expect(x[field]).toEqual(y[field]);
  expect(x.animations.map(c=>c.name)).toEqual(['Reach','Fold']);
  expect(y.bufferViews.length).toBe(x.bufferViews.length);
  const bytes=v=>new Uint8Array(v.buffer,v.byteOffset,v.byteLength);
  for(let i=0;i<x.bufferViews.length;i++)
    expect(bytes(await viewOf(a,x,i))).toEqual(bytes(await viewOf(b,y,i)));
  const plain=await validate(file('lift')),compressed=await validate(file('lift-packed'));
  expect(plain.ok&&compressed.ok).toBe(true);
  expect(compressed.result.info.materials).toEqual(plain.result.info.materials);
  expect(compressed.result.info.bounds).toEqual(plain.result.info.bounds);
});

test('blend metadata is optional, finite, bounded and references a different clip',()=>{
  const base={clip:0,rate:1,time:1,weights:[.625]};
  const read=pose=>validatedPose(pose,[2,1],1);
  expect(read(base)).toEqual(base);
  for(const weight of [0,.5,1]){
    const pose={...base,blend:{clip:1,weight}};
    expect(read(pose)).toEqual(pose);
  }
  for(const clip of [-1,0,1.1,2,'1'])expect(()=>read({...base,blend:{clip,weight:1}})).toThrow();
  for(const weight of [-1,1.01,NaN,Infinity,null,'1'])expect(()=>read({...base,blend:{clip:1,weight}})).toThrow();
  expect(()=>read({...base,clip:-1,time:0,blend:{clip:1,weight:.5}})).toThrow();
  expect(()=>read({...base,blend:null})).toThrow();
});
