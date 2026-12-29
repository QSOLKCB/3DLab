import {expect,test} from 'bun:test';
import {matrix} from '../tools/balance.js';

test('all four stock challenges remain completable across held controls and display schedules',async()=>{
  const expected=await Bun.file(new URL('../docs/qualification/balance.json',import.meta.url)).json();
  expect(expected).toHaveLength(33);
  for(const hz of [30,60,120,144]){
    const rows=matrix(hz);
    expect(rows).toEqual(expected);
    for(const r of rows){
      expect(r.ticks).toBeGreaterThan(0);
      if(r.scene==='road'){
        expect(r.score).toBe(10);
        expect(r.barrierTicks).toBe(0);
      }else if(r.scene==='sky'){
        expect(r.score).toBeGreaterThanOrEqual(6);
        expect(r.finish).toBe('Course clear');
      }else if(r.scene==='range'){
        expect(r.score).toBe(6);
        expect(r.shots).toBeLessThanOrEqual(8);
      }else{
        expect(r.scene).toBe('flag');
        expect(r.captured).toBe(true);
        expect(r.mask).toBe(3);
        expect(r.splitTick).toBeGreaterThan(0);
        expect(r.splitTick).toBeLessThan(r.ticks);
      }
    }
  }
});
