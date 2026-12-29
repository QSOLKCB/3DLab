// Isolated SI checks. Neither probe changes the live game or replay rules.
import {advance,chassis,defaults,dt,fresh} from '../site/src/sim.js';
import {createBody,integrateBody} from '../site/vendor/modules/flight/index.js';

export function stop(model){
  const v=100/3.6,b=.003;
  const a=Object.assign(fresh('road'),{speed:v});
  // Integrate dv/dt = -decel - b v² analytically, down to rest.
  const decel=.55+Math.min(16/chassis[model].mass,9.81*1.1);
  const time=Math.atan(v*Math.sqrt(b/decel))/Math.sqrt(b*decel);
  const distance=Math.log1p(b*v*v/decel)/(2*b);
  while(a.speed>0&&a.tick<600){
    // Cancel the lateral damper so braking owns the whole tyre budget.
    const side=a.vx*2.4/14;
    if(Math.abs(side)>1)throw Error('Cannot cancel lateral demand');
    advance(a,{side,forward:-1,brake:false},{...defaults,model});
    if(a.barrier)throw Error('Barrier during braking');
  }
  if(a.speed!==0)throw Error('Did not stop');
  return {chassis:chassis[model].name,ticks:a.tick,seconds:a.tick*dt,metres:a.s,
    exactSeconds:time,exactMetres:distance};
}

// One sprung mass displaced 50 mm from static equilibrium. This checks the
// integrator against underdamped free decay without tyre or wheel dynamics.
export function suspension(hz){
  const mass=300,k=18000,c=1800,x0=.05;
  const body=createBody({mass,position:[0,x0,0]});
  const alpha=c/(2*mass),omega=Math.sqrt(k/mass-alpha*alpha);
  let maxError=0;
  for(let i=1;i<=2*hz;i++){
    const fy=-k*body.position[1]-c*body.velocity[1];
    integrateBody(body,{force:[0,fy,0]},1/hz);
    const t=i/hz;
    const exact=x0*Math.exp(-alpha*t)*(Math.cos(omega*t)+alpha/omega*Math.sin(omega*t));
    maxError=Math.max(maxError,Math.abs(body.position[1]-exact));
  }
  return {hz,maxErrorMm:1000*maxError};
}

if(import.meta.main)console.log(JSON.stringify({
  braking:chassis.map((_,i)=>stop(i)),suspension:[60,120,240].map(suspension)
},null,2));
