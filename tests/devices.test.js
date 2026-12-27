import {expect,test} from 'bun:test';
import {graphicsPath,TouchTrial} from '../site/src/devices.js';

test('No renderer string proves a physical GPU',()=>{
  expect(graphicsPath('Canvas 2D','NVIDIA')).toBe('software');
  for(const name of ['ANGLE (SwiftShader Device)','Mesa llvmpipe','softpipe','swrast','lavapipe',
    'Microsoft Basic Render Driver','D3D11 WARP','Software Rasterizer']){
    expect(graphicsPath('WebGL 2',name)).toBe('software');
  }
  for(const name of ['ANGLE (NVIDIA)','Intel','Adreno','Apple GPU','Undisclosed','']){
    expect(graphicsPath('WebGL 2',name)).toBe('unverified');
  }
});

const finger=(pointerId,extra={})=>({pointerId,pointerType:'touch',isTrusted:true,type:'pointerup',...extra});

test('A completed pair needs two touch pointers, distinct actions and a common tick',()=>{
  for(const [second,key,tick] of [[finger(2,{isTrusted:false}),'KeyA',true],
    [finger(2,{pointerType:'mouse'}),'KeyA',true],[finger(2,{pointerType:'pen'}),'KeyA',true],
    [finger(1),'KeyA',true],[finger(2),'KeyW',true],[finger(2),'KeyA',false]]){
    const t=new TouchTrial();
    t.begin('road');
    t.down(finger(1),'KeyW');
    t.sample();
    t.down(second,key);
    if(tick)t.sample();
    expect(t.up(finger(1))).toBe(false);
    t.sample();
    expect(t.up(second)).toBe(false);
    expect(t.result).toBeNull();
  }
});

test('1,000 interrupted trials can retry and release cleanly in either order',()=>{
  const t=new TouchTrial();
  for(let i=0;i<1000;i++){
    const a=finger(i*2),b=finger(i*2+1);
    t.begin('range');
    t.down(a,'Fire');t.down(b,'KeyW');t.sample();
    expect(t.up({...b,type:i%2?'pointercancel':'lostpointercapture'})).toBe(false);
    expect(t.up(a)).toBe(false);
    expect(t.result).toBeNull();
    t.down(a,'Fire');t.down(b,'KeyW');t.sample();
    if(i%3===0){
      t.cancel();
      expect(t.up(a)||t.up(b)).toBe(false);
      t.begin('range');
      t.down(a,'Fire');t.down(b,'KeyW');t.sample();
    }
    const [first,last]=i%2?[a,b]:[b,a];
    expect(t.up(first)).toBe(false);
    expect(t.up({...first,type:'lostpointercapture'})).toBe(false);
    expect(t.up(last)).toBe(true);
    expect(t.result).toEqual({scene:'range',actions:['Fire','KeyW'],released:true});
    expect(t.armed).toBe(false);
    expect(t.pointers.size).toBe(0);
  }
});
