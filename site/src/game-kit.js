// Signal Rush. The live simulation supplies the reference, including collisions.
// Route replays never read or update the player's best time.
import {fresh,advance,defaults} from './sim.js';
import {Level} from '../vendor/level.js';
import {readArchive,writeArchive} from './archive.js';

export const kitName='3DLab-Game-Kit.zip';
export const kitFiles=['project.godot','game.tscn','game.gd','arena.gd','rules.gd','level.gd',
  'replay.gd','triggers.gd','hud.gd','README.txt','LICENSE','NOTICE','run.json'];
const paths=kitFiles.map(name=>['Signal-Rush/'+name,name==='run.json'?4194304:131072]);

// Keep the target on the original grid after turns, even at non-integral
// ticks per tile. A normal keyboard command lasts a whole number of ticks.
function solve(route,walk){
  const commands=[],tiles=[0,0],ticks=[0,0],perTile=480/(5.6*walk*.01);
  const home=[...route].reverse().map(c=>'SWNE'[Level.compass.indexOf(c)]).join('');
  for(const c of route+home){
    const [x,z]=Level.directions[Level.compass.indexOf(c)],axis=x?0:1;
    tiles[axis]+=x||z;
    const target=Math.round(tiles[axis]*perTile);
    commands.push([Math.abs(target-ticks[axis]),x,-z,false,false,0]);
    ticks[axis]=target;
  }
  return commands;
}

export function gameRun(input,options=defaults,inputs=null){
  const report=Level.check(input);
  if(!report.ok)throw Error(report.issues[0].message);
  const level=Level.compile(input),{walk,jump,sens,invert}={...defaults,...options};
  const settings={walk,jump,sens,invert};
  const commands=inputs??solve(report.route,walk);
  const a=fresh('flag',level,{persist:false}),g=a.world;
  let cell=g.start,blockedX=0,blockedZ=0,signature=0;
  const events=[[0,'spawn',cell]],checks=[];
  const event=(name,index=cell)=>events.push([a.tick,name,index]);
  for(const [ticks,side,forward,brake,up,yaw] of commands){
    const keys={side,forward,brake,jump:up};
    a.yaw=yaw;
    for(let i=0;i<ticks&&!a.done;i++){
      const mask=a.mask,taken=a.taken,prev=cell;
      advance(a,keys,settings);
      cell=Math.round(a.z/4)*g.w+Math.round(a.x/4);
      if(a.blocked&1)blockedX++;
      if(a.blocked&2)blockedZ++;
      if(mask!==a.mask){
        const key=g.cells[cell].toUpperCase();
        event('relay '+key);
        for(let j=0;j<g.cells.length;j++)if(g.cells[j]===key)event('open '+key,j);
      }
      if(cell!==prev&&'AB'.includes(g.cells[cell]))event('cross '+g.cells[cell]);
      if(!taken&&a.taken)event('flag');
      if(a.done)event('capture');
      // An order-sensitive check over discrete state at every 120 Hz tick.
      const code=cell*64+a.mask*16+a.blocked*4+Number(a.taken)*2+Number(a.y>0);
      signature=(Math.imul(signature,65599)+code)&0x7fffffff;
    }
    checks.push([a.tick,a.x,a.z,a.y,a.vy,blockedX,blockedZ,signature]);
    if(a.done)break;
  }
  if(!inputs&&(!a.done||a.mask!==g.need||blockedX||blockedZ))throw Error('Route failed the live movement check.');
  const expected={events,checks,mask:a.mask,taken:a.taken,split:a.run.split,finish:a.run.finish};
  return {format:'3dlab.game/1',level,settings,route:report.route,commands,expected};
}

export function kitArchive(files,run){
  if(files.length!==paths.length-1)throw Error('Incomplete game kit.');
  const data=new TextEncoder().encode(JSON.stringify(run)+'\n');
  if(data.length>paths.at(-1)[1])throw Error('Game replay exceeds 4 MiB.');
  return writeArchive([...files,data].map((bytes,i)=>[paths[i][0],bytes]));
}

export function customiseKit(bytes,run){
  const files=readArchive(bytes,paths);
  if(files.length!==paths.length)throw Error('Incomplete game kit.');
  return kitArchive(files.slice(0,-1),run);
}
