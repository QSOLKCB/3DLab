import {chassis,gates,gateRadius} from './sim.js';
import {icon} from './icons.js';
import {HZ} from '../vendor/clock.js';
import {experiment,readTest,referenceTrace,telemetryCSV,testInput} from './test-track.js';
import {references,referenceRuns,sweepCSV} from './track-sweep.js';
import {chart,colours} from './track-graph.js';

const $=id=>document.getElementById(id);
const fixed=(n,places=1)=>n.toFixed(places);
const seconds=(t,precision=2)=>(t/HZ).toFixed(precision);
const number=(n,digits,unit='')=>fixed(n,digits)+unit;
const delta=(n,digits,unit)=>Math.abs(n)<.5*10**-digits?'±0'+unit:
  (n<0?'−':'+')+number(Math.abs(n),digits,unit);
const car=i=>'<span class="trackCar" style="--car:'+colours[i]+'">'+chassis[i].name+'</span>';

function metric(label,value,base,digits,unit='',deltaUnit=unit){
  const change=delta(value-base,digits,deltaUnit);
  return '<div class="trackStat" data-label="'+label+'">'+number(value,digits,unit)+
    '<small title="100% lateral grip · '+number(base,digits,unit)+'">'+change+'</small></div>';
}
function row({stats:s},base,i){
  const time=s.finishSeconds===null?
    '<div class="trackStat" data-label="Finish">DNF<small>'+Math.floor(s.metres)+' m</small></div>':
    base.finishSeconds===null?
      '<div class="trackStat" data-label="Finish">'+fixed(s.finishSeconds,2)+' s<small>Base DNF</small></div>':
      metric('Finish',s.finishSeconds,base.finishSeconds,2,' s');
  const gateButtons=gates.map((_,index)=>{
    const g=s.crossings[index],label=s.chassis+' · Gate '+(index+1)+' · '+
      (g?(g.hit?'Hit':'Miss')+' at '+seconds(g.tick,3)+' s':'Unreached');
    return '<button aria-label="'+label+'" title="'+label+'" '+(g?'data-run="'+i+'" data-index="'+index+
      '" class="'+(g.hit?'hit':'miss')+'"':'disabled')+'>'+(index+1)+'</button>';
  }).join('');
  return '<div class="trackRow"><div>'+car(i)+'</div>'+time+
    metric('Avg km/h',s.averageKmh,base.averageKmh,1)+metric('Peak km/h',s.peakKmh,base.peakKmh,1)+
    metric('Saturated',s.saturatedPct,base.saturatedPct,1,'%',' pp')+
    (s.unreached||base.unreached?
      '<div class="trackStat" data-label="Misses">'+s.missed+'<small>of '+s.crossings.length+' seen</small></div>':
      metric('Misses',s.missed,base.missed,0))+
    '<div class="trackGates">'+gateButtons+'</div></div>';
}

export function setupTrack(download){
  const panel=$('trackPanel'),source=$('trackSource'),grip=$('lateralGrip'),graph=$('trackGraph');
  const seek=$('trackSeek'),play=$('trackPlay'),rate=$('trackRate'),list=$('trackSummary');
  const sources=Object.fromEntries(references.map((key,i)=>[key,testInput(referenceTrace(i))]));
  let active;
  const sweep=$('trackSweep'),carChoice=$('sweepCar'),rows=$('sweepRows');
  let laps;
  function showLaps(){
    if(!sweep.open)return;
    laps??=referenceRuns();
    const visible=laps.filter(s=>s.chassis===carChoice.value);
    visible.sort((a,b)=>a.lateral-b.lateral);
    rows.innerHTML=visible.map(s=>{
      const misses=s.crossings.filter(g=>!g.hit).map(g=>g.gate);
      const current=s.source===source.value&&s.lateral===Number(grip.value);
      return '<tr class="'+(current?'current':'')+'"><td>'+s.lateral+'%</td>'+
        '<td><button data-source="'+s.source+'" data-lateral="'+s.lateral+'" data-gate="'+(misses[0]||1)+
        '" aria-label="Replay '+s.traceName+' inputs at '+s.lateral+'%">'+s.traceName+'</button></td>'+
        '<td>'+fixed(s.finishSeconds,3)+'</td><td>'+fixed(s.averageKmh,2)+'</td><td>'+fixed(s.peakKmh,2)+
        '</td><td>'+fixed(s.saturatedPct,2)+'%</td><td>'+s.barrierTicks+'</td><td class="'+
        (misses.length?'misses':'clean')+'">'+(misses.join(' · ')||'Clear')+'</td></tr>';
    }).join('');
  }
  sweep.ontoggle=carChoice.onchange=showLaps;
  rows.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    const {source:key,lateral,gate}=button.dataset;
    source.value=key;
    select(Number(lateral),[carChoice.selectedIndex,selected?.[1]??Number(gate)-1]);
    list.querySelector('[aria-current]').focus();
  };
  $('sweepCSV').onclick=()=>download('Copper-Run-27.csv',sweepCSV(laps??=referenceRuns(),true),'text/csv');
  let compare,session,marker,selected,mode='speed',tick=0,animation=0,previous=0,elapsed=0;
  const hint='Select a gate to inspect the crossing. Pass within '+gateRadius+' m of centre. Struck numbers are misses. Grey gates were not reached.';

  function display(t){
    tick=Math.min(session.end,Math.max(0,t));
    marker(tick);
    seek.value=tick;
    seek.style.setProperty('--fill',tick/session.end*100+'%');
    $('trackTime').textContent=seconds(tick)+' / '+seconds(session.end)+' s';
    const k=session.inputs[Math.max(0,tick-1)];
    $('trackControls').textContent='Pedal '+Math.round(k.forward*100)+'%   ·   Steer '+Math.round(k.side*100)+'%'+(k.brake?'   ·   Drift':'');
    session.runs.forEach(({frames,stats},i)=>{
      const f=frames[Math.min(tick,stats.ticks)];
      const unit=mode==='road'?' m':mode==='speed'?' km/h':'%';
      const value=mode==='road'?f.distance:f[mode];
      const readout=$('trackLive').children[i].lastElementChild;
      readout.textContent=(tick>stats.ticks?'✓ ':'')+fixed(value,0)+unit;
      readout.classList.toggle('limited',f.saturated&&tick<=stats.ticks);
    });
  }
  function pause(){
    cancelAnimationFrame(animation);animation=0;
    play.innerHTML=icon('play')+'Replay';
  }
  function step(ms){
    elapsed+=Math.max(0,ms-previous)*HZ*Number(rate.value)/1000;
    previous=ms;
    display(Math.floor(elapsed));
    if(tick===session.end)pause();
    else animation=requestAnimationFrame(step);
  }
  play.onclick=()=>{
    if(animation){pause();return;}
    clearGate();
    if(tick===session.end)display(0);
    elapsed=tick;previous=performance.now();
    play.innerHTML=icon('pause')+'Pause';
    animation=requestAnimationFrame(step);
  };
  seek.oninput=()=>{pause();clearGate();display(Number(seek.value));};
  function clearGate(){
    selected=null;
    list.querySelector('[aria-current]')?.removeAttribute('aria-current');
    $('trackGate').textContent=hint;
  }
  function inspect(i,index){
    clearGate();
    const s=session.runs[i].stats,g=s.crossings[index],base=session.stock[i].stats.crossings[index];
    if(!g)return;
    selected=[i,index];
    list.querySelector('[data-run="'+i+'"][data-index="'+index+'"]').setAttribute('aria-current','true');
    display(g.tick);
    $('trackGate').textContent=s.chassis+' · Gate '+g.gate+' at '+g.metres+' m · '+(g.hit?'Hit':'Miss')+
      ' at '+seconds(g.tick,3)+' s · '+fixed(Math.abs(g.errorMetres),2)+' m '+(g.errorMetres<0?'left':'right')+
      ' of centre · '+fixed(g.kmh)+' km/h · '+fixed(g.usePct)+
      '% tyre use · '+(base?'100% grip '+(base.hit?'hit':'missed')+' at '+seconds(base.tick,3)+' s ('+fixed(Math.abs(base.errorMetres),2)+' m)':'100% grip did not reach this gate');
  }
  list.onclick=e=>{
    const button=e.target.closest('button[data-run]');
    if(!button)return;
    pause();
    inspect(Number(button.dataset.run),Number(button.dataset.index));
  };
  function draw(){
    if(!panel.open||!session)return;
    marker=chart(graph,session,mode);
    display(tick);
  }
  new ResizeObserver(draw).observe(graph);
  for(const b of $('trackModes').children)b.onclick=()=>{
    mode=b.dataset.chart;
    for(const item of $('trackModes').children)item.setAttribute('aria-pressed',item===b);
    draw();
  };
  function update(){
    pause();
    const lateral=Number(grip.value);
    session=compare(lateral);
    seek.max=session.end;
    $('lateralValue').textContent=lateral+'%';
    grip.style.setProperty('--fill',(lateral-40)/120*100+'%');
    for(const b of $('trackPresets').children)b.setAttribute('aria-pressed',Number(b.dataset.grip)===lateral);
    list.innerHTML='<div class="trackRow trackLabels"><span>Chassis</span><span>Finish</span><span>Avg km/h</span>'+
      '<span>Peak km/h</span><span>Saturated</span><span>Misses</span><span>Gates · 1–10</span></div>'+
      session.runs.map((run,i)=>row(run,session.stock[i].stats,i)).join('');
    draw();
    if(selected)inspect(...selected);
    else clearGate();
    showLaps();
  }
  function select(lateral,gate){
    const data=sources[source.value],{power,grip:tyres,mass}=data.setup;
    compare=experiment(data).compare;
    active=source.value;
    grip.value=lateral??data.lateral;tick=0;selected=gate;
    $('trackError').hidden=true;
    update();
    $('trackSetup').textContent='1,000 m   ·   '+seconds(session.inputs.length)+' s of inputs at '+HZ+' Hz   ·   Power '+power+
      '%   ·   Tyres '+tyres+'%   ·   Mass '+mass+'%';
  }
  source.onchange=()=>{
    if(references.includes(active)&&references.includes(source.value))select(Number(grip.value),selected);
    else select();
  };
  grip.oninput=update;
  for(const b of $('trackPresets').children)b.onclick=()=>{grip.value=b.dataset.grip;update();};
  $('trackJSON').onclick=()=>download('Copper-Run.json',JSON.stringify(session.report)+'\n','application/json');
  $('trackCSV').onclick=()=>download('Copper-Run.csv',telemetryCSV(session),'text/csv');
  $('trackOpen').onclick=()=>$('trackFile').click();
  $('trackFile').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';
    if(!file)return;
    try{
      if(file.size>1048576)throw Error();
      sources.file=readTest(JSON.parse(await file.text()));
      source.querySelector('[value=file]').hidden=false;
      source.value='file';select();
    }catch{
      $('trackError').textContent='Could not open that trace. Choose a Test track JSON up to 1 MiB.';
      $('trackError').hidden=false;
    }
  };
  $('closeTrack').onclick=()=>panel.close();
  panel.onclose=pause;
  $('trackLive').innerHTML=chassis.map((_,i)=>'<div>'+car(i)+'<b></b></div>').join('');
  for(const b of $('trackModes').children)b.setAttribute('aria-pressed',b.dataset.chart===mode);
  return last=>{
    source.querySelector('[value=drive]').disabled=!last;
    if(last)sources.drive=testInput(last.trace,last.setup);
    source.value=last?'drive':'reference';
    panel.showModal();
    select();
  };
}
