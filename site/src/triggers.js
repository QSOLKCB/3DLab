// Signal Rush observers. Programs are bounded data, never executable source.
import {advance,fresh} from './sim.js';
import {Level} from '../vendor/level.js';

export const limits={rules:16,ticks:120000,events:2048};
export const format='3dlab.triggers/1';

export function preset(run){
  const g=Level.world(run.level),path=Level.trace(g,run.route);
  const [x,z]=[g.start%g.w,Math.floor(g.start/g.w)];
  const points=run.level.survey?.checkpoints;
  const checks=points?.length?points:[path[Math.floor(path.length/2)]];
  return {format,rules:[['zone',Math.max(0,x-1),Math.max(0,z-1),3,3],
    ...checks.map(([a,b])=>['checkpoint',a,b,1,1])]};
}

export function validateProgram(level,program){
  const rules=program?.rules;
  if(program?.format!==format||Object.keys(program).length!==2||!Array.isArray(rules)||rules.length>limits.rules)
    throw Error('Expected a trigger program with up to 16 rules.');
  return rules.map((r,i)=>{
    const error=()=>{throw Error('Invalid trigger '+(i+1)+' · check type, coordinates and size.');};
    if(!Array.isArray(r)||r.length!==5||!r.slice(1).every(Number.isInteger))error();
    const [kind,x,z,w,d]=r;
    if(!['zone','checkpoint'].includes(kind)||x<0||z<0||w<1||d<1||
       x+w>level.rows[0].length||z+d>level.rows.length||kind==='checkpoint'&&(w!==1||d!==1))error();
    return r.slice();
  });
}

// Each zone spans the full height of its rectangle. Checkpoints latch until restart.
export function observer(level,program){
  const rules=validateProgram(level,program),width=level.rows[0].length;
  const active=new Set(),events=[];
  let mask=0,taken=false,next=0;
  function step(tick,cell,bits,flag,done){
    if(tick!==next++||tick>limits.ticks)throw Error('Invalid trigger tick or tick budget exceeded.');
    function emit(kind,id=0){
      if(events.length>=limits.events)throw Error('Trigger event budget exceeded.');
      events.push([tick,kind,id,cell]);
    }
    const x=cell%width,z=Math.floor(cell/width);
    if(!tick)emit('spawn');
    for(let i=0;i<rules.length;i++){
      const [kind,left,top,w,d]=rules[i],inside=x>=left&&x<left+w&&z>=top&&z<top+d;
      if(inside&&!active.has(i)){
        active.add(i);
        emit(kind==='zone'?'enter':kind,i+1);
      }else if(!inside&&kind==='zone'&&active.delete(i))emit('leave',i+1);
    }
    if((mask^bits)&1)emit('relay A');
    if((mask^bits)&2)emit('relay B');
    if(flag&&!taken)emit('flag');
    if(done)emit('capture');
    mask=bits;taken=flag;
  }
  return {step,events};
}

// Consume only host-generated game runs. The browser never imports commands.
export function* samples(run){
  if(run.commands.reduce((total,c)=>total+c[0],0)>limits.ticks)throw Error('Replay exceeds 120,000 ticks.');
  const a=fresh('flag',run.level,{persist:false});
  yield [0,a.world.start,0,false,false];
  for(const [ticks,side,forward,brake,jump,yaw] of run.commands){
    const keys={side,forward,brake,jump};
    a.yaw=yaw;
    for(let i=0;i<ticks;i++){
      advance(a,keys,run.settings);
      const cell=Math.round(a.z/4)*a.world.w+Math.round(a.x/4);
      yield [a.tick,cell,a.mask,a.taken,!!a.done];
      if(a.done)return;
    }
  }
}

export function* trace(run,program,cells){
  const script={format,rules:validateProgram(run.level,program)};
  const log=observer(run.level,script);
  for(const row of samples(run)){
    log.step(...row);
    if(cells)cells[row[0]]=row[1];
    if(row[0]%240===0)yield row[0];
  }
  return {...run,script,expected:{...run.expected,triggers:log.events}};
}

export function scripted(run,program=preset(run)){
  const job=trace(run,program);
  let part;
  do{part=job.next();}while(!part.done);
  return part.value;
}

// Accept only the current browser route. Never feed file commands to advance.
// Compare values as encoded on disk (in particular, -0 is serialized as 0).
export function importedProgram(run,doc){
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  if(doc?.format!==run.format||!same(doc.level?.rows,run.level.rows)||doc.route!==run.route||
    !same(doc.commands,run.commands)||Object.keys(run.settings).some(k=>doc.settings?.[k]!==run.settings[k])||
    Object.keys(run.expected).some(k=>!same(doc.expected?.[k],run.expected[k])))
    throw Error('Open the same map and movement settings before checking this run.');
  const rules=validateProgram(run.level,doc.script);
  const log=doc.expected.triggers;
  if(!Array.isArray(log)||log.length>limits.events)throw Error('Invalid trigger log.');
  return {program:{format,rules},log};
}

export function compareLog(events,log){
  for(let i=0;i<Math.max(events.length,log.length);i++){
    if(JSON.stringify(events[i])!==JSON.stringify(log[i]))throw Error('Replay mismatch at event '+(i+1)+'.');
  }
}
