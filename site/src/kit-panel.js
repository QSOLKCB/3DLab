import {triggerPanel} from './trigger-panel.js';
import {readWorld} from './world.js';
import {source} from './art.js';
import {gameRun,customiseKit,kitName} from './game-kit.js';
import {Level} from '../vendor/level.js';
import {tiles} from './editor.js';
import {runTime} from '../vendor/flag-run.js';

const $=id=>document.getElementById(id);

function preview(run){
  const canvas=$('kitRoute'),ctx=canvas.getContext('2d');
  const g=Level.world(run.level),step=Math.min(560/g.w,368/g.h);
  canvas.width=Math.ceil(step*g.w);canvas.height=Math.ceil(step*g.h);
  ctx.scale(step,step);
  for(let i=0;i<g.cells.length;i++){
    ctx.fillStyle=tiles[g.cells[i]][1];
    ctx.fillRect(i%g.w,Math.floor(i/g.w),.96,.96);
  }
  ctx.beginPath();
  for(const [x,z] of Level.trace(g,run.route))ctx.lineTo(x+.48,z+.48);
  ctx.strokeStyle='#fff';ctx.lineWidth=.14;ctx.lineJoin='round';ctx.stroke();
  ctx.font='bold .67px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  for(let i=0;i<g.cells.length;i++){
    const t=g.cells[i];
    if(!'SEabAB'.includes(t))continue;
    const x=i%g.w,z=Math.floor(i/g.w);
    ctx.fillStyle=tiles[t][1];ctx.fillRect(x,z,.96,.96);
    ctx.fillStyle='#141722';ctx.fillText(t,x+.48,z+.52);
  }
}

export function kitPanel(map,settings,download,world=[]){
  const run=gameRun(map,settings);
  if(world.length)run.world=readWorld(run.level.rows,world);
  const panel=$('kitPanel'),save=$('saveKit'),list=$('kitEvents');
  const {events,split,finish}=run.expected;
  preview(run);
  const selected=triggerPanel(run,download);
  $('kitMap').textContent=run.level.name;
  $('kitSteps').textContent=run.route.length+' steps to the flag · '+run.settings.walk+'% speed';
  $('kitTime').textContent=runTime(split)+' flag  /  '+runTime(finish)+' capture';
  const labels={spawn:'Spawn',flag:'Flag secured',capture:'Captured'};
  list.replaceChildren();
  for(const [tick,event,index] of events){
    const row=document.createElement('li'),when=document.createElement('span');
    const w=run.level.rows[0].length;
    when.textContent='Tick '+tick;
    row.append(when,(labels[event]||event[0].toUpperCase()+event.slice(1))+' · '+index%w+', '+Math.floor(index/w));
    list.append(row);
  }
  $('kitError').textContent='';
  $('closeKit').onclick=()=>panel.close();
  save.disabled=false;
  const send=async()=>{
    const snapshot=selected();
    save.disabled=true;
    try{
      const res=await fetch(source(kitName));
      if(!res.ok)throw Error('Unable to load the game kit.');
      const zip=customiseKit(new Uint8Array(await res.arrayBuffer()),snapshot);
      if(!panel.open||save.onclick!==send||snapshot!==selected())return;
      download(kitName,zip,'application/zip');
      panel.close();
    }catch(e){if(save.onclick===send)$('kitError').textContent=e.message;}
    finally{if(save.onclick===send)save.disabled=false;}
  };
  save.onclick=send;
  panel.showModal();
}
