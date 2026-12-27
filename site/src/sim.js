// Pure 120 Hz rules. World axes are +X east, +Y up and -Z down the course.
import {ground} from './terrain.js';
import {HZ} from '../vendor/clock.js';
import {clamp} from '../vendor/modules/math/index.js';
import {tyreGrip} from '../vendor/grip.js';
import {createBody, flightConfig, stepFlight} from '../vendor/modules/flight/index.js';
import {ballisticStep, JUMP_IMPULSE} from '../vendor/physics.js';
import {FlagRun} from '../vendor/flag-run.js';
import {Level} from '../vendor/level.js';

export const dt=1/HZ;
export const scenes={
  road:{name:'Copper Run',genre:'Driving',icon:'car',goal:'Pass through the gold gates before the finish.'},
  range:{name:'Sector 09',genre:'Target range',icon:'target',goal:'Clear all six sentries. Reload with R.'},
  sky:{name:'Cloudbreak',genre:'Flight',icon:'plane',goal:'Steer through the rings. Catch at least six.'},
  flag:{name:'Signal Rush',genre:'Flag run',icon:'flag',goal:'Touch both relays, take the flag and return to spawn.'}
};
export const initialMap={format:'le/1',name:'Signal Rush',rows:[
  '###############',
  '#......E......#',
  '#.####...####.#',
  '#....#A.B#....#',
  '#.a..#...#..b.#',
  '#....#...#....#',
  '###.........###',
  '#...##...##...#',
  '#.............#',
  '#..##..S..##..#',
  '###############'
]};
export function validate(input) {
  const result=Level.check(input);
  if(!result.ok)throw Error(result.issues[0].message);
  return Level.compile(input);
}
export const course=s=>19*(1-Math.cos(s*.024))+6*Math.sin(s*.037);
export const slope=s=>.456*Math.sin(s*.024)+.222*Math.cos(s*.037);
export const finish=1000;
export const handlingLimits={grip:[40,160],power:[55,165],mass:[60,180]};
export const gateRadius=2.8;
export const chassis=[
  {name:'Jackal',mass:1.15},
  {name:'Mako',mass:1},
  {name:'Rampart',mass:1.48}
];
export const gates=Array.from({length:10},(_,i)=>({s:90+i*95,x:[0,-3.8,3.8,0][i%4]}));
export const rings=Array.from({length:10},(_,i)=>({s:80+i*68,x:18*Math.sin(i*1.44),y:32+9*Math.sin(i*.92)}));
export const defaults={model:0,paint:0,grip:110,power:100,speed:100,response:100,
  time:'Sunset',haze:55,shadow:true,wire:false,gun:'Swift S6',coat:0,sight:'Blade',stock:'Loop',
  asset:'Loadout',sun:100,fill:100,resolution:100,mass:100,thrust:100,jump:100,
  sens:100,invert:false,walk:100,strafe:100,cull:true};
export function fresh(id,map=initialMap,{persist=true,terrain=false}={}) {
  const g=Level.world(map),flag=id==='flag';
  return {id,tick:0,done:'',flash:'',fade:0,score:0,passed:0,s:0,offset:0,speed:0,vx:0,grip:0,saturated:false,barrier:false,
    plane:createBody({position:[0,terrain?82:32,0]}),x:flag?g.start%g.w*4:0,z:flag?Math.floor(g.start/g.w)*4:9,
    yaw:0,pitch:0,y:0,vy:0,ads:false,mag:8,reload:0,cool:0,hit:0,targets:[true,true,true,true,true,true],
    world:g,blocked:0,mask:0,taken:false,run:flag?new FlagRun(JSON.stringify(map.rows),'solo','runner',persist):null};
}
export const drone=(index,t,options)=>[
  [-6,0,6,-8,3,8][index]+Math.sin(t*(.9+index*.1)*options.strafe/100+index*2)*1.45,
  [2.3,1.75,3.6,4.8,3.8,1.7][index]+Math.sin(t*1.7+index)*.38,
  [-4,-8,-4,-15,-17,-14][index]];
function say(a,text,audio,key='ping') { a.flash=text; a.fade=1; audio(key); }
function end(a,text,audio) { a.done=text; a.fade=0; audio('ping'); }
function checkpoints(a,list,hit,audio) {
  const gate=list[a.passed];
  if(!gate||a.s<gate.s)return;
  a.passed++;
  if(hit(gate)){a.score++;say(a,'Gate '+a.score+' / 10',audio);}
  else say(a,'Missed gate',audio,'bump');
}
function drive(a,k,o,sound) {
  const mass=chassis[o.model].mass*o.mass/100;
  // The track can vary the sideways limit alone. Normalise lateral demand
  // into the existing friction circle, then convert the force back to road units.
  const lateral=(o.lateral??100)/100;
  const force=tyreGrip({longitudinal:(k.forward>0?10*o.power/100*k.forward:16*k.forward)-(k.brake?7:0),
    lateral:(k.side*14-a.vx*(k.brake?1.2:2.4))/lateral,load:mass*9.81,mu:o.grip/100});
  a.grip=force.delivered/force.limit;
  a.saturated=force.request>=force.limit;
  a.speed=clamp(a.speed+(force.fx/mass-.55-a.speed*a.speed*.003)*dt,0,68);
  const bend=(slope(a.s+1)-slope(a.s-1))/2;
  a.vx+=(force.fy*lateral/mass-.063*bend*a.speed*a.speed)*dt;
  if(a.speed<2)a.vx*=.92;
  a.s+=a.speed*dt;
  a.offset+=a.vx*dt;
  a.barrier=Math.abs(a.offset)>5.65;
  if(a.barrier){
    if(Math.abs(a.vx)>1.1)say(a,'Barrier',sound,'bump');
    a.offset=Math.sign(a.offset)*5.65;
    a.vx*=-.25;
    a.speed*=.984;
  }
  checkpoints(a,gates,g=>Math.abs(g.x-a.offset)<gateRadius,sound);
  if(a.s>=finish)end(a,'Finish line',sound);
}
function fly(a,k,o,sound){
  const cfg=flightConfig({assisted:true,acceleration:52*o.thrust/100,response:o.response*.033,maxSpeed:28*o.speed/100});
  stepFlight(a.plane,{thrust:[k.side*.75,k.forward*.65,-(k.brake?.4:1)]},dt,cfg);
  const p=a.plane.position;
  a.s=-p[2];a.speed=-a.plane.velocity[2];
  if(o.terrain){
    // Assisted clearance over the rendered triangles, including the canopy.
    const floor=ground(o.seed,p[0],a.s)+22;
    if(p[1]<floor||p[1]>240)a.plane.velocity[1]=0;
    p[1]=clamp(p[1],floor,240);
    return;
  }
  p[0]=clamp(p[0],-35,35);p[1]=clamp(p[1],9,58);
  checkpoints(a,rings,g=>Math.hypot(g.x-p[0],g.y-p[1])<=8,sound);
  if(a.passed===rings.length)end(a,a.score>=6?'Course clear':'Try for six',sound);
}
const cell=(g,x,z)=>Math.round(z/4)*g.w+Math.round(x/4);
function walk(a,k,o,sound){
  const flag=a.id==='flag',g=a.world;
  const length=Math.max(1,Math.hypot(k.side,k.forward));
  const d=(k.brake?9:5.6)*o.walk*.01*dt/length*(a.ads?.6:1);
  const c=Math.cos(a.yaw),s=Math.sin(a.yaw);
  const x=a.x+(k.side*c-k.forward*s)*d,z=a.z-(k.side*s+k.forward*c)*d;
  const safe=(x,z)=>{
    if(!flag)return Math.abs(x)<11.4&&z<12&&z>-20;
    for(const dx of [-.34,.34])for(const dz of [-.34,.34])
      if(Level.blocked(g.cells[cell(g,x+dx,z+dz)],a.mask,g.need))return false;
    return true;
  };
  a.blocked=0;
  if(safe(x,a.z))a.x=x;
  else a.blocked|=1;
  if(safe(a.x,z))a.z=z;
  else a.blocked|=2;
  if(k.jump&&a.y===0)a.vy=JUMP_IMPULSE*o.jump/100;
  const step=ballisticStep(a.y,a.vy,dt);
  a.y=step.elevation;a.vy=step.velocity;
  if(flag){
    const pos=cell(g,a.x,a.z),bit=Level.bit(g.cells[pos]);
    if(bit&&!(a.mask&bit)){a.mask|=bit;say(a,'Relay '+(bit===1?'A':'B')+' online',sound);}
    const tick=a.tick/2; // FlagRun uses a 60 Hz timebase.
    if(pos===g.exit&&!a.taken){a.taken=true;a.run.event({type:'flagtake',tick});say(a,'Flag secured · Return to base',sound);}
    if(a.taken&&pos===g.start){a.run.event({type:'capture',tick});end(a,a.run.record?'New record':'Flag captured',sound);}
  }else{
    a.ads=k.ads;
    if(a.reload>0&&!--a.reload)a.mag=8;
    if(a.cool>0)a.cool--;
    if(a.hit>0)a.hit--;
    if(!a.reload&&a.mag<8&&(k.reload||(!a.mag&&!a.cool))){a.reload=120;sound('rack');}
    if(k.fire&&a.mag&&!a.reload&&!a.cool){
      a.cool=22;a.mag--;sound('shot');
      const dir=[-s*Math.cos(a.pitch),Math.sin(a.pitch),-c*Math.cos(a.pitch)];
      let near=Infinity,hit=-1;
      a.targets.forEach((alive,i)=>{
        if(!alive)return;
        const [x,y,z]=drone(i,a.tick*dt,o),v=[x-a.x,y-a.y-1.7,z-a.z];
        const depth=v.reduce((sum,n,j)=>sum+n*dir[j],0);
        if(depth>0&&depth<near&&Math.hypot(...v.map((n,j)=>n-depth*dir[j]))<1.05){near=depth;hit=i;}
      });
      if(hit>=0){
        a.targets[hit]=false;a.score++;a.hit=20;sound('ping');
        if(a.score===6)end(a,'Range clear',sound);
      }
    }
  }
}
export function advance(a,k,o,sound=()=>{}){
  if(a.done)return;
  if(!a.tick&&a.run)a.run.event({type:'spawn',tick:0});
  a.tick++;a.fade=Math.max(0,a.fade-dt);
  if(a.id==='road')drive(a,k,o,sound);
  else if(a.id==='sky')fly(a,k,o,sound);
  else walk(a,k,o,sound);
}
