import {expect,test} from 'bun:test';
import {applySlice,bands,correction,transition} from '../site/src/stability.js';
import {splits} from '../site/src/lighting.js';

test('snapped origins move in whole texels and preserve overlap and filter margins',()=>{
  const diagonal=Math.hypot(1,16/9)*Math.tan(26*Math.PI/180);
  for(let i=0;i<3;i++){
    const near=splits[i],far=splits[i+1],centre=(near+far)/2;
    const radius=1.02*Math.hypot(diagonal*far,far-centre),step=2*radius/512;
    for(const d of [near-bands[i],far]){
      expect(Math.hypot(diagonal*d,d-centre)+step*1.5).toBeLessThan(radius);
    }
    for(let n=-500;n<=500;n++){
      const x=n*.0135,shift=correction(x,step);
      expect(Math.abs(shift)).toBeLessThanOrEqual(step/2+1e-12);
      expect((x+shift)/step).toBeCloseTo(Math.round(x/step),10);
    }
  }
});

test('a lit coarse texel fades out fine shadow and a dark one fades in',()=>{
  const depths=[9,10,10.5,11,11.5,12,13];
  const view={depth:depths.map(d=>1/d),receivers:depths.map(()=>1)};
  for(const coarse of [0,255]){
    const map={apply(v,target,near,far){
      for(const [i,d] of depths.entries())if(coarse&&d>=near&&d<far)target[i]=coarse;
    }};
    const mask=Uint8Array.from(depths,d=>d<12?255-coarse:0);
    applySlice(map,view,mask,12,32,2,new Uint8Array(mask.length).fill(213));
    expect([...mask]).toEqual(coarse?[0,0,40,128,215,255,255]:[255,255,215,128,40,0,0]);
  }
});

test('fixed-point drift ignores rejected samples and locates the strongest patch',()=>{
  const a=new Uint8Array(240),b=a.slice(),valid=a.slice().fill(1);
  valid[0]=0;b[0]=255;b[1]=8;b[238]=80;b[239]=20;
  expect(transition(a,b,valid,20,12)).toEqual({points:239,changed:2,peak:80,mean:108/239,
    crop:{x:18,y:10,w:2,h:2,energy:100}});
  expect(()=>transition(a,b,a,20,12)).toThrow();
});
