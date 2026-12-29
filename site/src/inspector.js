import {brushes} from './world.js';
import {materialControls} from './foundry-panel.js';
import {icon} from './icons.js';
import {tiles,bindEditor} from './editor.js';
import {paints,coats} from './art.js';
import {hasModel,examples} from './model.js';
import {chassis} from './sim.js';
import {terrainControls} from './terrain-panel.js';
import {limits} from './project.js';
export function inspector(id,o,change){
  const el=document.getElementById('settings');
  const section=(symbol,name,body)=>'<details open><summary>'+icon(symbol)+name+icon('down')+'</summary>'+body+'</details>';
  const row=(name,content)=>'<label class="field">'+name+content+'</label>';
  const select=(key,label,items,index=false)=>row(label,'<select data-key="'+key+'">'+items.map((name,i)=>{
    const val=index?i:name;
    return '<option value="'+val+'" '+(o[key]===val?'selected':'')+'>'+name+'</option>';
  }).join('')+'</select>');
  const slider=(key,label,[min,max]=limits[key],unit='%')=>'<label class="slider"><span class="field">'+label+
    '<output></output></span><input type="range" aria-label="'+label+'" data-unit="'+unit+'" data-key="'+key+'" min="'+min+'" max="'+max+'" value="'+o[key]+'"></label>';
  const toggle=(key,label)=>row(label,'<input type="checkbox" data-key="'+key+'" '+(o[key]?'checked':'')+'>');
  const palette=(key,label,list)=>'<div class="field">'+label+'<div class="palette">'+list.map((c,i)=>
    '<button data-key="'+key+'" aria-label="'+label+' '+(i+1)+'" aria-pressed="'+(o[key]===i)+'" class="'+(o[key]===i?'selected':'')+'" value="'+i+'" style="--sw:'+c+'"></button>').join('')+'</div></div>';
  const link=(target,title)=>'<a class="wide" href="#'+target+'">'+title+' ↗</a>';
  const gun=select('gun','Model',['Swift S6','F-03 Driver']);
  const lighting=section('sun','Environment',select('time','Lighting',['Daylight','Sunset','Twilight'])+(id==='studio'?'':slider('haze','Haze'))+
    slider('sun','Key light')+slider('fill','Fill light')+
    '<button class="wide" id="lightingLab">'+icon('sun')+'Lighting · 3DL-004…</button>');
  const view=section('monitor','Rendering',
    row('Renderer','<select id="rendererMode"><option>Auto</option><option>Software</option></select>')+
    slider('resolution','Render scale')+
    '<label class="field" hidden>Textures<input type="checkbox" id="softwareTextures"></label>'+
    '<label class="field" hidden>Mip filtering<input type="checkbox" id="softwareMips"></label>'+
    '<label class="field" hidden>Cutout shadows<input type="checkbox" id="softwareCutouts"></label>'+
    toggle('shadow','Shadows')+toggle('wire','Wireframe')+(id==='flag'?toggle('cull','Occlusion culling'):''));
  const kit='<button id="nativeKit" class="wide">Godot game kit…</button>';
  const aim=slider('sens','Look sensitivity')+slider('jump','Jump impulse')+toggle('invert','Invert Y');
  let first='';
  if(id==='road'){
    first=section('car','Vehicle',select('model','Chassis',chassis.map(c=>c.name),true)+palette('paint','Paint',paints))
      +section('gauge','Handling',slider('power','Engine power')+slider('grip','Tyre grip')+slider('mass','Chassis mass')+
        '<button class="wide" id="testTrack">'+icon('gauge')+'Test track…</button>');
  }else if(id==='sky'){
    first=(o.terrain?section('layers','Terrain · 3DL-003',terrainControls(o)):'')+
      section('plane','Kite',slider('speed','Cruise speed')+slider('response','Responsiveness')+slider('thrust','Thrust')+
        (o.terrain?'<p>Steer in either direction. Assisted flight keeps you above the terrain.</p>':
          '<p>Pitch and bank through the orange rings. Hold the brake to slow down for a tight turn.</p>'+link('terrain','Terrain · 3DL-003')));
  }else if(id==='range'){
    first=section('target','Loadout',gun+slider('strafe','Target motion')+'<a class="wide" id="editLoadout" href="#studio">Edit model ↗</a>')+section('mouse','Controls',aim);
  }else if(id==='flag'){
    first=section('flag','Arena',slider('walk','Move speed')+link('editor','Edit level')+kit)+section('mouse','Controls',aim);
  }else if(id==='studio'){
    first=section('cube','Model',select('asset','Source',['Loadout','Kite',...(hasModel()?['Imported GLB']:[])])+
      (o.asset==='Loadout'?gun+palette('coat','Finish',coats)+(o.gun==='Swift S6'?select('sight','Sight',['Blade','Arch'])+select('stock','Stock',['Loop','Fin']):'')+
      link('range','Test in Sector 09'):'')+
      (o.asset==='Imported GLB'?row('File','<select id="modelSlot"></select>')+
        '<div class="modelActions"><button class="wide" id="addModels">Add GLBs…</button>'+
        '<button class="wide" id="removeModel" title="Remove selected model from this project">Remove</button></div>':'')+
      '<button class="wide" id="openGLB">'+(hasModel()?'Replace GLBs…':'Open GLB…')+'</button>'+
      row('Example','<select id="example"><option value="">Try a model…</option>'+
        Object.entries(examples).map(([key,text])=>'<option value="'+key+'">'+text+'</option>').join('')+'</select>')+
      '<p id="dimensions" aria-live="polite"></p><p id="modelInfo"></p>')+
      materialControls()+section('play','Motion',
        '<div id="clipRow">'+row('Clip','<select id="clip"></select>')+
        '<div id="timelineRow"><label class="slider"><span class="field">Time<output id="clipTime"></output></span>'+
        '<input id="timeline" aria-label="Clip time" type="range" min="0" max="1000"></label>'+
        row('Speed','<select id="rate"><option value="0.25">0.25×</option><option value="0.5">0.5×</option>'+
        '<option value="1" selected>1×</option><option value="2">2×</option></select>')+'</div></div>'+
        '<div id="editClip">'+
          '<div class="modelActions"><button class="wide" id="prevTick">−1 tick</button><button class="wide" id="nextTick">+1 tick</button></div>'+
          '<div id="mixRow">'+row('Blend with','<select id="blendClip"></select>')+
          '<label class="slider" id="blendRow"><span class="field">Mix<output id="mixValue"></output></span>'+
          '<input id="clipMix" aria-label="Mix" type="range" min="0" max="100" value="50"></label></div>'+
          '<details id="trim"><summary>Export edited clip '+icon('down')+'</summary>'+
          '<div class="modelActions"><button class="wide" id="clipIn">Set start</button><button class="wide" id="clipOut">Set end</button></div>'+
          '<p id="cutTimes"></p><button class="wide" id="saveClip">Edited GLB</button>'+
          '<p>Scrub to each cut. Saves the mix at playback speed with source materials. Up to 60 s at 30 Hz.</p></details></div>'+
        '<div id="shapeRow">'+row('Shape','<select id="shape"></select>')+
        '<label class="slider"><span class="field">Weight<output id="weightValue"></output></span>'+
        '<input id="weight" aria-label="Morph weight" type="range" min="0" max="100"></label></div>'+
        '<div id="jointRow">'+row('Pin joint','<select id="joint"><option value="-1">None</option></select>')+'</div>'+
        '<details id="reach" hidden><summary>Two-bone reach '+icon('down')+'</summary>'+
        ['X','Y','Z'].map(axis=>'<label class="slider"><span class="field">Offset '+axis+'<output>0%</output></span>'+
          '<input id="reach'+axis+'" aria-label="Offset '+axis+'" type="range" min="-100" max="100" value="0"></label>').join('')+
        '<p id="reachNote"></p><button class="wide" id="clearReach">Reset reach</button></details>'+
        '<button class="wide" id="saveSample">Pose JSON</button>')
        .replace('<details open>','<details open id="motion" hidden>');
  }else if(id==='editor'){
    const tools=items=>'<div class="brushes">'+Object.entries(items).map(([t,[name,col]])=>
      '<button data-tile="'+t+'"><span style="--sw:'+col+'">'+(t.length===1?t:'')+'</span>'+name+'</button>').join('')+'</div>';
    el.innerHTML=section('grid','World editor',
      '<div class="modelActions"><button class="wide" id="undo">Undo</button><button class="wide" id="redo">Redo</button></div>'+
      '<div class="worldViews"><label><input type="checkbox" id="showRoute"> Route</label><label><input type="checkbox" id="collisionOnly"> Collision</label></div>'+
      tools(brushes)+'<p>Moss and slate are walkable. Other props occupy one solid cell.</p><button class="wide" id="fillCell" title="Fill matching floor at the cursor">Fill connected floor</button>'+
      '<select class="wide" aria-label="Scene hierarchy" id="hierarchy"></select>'+
      '<div class="modelActions"><button class="wide" id="moveCell">Move</button><button class="wide" id="removeCell">Remove</button></div>'+
      '<p id="cellInfo"></p><button class="wide primary" id="try">Play in Signal Rush</button>')+
      section('flag','Tile palette',tools(tiles)+'<button class="wide" id="open">Open map…</button>'+kit+
      '<p>Save a project to keep scenery. The Godot kit includes scenery. Level-Edit keeps the playable grid.</p>');
    bindEditor();return;
  }
  el.innerHTML=first+lighting+view+section('gauge','Live measurements','<div id="metrics"></div>').replace('<details open>','<details>');
  document.getElementById('metrics').parentElement.ontoggle=()=>change('metrics');
  el.querySelectorAll('[data-key]').forEach(input=>{
    function display(){
      if(input.type!=='range')return;
      input.style.setProperty('--fill',100*(input.value-input.min)/(input.max-input.min)+'%');
      input.parentNode.querySelector('output').textContent=input.value+input.dataset.unit;
    }
    display();
    input[input.tagName==='BUTTON'?'onclick':'oninput']=()=>{
      const key=input.dataset.key;
      o[key]=input.type==='checkbox'?input.checked:typeof o[key]==='number'?Number(input.value):input.value;
      display();change(key);
    };
  });
}
