import {expect,test} from 'bun:test';
import {defaultSeed,width,cells,spacing,stream,tile,border,ground} from '../site/src/terrain.js';
import {survey,flyTo,interval,surveyCSV} from '../site/src/survey.js';
import {fresh,initialMap,advance,defaults} from '../site/src/sim.js';
import {project,readProject,opts} from '../site/src/project.js';

test('1,000 independent neighbour pairs match across signs, axes, seeds and distances',()=>{
  for(let n=0;n<1000;n++){
    const x=n%31-15,s=(n*107%10001)-5000;
    const seed=n<4?[0,1,1983,4294967295][n]:Math.imul(n,16273)>>>0;
    const [dx,ds]=[[1,0],[0,1],[-1,0],[0,-1]][n%4];
    const a=tile(seed,x,s),b=tile(seed,x+dx,s+ds);
    expect(border(a,b)).toEqual({gap:0,normal:0,color:0,first:null});
    const i=n%cells,j=n*7%cells,p=(j*(cells+1)+i)*3;
    expect(ground(seed,x*width+i*spacing,s*width+j*spacing)).toBeCloseTo(a.position[p+1],4);
  }
});

test('seed changes and a single bad vertex, normal or colour are detected',()=>{
  const a=tile(0,1,-1),b=tile(0,2,-1);
  expect(tile(0,1,-1)).toEqual(a);
  expect(border(a,tile(42,2,-1)).first).not.toBeNull();
  for(const [attr,metric] of [['position','gap'],['normal','normal'],['color','color']]){
    const n=(cells+1)*13*3+1,old=b[attr][n];
    b[attr][n]+=.125;
    const result=border(a,b);
    expect(result.first).toBe(13);
    expect(result[metric]).toBeCloseTo(.125,5);
    b[attr][n]=old;
  }
  expect(()=>border(a,tile(0,2,0))).toThrow();
  const field=stream(0,t=>{if(t.x===0&&t.s===0)t.position[1]+=1;});
  field.move(0,0);
  expect(field.stats.firstFault.metres).toBe(0);
  expect(field.stats.maxGap).toBeCloseTo(1,6);
  expect(field.stats.mismatches).toBe(2);
});

test('only the entering strips are built, retired tiles are released and a return is reproducible',()=>{
  const active=new Set();
  const field=stream(defaultSeed,t=>active.add(t),t=>expect(active.delete(t)).toBeTrue());
  field.move(0,0);
  expect(field.stats).toMatchObject({edges:84,pairs:2100,generated:49,retired:0});
  const first=field.tiles.get('0,0');
  expect(field.move(1,0)).toBeFalse();
  field.move(-.01,0);
  expect(field.stats).toMatchObject({generated:56,retired:7,edges:97});
  field.move(0,width);
  expect(field.stats.generated).toBe(69);
  field.move(-50000,100000);
  expect(active.size).toBe(49);
  field.move(0,0);
  expect(field.tiles.get('0,0')).toEqual(first);
  expect(field.tiles.get('0,0')).not.toBe(first);
  expect(field.stats.firstFault).toBeNull();
  field.clear();
  expect(active.size).toBe(0);
});

test('20 km survey stays bounded and covers every station, including takeoff and the final strip',()=>{
  const state=fresh('sky',undefined,{terrain:true}),field=stream(1983);
  const run=survey(1983,20000,'Fixture',{}),calls=[12,19,11];
  for(let station=0;station<=20000;station+=interval){
    flyTo(state,1983,station);
    field.move(state.plane.position[0],state.s);
    expect(field.tiles.size).toBe(49);
    expect(state.done).toBe('');
    expect(state.plane.position[1]).toBeGreaterThanOrEqual(ground(1983,state.plane.position[0],state.s)+22);
    const result=run.add(state,field.stats,{calls:calls[station/interval%3],triangles:50},{width:640,height:360});
    if(station<20000)expect(result).toBeUndefined();
  }
  expect(state.tick).toBe(89308);
  expect(run.report.samples.length).toBe(501);
  expect(run.report.summary).toMatchObject({min:11,median:12,max:19,mean:14,peakAt:40,
    generated:933,retired:884,edges:1722,pairs:43050,verifiedMetres:20000,mismatches:0,firstFault:null});
  expect(surveyCSV(run.report).trim().split('\n').length).toBe(502);
  expect(()=>survey(1983,-1)).toThrow();
});

test('free flight passes the ring finish, banks away and clears the ground',()=>{
  const a=fresh('sky',undefined,{terrain:true}),o={...defaults,terrain:true,seed:42};
  for(let i=0;i<5400;i++){
    advance(a,{side:-1,forward:-1,brake:false},o);
    if(a.plane.position[1]<ground(o.seed,a.plane.position[0],a.s)+22)throw Error('Below clearance');
  }
  expect(a.plane.position[0]).toBeLessThan(-500);
  expect(a.s).toBeGreaterThan(692);
  expect([a.passed,a.score,a.done]).toEqual([0,0,'']);
});

test('terrain settings round trip and old projects keep the ring course',()=>{
  const d=project('sky',initialMap,{sky:{...opts('sky'),terrain:true,seed:4294967295}});
  expect(readProject(d).config.sky).toMatchObject({terrain:true,seed:4294967295});
  for(const seed of [-1,2**32,'42',NaN,3.1]){
    d.config.sky.seed=seed;
    expect(()=>readProject(d)).toThrow();
    expect(()=>stream(seed)).toThrow();
  }
  delete d.config.sky.seed;
  delete d.config.sky.terrain;
  expect(readProject(d).config.sky).toMatchObject({terrain:false,seed:1983});
});

test('1,000 Living joins retain reference collision and anchor jittered trees on the actual triangle',async()=>{
  const {forest}=await import('../site/src/terrain.js');
  let checked=0;
  for(let i=0;i<1000;i++){
    const seed=i===1?0xffffffff:Math.imul(i,2654435761)>>>0;
    const x=i%23-11,s=i===2?2**24:i*11-5000;
    const a=tile(seed,x,s,true),b=tile(seed,x+i%2,s+1-i%2,true);
    expect(border(a,b)).toEqual({gap:0,normal:0,color:0,first:null});
    expect(a.position).toEqual(tile(seed,x,s).position);
    for(const [u,y,v] of forest(a,seed,true)){
      if(u<=0||u>=width||v<=0||v>=width)throw Error('Invalid tree owner');
      expect(y).toBeCloseTo(ground(seed,x*width+u,s*width+v),4);
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(1000);
});

test('invalid moves are atomic, reversals and eviction preserve a Living tile',()=>{
  const field=stream(42,undefined,undefined,true);
  field.move(0,0);
  const first=field.tiles.get('0,0');
  for(const n of [NaN,Infinity,-Infinity,Number.MAX_VALUE,'1',null]){
    expect(()=>field.move(n,0)).toThrow();
    expect(()=>field.move(0,n)).toThrow();
    expect(field.tiles.get('0,0')).toBe(first);
  }
  for(let i=0;i<1000;i++){
    const sign=i%2?-1:1;
    field.move(sign*width,sign*width);
    expect(field.tiles.size).toBe(49);
  }
  field.move(-1e9,1e9);
  field.move(0,0);
  expect(field.tiles.get('0,0')).toEqual(first);
  expect(field.tiles.get('0,0')).not.toBe(first);
  expect(field.stats.mismatches).toBe(0);
  field.clear();
  expect(field.stats.retired).toBe(field.stats.generated);
},30000);

test('a displaced or mislit Living seam identifies its axis, neighbour and vertex',()=>{
  for(const [attribute,metric] of [['position','gap'],['normal','normal']]){
    const field=stream(0,t=>{
      if(t.x===0&&t.s===0)t[attribute][3*11*(cells+1)+1]+=.25;
    },undefined,true);
    field.move(0,0);
    expect(field.stats.mismatches).toBe(1);
    expect(field.stats.firstFault).toMatchObject({tile:[0,0],neighbour:[-1,0],first:11});
    expect(field.stats.firstFault[metric]).toBeCloseTo(.25,5);
  }
});
