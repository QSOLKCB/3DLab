import {importedProgram,compareLog,format,limits,preset,trace,validateProgram} from './triggers.js';

const $=id=>document.getElementById(id);

export function triggerPanel(run,download){
  const panel=$('kitPanel'),save=$('saveKit'),status=$('triggerStatus'),source=$('kitRoute');
  const map=$('triggerMap'),ctx=map.getContext('2d'),list=$('triggerLog'),time=$('triggerTime');
  const button=$('runTriggers'),output=$('saveTriggers'),rules=$('triggerRules');
  const width=run.level.rows[0].length,height=run.level.rows.length;
  let program=preset(run),result=null,cells=null,job=null,frame=0,version=0,pending=null;
  map.width=source.width;map.height=source.height;
  const dx=map.width/width,dz=map.height/height;
  function draw(){
    ctx.drawImage(source,0,0);
    program.rules.forEach(([kind,x,z,w,d],i)=>{
      const colour=kind==='zone'?'#65e4f4':'#ffbc53';
      ctx.fillStyle=colour+'42';ctx.strokeStyle=colour;ctx.lineWidth=2;
      ctx.fillRect(x*dx,z*dz,w*dx,d*dz);ctx.strokeRect(x*dx+1,z*dz,w*dx-2,d*dz-2);
      ctx.fillStyle=colour;ctx.font='bold 11px sans-serif';ctx.fillText(i+1,x*dx+2,z*dz+11);
    });
    if(!result)return;
    const tick=Number(time.value),cell=cells[tick];
    ctx.beginPath();ctx.arc((cell%width+.5)*dx,(Math.floor(cell/width)+.5)*dz,Math.max(3,dx*.26),0,Math.PI*2);
    ctx.fillStyle='#ff783f';ctx.fill();ctx.strokeStyle='white';ctx.stroke();
    $('triggerAt').textContent='Tick '+tick+' · '+(tick/120).toFixed(3)+' s';
    for(const b of list.children)b.classList.toggle('now',Number(b.dataset.tick)===tick);
  }
  function reset(message='Run to include triggers in the game kit.'){
    version++;pending=null;
    cancelAnimationFrame(frame);
    job=result=cells=null;
    list.replaceChildren();time.hidden=true;output.disabled=true;
    $('triggerAt').textContent='';
    button.textContent='Run triggers';save.disabled=false;
    status.textContent=message;
    draw();
  }
  function edit(){
    reset();
    showRules();
  }
  function showRules(){
    rules.replaceChildren();
    program.rules.forEach(([kind,x,z,w,d],i)=>{
      const b=document.createElement('button');
      b.textContent=(i+1)+' · '+kind+' ('+x+', '+z+')'+(kind==='zone'?' '+w+'×'+d:'')+'  ×';
      b.setAttribute('aria-label','Remove '+b.textContent);
      b.onclick=()=>{program.rules.splice(i,1);edit();};
      rules.append(b);
    });
  }
  function finish(matched){
    list.replaceChildren();
    const events=result.expected.triggers;
    time.max=result.expected.checks.at(-1)[0];time.value=0;time.hidden=false;
    for(const [tick,kind,id,cell] of events){
      const row=document.createElement('button');
      row.dataset.tick=tick;
      row.textContent='Tick '+tick+'  ·  '+kind+(id?' '+id:'')+'  ·  '+cell%width+', '+Math.floor(cell/width);
      row.onclick=()=>{time.value=tick;draw();};
      list.append(row);
    }
    button.textContent='Run again';output.disabled=save.disabled=false;
    status.textContent=(matched?'Matched · ':'')+events.length+' events · included in kit. Select an event to inspect it.';
    draw();
  }
  function stop(message){
    version++;cancelAnimationFrame(frame);job=pending=null;
    output.disabled=!result;save.disabled=false;
    button.textContent=result?'Run again':'Run triggers';
    status.textContent=message+(result?' Previous run retained.':' Plain kit only.');
  }
  function batch(){
    try{
      const part=job.next();
      if(part.done){
        if(pending.log)compareLog(part.value.expected.triggers,pending.log);
        // Edits must never mutate the successful export.
        program={format,rules:part.value.script.rules.slice()};
        cells=pending.cells;result=part.value;job=null;
        showRules();
        finish(!!pending.log);
        pending=null;
        return;
      }
      status.textContent='Replaying tick '+part.value;
      frame=requestAnimationFrame(batch);
    }catch(e){stop(e.message);}
  }
  function start(candidate=program,log=null){
    version++;cancelAnimationFrame(frame);
    output.disabled=save.disabled=true;button.textContent='Cancel replay';
    pending={cells:new Uint16Array(limits.ticks+1),log};
    job=trace(run,candidate,pending.cells);
    batch();
  }
  button.onclick=()=>job?stop('Replay cancelled.'):start();
  const file=$('triggerFile');
  $('checkTriggers').onclick=()=>file.click();
  file.onchange=async()=>{
    const input=file.files[0];
    file.value='';
    if(!input)return;
    const token=++version;
    try{
      if(input.size>4194304)throw Error('Choose a run up to 4 MiB.');
      const text=await input.text();
      if(version!==token||!panel.open)return;
      const checked=importedProgram(run,JSON.parse(text));
      start(checked.program,checked.log);
    }catch(e){
      if(version===token)status.textContent=e instanceof SyntaxError?'Invalid run JSON.':e.message;
    }
  };
  time.oninput=draw;
  const fields=['triggerX','triggerZ','triggerW','triggerD'].map($);
  $('triggerKind').onchange=()=>{
    const point=$('triggerKind').value==='checkpoint';
    for(const f of fields.slice(2)){f.disabled=point;if(point)f.value=1;}
  };
  $('triggerKind').value='checkpoint';$('triggerKind').onchange();
  map.onclick=e=>{
    const rect=map.getBoundingClientRect();
    fields[0].value=Math.floor((e.clientX-rect.left)*width/rect.width);
    fields[1].value=Math.floor((e.clientY-rect.top)*height/rect.height);
  };
  $('addTrigger').onclick=()=>{
    const rule=[$('triggerKind').value,...fields.map(f=>f.valueAsNumber)];
    try{
      program.rules=validateProgram(run.level,{format,rules:[...program.rules,rule]});
      edit();
    }catch(e){status.textContent=e.message;}
  };
  $('resetTriggers').onclick=()=>{program=preset(run);edit();};
  output.onclick=()=>download('Signal-Rush-run.json',JSON.stringify(result)+'\n','application/json');
  panel.onclose=()=>{
    version++;cancelAnimationFrame(frame);job=result=cells=pending=null;
  };
  edit();
  return ()=>result??run;
}
