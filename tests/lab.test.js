import {expect,test} from 'bun:test';
import {fresh,advance,defaults,initialMap,validate,dt,drone,gates,rings} from '../site/src/sim.js';
import {Level} from '../site/vendor/level.js';
import {Clock} from '../site/vendor/clock.js';
import {clamp,seededRandom} from '../site/vendor/modules/math/index.js';
import {tyreGrip} from '../site/vendor/grip.js';
import {hiddenRig} from '../site/vendor/occlusion.js';
import {payload} from '../site/vendor/demolab.js';
import {soundEngine} from '../site/vendor/engine.js';

const command={forward:0,side:0,brake:false};
function tick(a,overrides={},o=defaults){advance(a,{...command,...overrides},o);}
test('frame schedules agree and long stalls cannot run away',()=>{
  for(const hz of [30,60,120,144]){
    const clock=new Clock();let n=0;
    for(let i=0;i<=hz;i++)clock.frame(i*1000/hz,()=>n++);
    expect(n).toBe(120);
    clock.frame(5000,()=>n++);expect(n).toBe(132);
  }
});
test('1,000 independent force demands respect the friction circle',()=>{
  const r=seededRandom(1983);
  for(let i=0;i<1000;i++){
    const f=tyreGrip({longitudinal:r()*40-20,lateral:r()*40-20,load:r()*30,mu:r()*1.7});
    expect(Math.hypot(f.fx,f.fy)).toBeLessThanOrEqual(f.limit+1e-12);
  }
});
test('the drive is deterministic and a steered run beats holding W',()=>{
  function run(steer){
    const a=fresh('road');
    for(let i=0;!a.done&&i<9000;i++){
      const x=gates[a.passed]?.x||0;
      tick(a,{forward:1,side:steer?clamp((x-a.offset)*.65-a.vx*.22,-1,1):0});
      expect(Math.abs(a.offset)).toBeLessThanOrEqual(5.65);
    }
    expect(a.done).toBe('Finish line');
    const tickAtEnd=a.tick;tick(a);expect(a.tick).toBe(tickAtEnd);
    return [a.score,a.tick];
  }
  const fast=run(true);expect(fast[0]).toBe(10);expect(fast).toEqual(run(true));
  expect(run(false)[0]).toBeLessThan(fast[0]);
});
test('flight can clear every ring with bounded thrust',()=>{
  const a=fresh('sky');
  while(!a.done&&a.tick<12000){
    const g=rings[a.passed],p=a.plane.position;
    tick(a,{side:clamp((g.x-p[0])*.17,-1,1),forward:clamp((g.y-p[1])*.18,-1,1)});
  }
  expect(a.done).toBe('Course clear');expect(a.score).toBe(10);
});
test('range has no implicit trigger, reloads, and can be cleared',()=>{
  const a=fresh('range');
  for(let i=0;i<125;i++)tick(a);
  expect(a.mag).toBe(8);
  tick(a,{fire:true});expect(a.mag).toBe(7);
  tick(a,{reload:true});
  for(let i=0;i<120;i++)tick(a);
  expect(a.mag).toBe(8);
  for(let i=0;i<6;i++){
    if(!a.targets[i])continue;
    while(a.cool)tick(a);
    const [x,y,z]=drone(i,(a.tick+1)*dt,defaults);
    a.yaw=Math.atan2(-x,a.z-z);a.pitch=Math.atan2(y-1.7,Math.hypot(x,a.z-z));
    tick(a,{fire:true});expect(a.targets[i]).toBe(false);
  }
  expect(a.done).toBe('Range clear');
});
test('Level-Edit solution plays out in the continuous arena and returns home',()=>{
  const a=fresh('flag'),route=Level.check(initialMap).route;
  expect(route.length).toBe(34);
  const play=seq=>{
    for(const letter of seq){
      const [side,dz]=Level.directions[Level.compass.indexOf(letter)];
      for(let n=0;n<80;n++)tick(a,{side,forward:-dz},{...defaults,walk:100*6/5.6});
    }
  };
  play(route);expect(a.taken).toBe(true);expect(a.mask).toBe(3);
  play([...route].reverse().map(c=>'SWNE'[Level.compass.indexOf(c)]));
  expect(a.done).toContain('record');expect(a.run.finish).toBeGreaterThan(a.run.split);
});
test('reject bad maps, accept plan/1 and prevent jumping through barriers',()=>{
  expect(()=>validate({})).toThrow();
  expect(()=>validate({format:'le/1',name:'Off',rows:['#####','#S#E#','#####']})).toThrow();
  const map=validate({format:'plan/1',name:'Small',size:[5,3],rooms:[[1,1,3,1]],links:[],marks:[[1,1,'S'],[3,1,'E']]});
  const a=fresh('flag',map);
  for(let i=0;i<130;i++)tick(a,{forward:1,jump:i===0});
  expect(a.z).toBeGreaterThan(2.3);expect(a.y).toBe(0);
});
test('occlusion rejects only enclosed sight lines',()=>{
  const walls=[{center:[2,0,3],min:[0,0,1],max:[4,6,5]}];
  expect(hiddenRig(walls,[2,1,-2],[2,0,8])).toBe(true);
  expect(hiddenRig(walls,[0,1,-2],[0,0,8])).toBe(false);
});
test('Demolab WASM is pinned and produces a local WAV',async()=>{
  const wasm=Bun.gunzipSync(Buffer.from(payload,'base64'));
  expect(new Bun.CryptoHasher('sha256').update(wasm).digest('hex')).toBe('cd8c35942bf0338f9242fee2194ce95be1757b82b87268c6ad082f1ee6becafa');
  const f=await soundEngine(wasm);
  const {wav,json}=f({op:'render',recipe:{format:'demolab.v1',name:'lab',seed:1983,
    cues:[{id:'shot',sound:{kind:'noise',patch:'blaster',duration_ms:174,layers:[]}}]}});
  expect(json.ok).toBe(true);expect(Buffer.from(wav.slice(0,4)).toString()).toBe('RIFF');
});
