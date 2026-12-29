import {regionGLB} from './interchange.js';
import {validSeed,width} from './terrain.js';
import {routes,surveyCSV} from './survey.js';

const $=id=>document.getElementById(id);
const fmt=n=>n.toLocaleString('en-AU',{maximumFractionDigits:0});
const history=[];
const trace=['#66ded1','#ff9259','#c6a7ff','#ffda79','#a7c3ff','#f78fbc'];
let selected=0;
export function terrainControls(o){
  return '<div class="field">World seed<div class="seedEntry"><input id="terrainSeed" aria-label="World seed" type="number" min="0" max="4294967295" value="'+o.seed+'">'+
    '<button id="newSeed" title="Choose another seed">New</button></div></div>'+
    '<label class="field">Landscape<select id="detail" data-key="detail">'+
    Object.entries({reference:'3DL-003 reference',low:'Living · low',medium:'Living · medium',high:'Living · high'})
      .map(([key,label])=>'<option value="'+key+'" '+(o.detail===key?'selected':'')+'>'+label+'</option>').join('')+
    '</select></label>'+
    '<label class="field">Height grid<select id="heightMode" disabled><option value="js">JavaScript</option>'+
    '<option value="wasm">Rust · Wasm</option></select></label>'+
    '<div id="heightStatus" role="status"></div>'+
    '<div id="terrainStats"><span>Borders<b id="edgeCount">—</b></span><span>Max gap<b id="edgeGap">—</b></span>'+
    '<span>Draw calls<b id="terrainDraws">—</b></span></div>'+
    '<div id="terrainStatus" role="status"></div>'+
    '<label class="field">Survey route<select id="routeLength">'+routes.map(n=>'<option value="'+n+'">'+n/1000+' km</option>').join('')+'</select></label>'+
    '<button class="wide primary" id="runSurvey" disabled>Run survey</button>'+
    '<button class="wide" id="viewSurvey">Flight reports</button>'+
    '<p>Play to fly freely. A survey restarts the flight and renders one frame every 40 m. Change the seed and repeat to compare.</p>'+
    '<details id="region"><summary>Terrain region GLB</summary>'+
    '<label class="field">Area<select id="patchSize"><option value="1">1 tile · 192 m</option>'+
    '<option value="3" selected>3 × 3 · 576 m</option><option value="5">5 × 5 · 960 m</option></select></label>'+
    '<label class="field">East tile<input type="number" id="eastTile" value="0" min="-1000000" max="1000000" required></label>'+
    '<label class="field">Forward tile<input type="number" id="forwardTile" value="0" min="-1000000" max="1000000" required></label>'+
    '<button class="wide" id="locateTile">Use aircraft tile</button>'+
    '<button class="wide" id="saveRegion">Download region GLB</button>'+
    '<p id="regionInfo" role="status">Ground and water surface at source scale, without trees or horizon fade.</p></details>'+
    '<a class="wide" href="#sky">Back to rings ↗</a>';
}

function reportsButton(){
  $('viewSurvey').disabled=!history.length;
  $('viewSurvey').textContent='Flight reports'+(history.length?' · '+history.length:'');
}
export function bindTerrain(o,change,run,download,pause,position){
  const east=$('eastTile'),forward=$('forwardTile');
  $('locateTile').onclick=()=>{
    pause();
    const [x,,z]=position();
    east.value=Math.floor(x/width);
    forward.value=Math.floor(-z/width);
  };
  $('saveRegion').onclick=()=>{
    if(!east.reportValidity()||!forward.reportValidity())return;
    const side=Number($('patchSize').value),x=east.valueAsNumber,s=forward.valueAsNumber;
    try{
      const bytes=regionGLB(o.seed,x,s,side,!!o.detail&&o.detail!=='reference');
      download('Cloudbreak-'+o.seed+'-'+x+'-'+s+'-'+side+'.glb',bytes,'model/gltf-binary');
      $('regionInfo').textContent='Exported '+side*side+' tiles · '+fmt(bytes.byteLength)+' bytes';
    }catch(e){$('regionInfo').textContent=e.message;}
  };
  const seed=$('terrainSeed');
  seed.onchange=()=>{
    if(!validSeed(seed.valueAsNumber)){seed.value=o.seed;return;}
    if(seed.valueAsNumber!==o.seed)change(seed.valueAsNumber);
  };
  seed.onkeydown=e=>{if(e.key==='Enter')seed.blur();};
  $('newSeed').onclick=()=>change(crypto.getRandomValues(new Uint32Array(1))[0]);
  $('runSurvey').onclick=()=>run(Number($('routeLength').value));
  reportsButton();
  $('viewSurvey').onclick=()=>{
    pause();selected=0;$('flightPanel').showModal();showReport();
  };
  $('closeFlight').onclick=()=>$('flightPanel').close();
  for(const ext of ['json','csv'])$('flight'+ext).onclick=()=>{
    const r=history[selected];
    download('Terrain-'+r.seed+'-'+r.metres+'m.'+ext,ext==='csv'?surveyCSV(r):JSON.stringify(r)+'\n',
      ext==='csv'?'text/csv':'application/json');
  };
}
export function flightUI(active){
  for(const id of ['terrainSeed','newSeed','detail','routeLength','heightMode','locateTile','saveRegion'])$(id).disabled=active;
  $('runSurvey').textContent=active?'Stop survey':'Run survey';
  $('viewSurvey').disabled=active||!history.length;
}
export function terrainReadout(stats,calls,run,grids){
  const status=$('heightStatus');
  const message=grids.failed?'Wasm unavailable · using JavaScript':
    grids.wasm?'Rust · '+fmt(grids.wasm)+' grids'+(grids.js?' · '+fmt(grids.js)+' JS':''):'';
  if(status.textContent!==message)status.textContent=message;
  if(grids.failed)$('heightMode').value='js';
  $('runSurvey').disabled=false;
  $('edgeCount').textContent=fmt(stats.edges);
  $('edgeGap').textContent=stats.maxGap===0?'0 m':stats.maxGap.toPrecision(3)+' m';
  $('terrainDraws').textContent=calls;
  const bad=stats.mismatches>0;
  const text=bad?fmt(stats.mismatches)+' mismatched edges':
    run?'Survey · '+fmt(run.report.samples.length*run.report.interval)+' / '+fmt(run.report.metres)+' m':
    fmt(stats.pairs)+' matched pairs · '+(stats.generated-stats.retired)+' tiles';
  const el=$('terrainStatus');
  if(el.textContent!==text)el.textContent=text;
  el.classList.toggle('invalid',bad);
}
export function saveSurvey(report){
  history.unshift(report);
  if(history.length>trace.length)history.pop();
  reportsButton();
  if(!report.summary.mismatches)$('terrainStatus').textContent=fmt(report.metres)+' m matched · '+report.samples.length+' frames';
}

function drawChart(){
  const canvas=$('flightChart'),ctx=canvas.getContext('2d');
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio,2);
  const run=history[selected],all=history.filter(r=>r.metres===run.metres);
  canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr);
  const min=Math.max(0,Math.min(...all.map(r=>r.summary.min))-2),max=Math.max(...all.map(r=>r.summary.max))+2;
  const x=d=>33+(w-52)*d/run.metres,y=c=>13+(h-43)*(max-c)/(max-min);
  ctx.font='12px Space,sans-serif';ctx.fillStyle='#aab3c1';ctx.strokeStyle='#2e3541';
  ctx.textAlign='right';
  for(let i=0;i<=4;i++){
    const v=Math.round(min+(max-min)*i/4);
    ctx.fillText(v,25,y(v)+4);ctx.beginPath();ctx.moveTo(x(0),y(v));ctx.lineTo(x(run.metres),y(v));ctx.stroke();
  }
  const count=w<420?2:5;
  for(let i=0;i<=count;i++){
    const m=run.metres*i/count;
    ctx.textAlign=i===0?'left':i===count?'right':'center';
    ctx.fillText(m>=1000?m/1000+' km':m+' m',x(m),h-7);
  }
  for(const other of [...all.filter(r=>r!==run),run]){
    ctx.lineWidth=other===run?2.3:1.5;ctx.globalAlpha=other===run?1:.54;
    ctx.strokeStyle=trace[history.indexOf(other)];
    ctx.beginPath();
    for(const s of other.samples)ctx.lineTo(x(s.station),y(s.calls));
    ctx.stroke();
  }
}
function showReport(){
  const r=history[selected],s=r.summary;
  $('flightHeading').textContent='Seed '+r.seed+' · '+r.metres/1000+' km';
  $('flightSummary').textContent=s.mismatches?
    s.mismatches+' mismatches · first at '+fmt(s.firstFault.metres)+' m between '+s.firstFault.tile+' and '+s.firstFault.neighbour:
    fmt(s.verifiedMetres)+' m checked · '+fmt(s.edges)+' borders · '+fmt(s.pairs)+' vertex pairs matched';
  $('flightSummary').classList.toggle('invalid',!!s.mismatches);
  $('flightRuns').innerHTML=history.map((row,i)=>{
    const t=row.summary;
    return '<button style="--trace:'+trace[i]+'" aria-pressed="'+(i===selected)+'"><span>'+row.seed+'</span><span>'+
      row.metres/1000+' km</span><span>'+row.renderer+'</span><span>'+t.mismatches+'</span><span>'+t.min+' / '+t.median+' / '+t.max+'</span></button>';
  }).join('');
  Array.from($('flightRuns').children).forEach((b,i)=>b.onclick=()=>{selected=i;showReport();$('flightRuns').children[i].focus();});
  $('flightMeta').textContent=r.renderer+' · '+(r.settings.detail||'reference')+' · '+r.samples.length+' frames · '+s.mean.toFixed(1)+' calls on average · peak '+s.max+
    ' at '+fmt(s.peakAt)+' m · '+fmt(s.generated)+' tiles built · '+fmt(s.retired)+' retired';
  drawChart();
}
new ResizeObserver(()=>{if($('flightPanel').open&&history.length)drawChart();}).observe($('flightChart'));
