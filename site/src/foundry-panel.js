import {finishes} from './finish.js';
import {icon} from './icons.js';

const $=id=>document.getElementById(id);
const field=(name,body)=>'<label class="field">'+name+body+'</label>';
const toggle=(id,name)=>field(name,'<input id="'+id+'" type="checkbox">');
const range=(id,name,min=0,max=100)=>'<label class="slider"><span class="field">'+name+
  '<output></output></span><input id="'+id+'" aria-label="'+name+'" type="range" min="'+min+'" max="'+max+'"></label>';

export function materialControls(){
  return '<details id="foundry" hidden><summary>'+icon('layers')+'Material Foundry'+icon('down')+'</summary>'+
    field('Surface','<select id="finishSlot"></select>')+
    field('Base tint','<input type="color" id="finishTint">')+
    range('finishRough','Roughness')+range('finishMetal','Metallic')+
    field('Texture','<select id="finishKind"><option>Source</option>'+
      finishes.map(name=>'<option>'+name+'</option>').join('')+'</select>')+
    '<div id="finishMaps" hidden><div class="mapStrip"></div>'+
    range('finishDepth','Normal strength',0,200)+range('finishRepeat','Tile repeats',1,16)+
    field('Grain seed','<input id="finishSeed" type="number" min="0" max="65535" required>')+toggle('finishFilter','Smooth filtering')+'</div>'+
    '<p id="finishNote"></p>'+toggle('finishLights','Studio reflections')+toggle('finishOriginal','Show original')+
    '<button id="finishReset" class="wide">Reset surface</button><p id="finishHelp"></p></details>';
}

export function bindFoundry(editor,software,imported,refresh){
  const {slots}=editor;
  if(!slots.length)return;
  $('foundry').hidden=false;
  const select=$('finishSlot'),kind=$('finishKind'),tint=$('finishTint');
  const lights=$('finishLights'),original=$('finishOriginal'),filter=$('finishFilter');
  const controls={roughness:$('finishRough'),metalness:$('finishMetal'),
    strength:$('finishDepth'),repeat:$('finishRepeat')};
  const seed=$('finishSeed');
  const current=()=>slots[select.selectedIndex];
  slots.forEach((s,i)=>select.add(new Option((i+1)+' · '+s.name,i)));
  lights.disabled=software;
  lights.oninput=()=>{editor.reflect(lights.checked);refresh();};
  original.oninput=()=>{editor.show(!original.checked);refresh();};
  $('finishHelp').textContent=(software?'Software shows base colour and filtering only. ':'')+
    'Edits last until the view reloads. Save the displayed finish with Export → '+
    (imported?'Current pose GLB. Original GLB and project files retain the source.':'Model GLB. Project files exclude edits.');
  function values(){
    for(const input of Object.values(controls)){
      input.style.setProperty('--fill',100*(input.value-input.min)/(input.max-input.min)+'%');
      input.parentNode.querySelector('output').textContent=input.value+(input.min==='0'?'%':'');
    }
  }
  function display(){
    const slot=current(),strip=$('finishMaps').querySelector('.mapStrip');
    $('finishMaps').hidden=!slot.maps;
    strip.replaceChildren();
    if(slot.maps)for(const map of slot.maps){
      map.image.title=map.name;
      strip.append(map.image);
    }
    kind.disabled=!slot.uv;
    $('finishNote').textContent=!slot.uv?'Generated maps require opaque geometry with UV0.':
      slot.maps?'Base colour · tangent normal · packed roughness. Maps replace the source channels.':'Source maps retained. Choose a texture to generate new maps.';
    $('finishReset').disabled=!slot.recipe;
    values();
    refresh();
  }
  function selectSlot(){
    const slot=current(),m=slot.parts[0].original,r=slot.recipe;
    tint.value=r?.colour??'#'+m.color.getHexString();
    kind.value=r?.kind??'Source';
    controls.roughness.value=Math.round((r?.roughness??m.roughness)*100);
    controls.metalness.value=Math.round((r?.metalness??m.metalness)*100);
    controls.strength.value=Math.round((r?.strength??1)*100);
    controls.repeat.value=r?.repeat??4;
    seed.value=r?.seed??1983;
    filter.checked=r?.smooth??true;
    display();
  }
  function change(event){
    const slot=current(),m=slot.parts[0].original,r=slot.recipe;
    if(!seed.validity.valid){
      seed.reportValidity();
      selectSlot();
      return;
    }
    const factor=key=>event.target===controls[key]?Number(controls[key].value)/100:r?.[key]??m[key];
    const next={kind:kind.value,colour:event.target===tint?tint.value:r?.colour??null,
      roughness:factor('roughness'),metalness:factor('metalness'),strength:Number(controls.strength.value)/100,
      repeat:Number(controls.repeat.value),seed:Number(seed.value),smooth:filter.checked};
    if(next.kind!=='Source'&&!slot.maps&&slots.filter(s=>s.maps).length>=8){
      kind.value='Source';
      $('finishNote').textContent='Eight generated sets in use. Reset one surface to free a set.';
      return;
    }
    original.checked=false;
    editor.show(true);
    editor.apply(slot,next);
    display();
  }
  for(const el of [kind,tint,filter,...Object.values(controls)])el.oninput=change;
  seed.onchange=change;
  select.onchange=selectSlot;
  $('finishReset').onclick=()=>{editor.reset(current());selectSlot();};
  selectSlot();
}
