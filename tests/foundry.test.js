import {expect,test} from 'bun:test';
import {finishes,size,tile} from '../site/src/finish.js';
import {sample} from '../site/src/texels.js';

const digest=bytes=>new Bun.CryptoHasher('sha256').update(bytes).digest('hex');

test('Hammered seed 42 matches the decoded GLB colour, normal and packed RGBA planes',()=>{
  const {colour,normal,packed}=tile('Hammered',42);
  expect(digest(colour)).toBe('cf10c5d00f836828e67f10f310e3b3f165340447bb55869441555737b77c00a1');
  expect(digest(normal)).toBe('fcd1810c0a8df5b91aa3390a6723e4747cfb00d1d611abd9ad53715988e7a495');
  expect(digest(packed)).toBe('402a5162e3dfd9a6cec51f4fd05f4dda888e8eac1b879e4552330c29a7181459');
});

test('each finish is deterministic, opaque and normalised within RGB8 quantisation',()=>{
  for(const kind of finishes){
    const a=tile(kind,0),b=tile(kind,65535);
    expect(digest(a.normal)).not.toBe(digest(b.normal));
    expect(digest(a.normal)).toBe(digest(tile(kind,0).normal));
    const {normal,packed,colour}=b;
    let error=0;
    for(let i=0;i<size*size*4;i+=4){
      const x=normal[i]/127.5-1,y=normal[i+1]/127.5-1,z=normal[i+2]/127.5-1;
      error=Math.max(error,Math.abs(Math.hypot(x,y,z)-1));
      if(z<=0||packed[i+1]<170||packed[i+2]!==255||
          (normal[i+3]&packed[i+3]&colour[i+3])!==255)throw Error(kind+' invalid texel '+i/4);
    }
    expect(error).toBeLessThan(Math.sqrt(3)/255);
  }
});

test('smooth filtering wraps both sides of each generated tile in linear light',()=>{
  for(const kind of finishes){
    const {colour}=tile(kind,1983);
    const texture={image:{width:size,height:size,data:colour},srgb:true,s:'repeat',t:'repeat',smooth:true};
    const read=(u,v)=>{
      const out=new Float32Array(4);
      sample(texture,u,v,out);
      return out;
    };
    const corner=[0,size-1,size*(size-1),size*size-1]
      .reduce((sum,i)=>sum+((colour[4*i]/255+.055)/1.055)**2.4,0)/4;
    expect(read(0,0)[0]).toBeCloseTo(corner,6);
    for(let i=0;i<1000;i++){
      const u=i/1024,v=(i*37%1024)/1024;
      expect(read(u,v)).toEqual(read(u-4,v+8));
    }
  }
});

test('invalid seeds and unknown surfaces fail before allocation',()=>{
  for(const seed of [-1,.5,65536,NaN,Infinity,'42',null])expect(()=>tile('Weave',seed)).toThrow();
  expect(()=>tile('unknown',123)).toThrow();
});
