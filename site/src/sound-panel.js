import {effects,bank,minimum,initialSound,synthesise,audition,stopPreview,replaceSound} from './audio.js';
import {icon} from './icons.js';

const $=id=>document.getElementById(id);
const fields=['duration','throttle','variation','seed','hz','end'];
const slider=(key,label,min,max,unit='')=>'<label class="slider"><span class="field">'+label+
  '<output></output></span><input type="range" id="fx-'+key+'" data-unit="'+unit+'" min="'+min+'" max="'+max+'"></label>';

function paint({wav,stats}){
  const canvas=$('wave'),c=canvas.getContext('2d'),{width:w,height:h}=canvas;
  const pcm=new DataView(wav.buffer,wav.byteOffset+44);
  c.clearRect(0,0,w,h);c.fillStyle='#32363d';
  for(let x=0;x<w;x+=w/10)c.fillRect(x,0,1,h);
  for(let y=0;y<h;y+=h/4)c.fillRect(0,y,w,1);
  c.fillStyle='#ff884f';
  for(let x=0;x<w;x++){
    let lo=0,hi=0;
    for(let i=Math.floor(x*stats.frames/w);i<Math.floor((x+1)*stats.frames/w);i++){
      for(const ch of [0,2]){
        const s=pcm.getInt16(i*4+ch,true);
        lo=Math.min(lo,s);hi=Math.max(hi,s);
      }
    }
    c.fillRect(x,h/2-hi*h/65536,1,1+(hi-lo)*h/65536);
  }
  $('soundInfo').textContent='48 kHz stereo  ·  '+stats.frames.toLocaleString('en-AU')+' frames  ·  '+
    (stats.silent?'Silent':(20*Math.log10(stats.peak/32768)).toFixed(1)+' dBFS peak');
}
export function setupSoundPanel(download){
  const panel=$('soundPanel');
  const names=Object.keys(effects);
  panel.innerHTML='<button id="exitSound" class="exit" aria-label="Close sound lab">'+icon('x')+'</button>'+
    '<div class="eyebrow">Demolab</div><h2>Sound lab</h2>'+
    '<div class="fx-row"><label>Game effect<select id="effect">'+names.map(n=>'<option value="'+n+'">'+effects[n][0]+'</option>').join('')+'</select></label>'+
    '<label>Synthesiser<select id="patch">'+['engine','wind','machinery','blaster','impact','footstep','rain','thunder','sweep'].map(p=>
      '<option value="'+p+'">'+(p==='sweep'?'Pitch sweep':p[0].toUpperCase()+p.slice(1))+'</option>').join('')+'</select></label></div>'+
    '<canvas id="wave" width="940" height="208" role="img" aria-label="Rendered stereo amplitude over time"></canvas>'+
    '<div id="soundInfo" role="status"></div><div class="fx-grid">'+slider('duration','Duration',20,3000,' ms')+
    slider('throttle','Throttle',0,100,'%')+slider('variation','Variation',0,31)+slider('seed','Seed',1,9999)+
    slider('hz','Start',80,3200,' Hz')+slider('end','End',80,3200,' Hz')+'</div>'+
    '<div class="fx-buttons"><button id="listen">'+icon('play')+' Preview</button><button id="saveWav">WAV</button>'+
    '<button id="saveRecipe">Recipe JSON</button><button id="defaultSound" title="Restore initial controls" aria-label="Restore initial controls">'+icon('reset')+'</button></div>'+
    '<button class="primary wide" id="applySound">Use in game</button>';
  let result,ticket=0,timer;
  const buttons=['listen','saveWav','saveRecipe','applySound'];
  const selected=()=>$('effect').value;
  function update(){
    stopPreview();
    const patch=$('patch').value,tone=patch==='sweep';
    const draft={patch:tone?'impact':patch,tone};
    $('fx-duration').min=minimum(patch);
    for(const key of fields){
      const el=$('fx-'+key),label=el.parentElement;
      label.hidden=key==='throttle'?patch!=='engine':['hz','end'].includes(key)?!tone:tone&&['variation','seed'].includes(key);
      if(key==='duration'&&Number(el.value)<Number(el.min))el.value=el.min;
      draft[key]=Number(el.value);
      el.style.setProperty('--fill',100*(el.value-el.min)/(el.max-el.min)+'%');
      label.querySelector('output').textContent=el.value+el.dataset.unit;
    }
    const version=++ticket;
    clearTimeout(timer);
    for(const id of buttons)$(id).disabled=true;
    timer=setTimeout(async()=>{
      try{
        const data=await synthesise(selected(),draft);
        if(version!==ticket)return;
        result={...data,draft};paint(result);
        for(const id of buttons)$(id).disabled=false;
      }catch(e){if(version===ticket)$('soundInfo').textContent=e.message;}
    },50);
  }
  function set(s){
    $('patch').value=s.tone?'sweep':s.patch;
    for(const key of fields){
      const el=$('fx-'+key);
      if(key==='duration')el.min=minimum(s.patch);
      el.value=s[key];
    }
    update();
  }
  panel.onclose=()=>{stopPreview();clearTimeout(timer);ticket++;};
  $('exitSound').onclick=()=>panel.close();
  $('effect').onchange=()=>set(bank[selected()]);
  $('patch').onchange=update;
  for(const k of fields)$('fx-'+k).oninput=update;
  $('listen').onclick=()=>audition(result.wav).catch(e=>$('soundInfo').textContent=e.message);
  $('saveWav').onclick=()=>download('3DLab-'+selected()+'.wav',result.wav,'audio/wav');
  $('saveRecipe').onclick=()=>download('3DLab-'+selected()+'.json',JSON.stringify(result.recipe,null,2),'application/json');
  $('applySound').onclick=()=>{replaceSound(selected(),result.draft);panel.close();};
  $('defaultSound').onclick=()=>set(initialSound(selected()));
  return scene=>{
    $('effect').value=({road:'drive',sky:'air',range:'shot',studio:'shot'})[scene]||'ping';
    set(bank[selected()]);panel.showModal();
  };
}
