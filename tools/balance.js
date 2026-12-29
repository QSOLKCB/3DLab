// Fixed-tick control probes. These measure sensitivity to held inputs,
// not human reaction time, display latency or player success rates.
import {advance,defaults,drone,dt,fresh,gates,initialMap,rings} from '../site/src/sim.js';
import {Clock} from '../site/vendor/clock.js';
import {Level} from '../site/vendor/level.js';

const clamp=x=>Math.max(-1,Math.min(1,x));
const route=Level.check(initialMap).route;
const roundTrip=route+[...route].reverse().map(c=>'SWNE'[Level.compass.indexOf(c)]).join('');

export function trial(scene,options,hz){
  const o={...defaults,...options};
  const a=fresh(scene,initialMap,{persist:false});
  const clock=new Clock();
  let controls={},shots=0,barrierTicks=0;
  const tick=()=>{
    if(a.done)return;
    const t=a.tick;
    if(scene==='road'&&t%o.hold===0){
      const error=(gates[a.passed]?.x??0)-a.offset;
      controls={forward:1,side:clamp(.65*error-.22*a.vx)};
    }
    if(scene==='sky'&&t%o.hold===0){
      const ring=rings[a.passed],[x,y]=a.plane.position;
      controls={forward:clamp(.18*(ring.y-y)),side:clamp(.17*(ring.x-x))};
    }
    if(scene==='range'){
      // Pull once each half second. Aim using the target's earlier position.
      const fire=t%60===30;
      if(fire){
        const index=a.targets.indexOf(true);
        const [x,y,z]=drone(index,Math.max(0,t+1-o.lag)*dt,o);
        a.yaw=Math.atan2(-x,a.z-z);
        a.pitch=Math.atan2(y-1.7,Math.hypot(x,a.z-z));
      }
      controls={side:0,forward:0,fire};
    }
    if(scene==='flag'){
      // Follow the checked grid route, rounding cumulative distance so
      // non-integral ticks per cell cannot accumulate a steering error.
      const cellTicks=4/((o.brake?9:5.6)*o.walk*.01*dt);
      const letter=roundTrip[Math.floor((t+.5)/cellTicks)];
      if(!letter)throw Error('Missed capture');
      const [side,dz]=Level.directions[Level.compass.indexOf(letter)];
      controls={side,forward:-dz,brake:o.brake};
    }
    advance(a,controls,o,event=>{if(event==='shot')shots++;});
    if(a.barrier)barrierTicks++;
    if(scene==='flag'&&a.blocked)throw Error('Blocked on checked route');
  };
  for(let frame=0;frame<=hz*90&&!a.done;frame++)clock.frame(frame*1000/hz,tick);
  if(!a.done)throw Error('Unfinished '+scene+' '+JSON.stringify(options));
  return {scene,options,ticks:a.tick,score:a.score,finish:a.done,
    ...(scene==='flag'?{mask:a.mask,splitTick:a.run.split*2,captured:a.run.finish===a.tick/2}:{}),
    ...(scene==='road'?{barrierTicks}:{}),...(scene==='range'?{shots}:{})};
}

export function matrix(hz){
  const rows=[];
  for(const hold of [1,12,36]){
    for(const model of [0,1,2])rows.push(trial('road',{model,hold},hz));
    for(const speed of [60,100,175])rows.push(trial('sky',{speed,hold},hz));
  }
  for(const lag of [0,30,60]){
    for(const strafe of [0,100,180])rows.push(trial('range',{strafe,lag},hz));
  }
  for(const walk of [60,100,160]){
    for(const brake of [false,true])rows.push(trial('flag',{walk,brake},hz));
  }
  return rows;
}

if(import.meta.main)console.log(JSON.stringify(matrix(60),null,2));
