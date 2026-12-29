import {expect,test} from 'bun:test';
import {address,blend,byte,pack,sample,textureData} from '../site/src/texels.js';
import {Spans} from '../site/src/spans.js';

const tile={image:{width:2,height:2,data:new Uint8Array([
  255,0,0,255, 0,255,0,0,
  0,0,255,128, 255,255,255,255
])},srgb:true,s:'repeat',t:'clamp',smooth:false,flip:false};
function read(t,u,v){
  const rgba=new Float32Array(4);
  sample(t,u,v,rgba);
  return [...rgba].map((x,i)=>i===3?Math.round(255*x+1e-5):byte(x));
}

test('nearest texels respect row orientation, wrap seams and negative coordinates',()=>{
  expect(read(tile,0,0)).toEqual([255,0,0,255]);
  expect(read(tile,-.25,-.25)).toEqual([0,255,0,0]);
  expect(read({...tile,flip:true,t:'repeat'},0,0)).toEqual([0,0,255,128]);
  expect(read({...tile,flip:true},.75,2)).toEqual([0,255,0,0]);
  expect(read({...tile,s:'mirror'},1.25,.9)).toEqual([255,255,255,255]);
  expect(Array.from({length:12},(_,i)=>address(i-4,3,'mirror'))).toEqual([2,2,1,0,0,1,2,2,1,0,0,1]);
});

test('bilinear filtering crosses a repeat seam in linear light and preserves alpha',()=>{
  const smooth={...tile,smooth:true};
  expect(read(smooth,0,.25)).toEqual([188,188,0,128]);
  expect(read(smooth,.5,.5)).toEqual([188,188,188,160]);
  expect(read({...smooth,s:'clamp'},0,.25)).toEqual([255,0,0,255]);
  expect(blend(pack(200,100,0),pack(0,0,200),.5)).toBe(pack(100,50,100));
  for(let i=0;i<256;i++){
    const image={width:1,height:1,data:new Uint8Array([i,i,i,i])};
    expect(read({...tile,image},0,0)).toEqual([i,i,i,i]);
  }
  expect(byte(-.1)).toBe(0);expect(byte(1.2)).toBe(255);
});

test('linear RGBA data and texture version changes are reflected without a DOM',()=>{
  const map={image:{width:1,height:1,data:new Uint8Array([128,64,0,255])},version:0};
  const initial=textureData(map);
  expect(read({...tile,image:initial,srgb:false},0,0)).toEqual([188,137,0,255]);
  expect(textureData(map)).toBe(initial);
  map.version++;
  expect(textureData(map)).not.toBe(initial);
});

test('scanline coverage matches edge functions for clipped, flat and reversed triangles',()=>{
  const spans=new Spans();
  const cross=([ax,ay],[bx,by],x,y)=>(bx-ax)*(y-ay)-(by-ay)*(x-ax);
  let seed=1983;
  const rand=()=>((seed=seed*16807%2147483647)%36)-10;
  for(let n=0;n<1000;n++){
    const a=[rand(),rand()],b=[rand(),n%3?rand():a[1]],c=[rand(),rand()];
    const sign=Math.sign(cross(a,b,...c));
    if(!sign)continue;
    spans.set(...a,...b,...c);
    const min=Math.max(0,Math.min(a[1],b[1],c[1]));
    const max=Math.min(15,Math.max(a[1],b[1],c[1]));
    for(let y=min;y<=max;y++){
      spans.row(y,16);
      let expected=0,actual=0;
      for(let x=0;x<16;x++){
        if(cross(a,b,x,y)*sign>=0&&cross(b,c,x,y)*sign>=0&&cross(c,a,x,y)*sign>=0)expected|=1<<x;
        if(x>=spans.left&&x<=spans.right)actual|=1<<x;
      }
      expect(actual).toBe(expected);
    }
  }
});

import {mipmaps,mipLevel} from '../site/src/texels.js';
import {DepthMap} from '../site/src/depth-map.js';

test('mips average linear colour, include odd edges, separate transfer functions and cap storage',()=>{
  const image={width:3,height:1,data:new Uint8Array([0,0,0,0,0,0,0,0,255,255,255,255])};
  const chain=mipmaps(image,true);
  expect(chain).toBe(mipmaps(image,true));
  expect([...chain[1].data]).toEqual([156,156,156,85]);
  expect([...mipmaps(image,false)[1].data]).toEqual([85,85,85,85]);
  expect(mipmaps({width:1025,height:1024},false)).toBeNull();
  const vertical=mipmaps({...image,width:1,height:3},true);
  expect(vertical[1].data).toEqual(chain[1].data);
  const square=mipmaps(tile.image,true);
  expect([...square[1].data]).toEqual([188,188,188,160]);
  expect(mipLevel(square,1,0,0,1)).toBe(0);
  expect(mipLevel(square,0,0,1,1)).toBe(1);
  expect(mipLevel(square,100,0,0,0)).toBe(1);
});

test('light depth honours indexed and unindexed draw ranges and nearest valid depth',()=>{
  const m=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  const depth=new DepthMap();
  depth.n=4;depth.depth=new Float32Array(16);
  const triangle=z=>[0,0,z,4,0,z,0,4,z];
  const p=[...triangle(-1),...triangle(.25),...triangle(.75),...triangle(2)];
  for(const idx of [null,Uint16Array.from({length:12},(_,i)=>i)]){
    depth.depth.fill(1);
    depth.castTriangles(m,p,idx,3,2);
    expect(depth.depth[0]).toBe(1);
    depth.castTriangles(m,p,idx,6,6);
    expect(depth.depth[0]).toBe(.75);
    depth.castTriangles(m,p,idx);
    expect(depth.depth[0]).toBe(.25);
    expect(depth.depth[15]).toBe(1);
  }
});
