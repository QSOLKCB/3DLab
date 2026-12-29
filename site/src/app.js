import {unpackMeshopt} from './interchange.js';
import {bindFoundry} from './foundry-panel.js';
import {scenes,defaults,fresh,advance,dt} from './sim.js';
import {renderer,createView} from './view.js';
import {icon,button} from './icons.js';
import {source} from './art.js';
import {inspector} from './inspector.js';
import {current,cancelEdit,placements,valid,resetMap,draw,minimap,replace} from './editor.js';
import {Clock} from '../vendor/clock.js';
import {runTime} from '../vendor/flag-run.js';
import {clamp} from '../vendor/modules/math/index.js';
import {cue,unlock,mix,engine,replaceSound} from './audio.js';

import {bindMotion} from './motion-panel.js';
import {modelName,openModels,exampleFile,models,selectedModel,selectModel,removeModel} from './model.js';
import {setupDevices,trial} from './device-panel.js';
import {setupSoundPanel} from './sound-panel.js';
import {opts,project,readProject} from './project.js';
import {maxJSON,unpackProject} from './portable.js';
import {record,maxTicks} from './test-track.js';
import {survey,flyTo,interval} from './survey.js';
import {validSeed} from './terrain.js';
import {bindTerrain,flightUI,terrainReadout,saveSurvey} from './terrain-panel.js';
import {setupLighting} from './lighting-panel.js';
import {setupTrack} from './track-panel.js';
import {kitPanel} from './kit-panel.js';
import {portablePanel} from './portable-panel.js';

let screen=document.getElementById('screen'),forceSoftware=false,importId=0;
const softwareOptions={softwareTextures:true,softwareCutouts:true,softwareMips:false};
const $=id=>document.getElementById(id),vp=$('viewport'),clock=new Clock();
const keys=new Set(),touchKeys=new Map(),config={};
const hints={
  road:[['W S','Throttle / brake'],['A D','Steer'],['Space','Drift'],['R','Restart']],
  sky:[['W S','Climb / dive'],['A D','Bank'],['Space','Brake'],['R','Restart']],
  range:[['WASD','Move'],['Mouse','Aim'],['L / R','Fire / focus'],['R','Reload'],['Space','Jump']],
  flag:[['WASD','Move'],['Mouse','Look'],['Shift','Sprint'],['Space','Jump']],
  editor:[['Drag','Paint'],['Right click','Erase'],['Arrows','Move cursor'],['Enter','Paint cell']],
  studio:[['Drag','Orbit'],['Scroll','Zoom'],['C','Change view']]
};
for(const el of document.querySelectorAll('[data-i]'))el.outerHTML=icon(el.dataset.i);
$('chooser').innerHTML=Object.entries(scenes).map(([key,v],i)=>
  '<a class="card" href="#'+key+'"><img src="'+source(key+'.webp')+'" alt=""><span class="number">0'+(i+1)+'</span><strong>'+icon(v.icon)+v.name+'</strong></a>').join('');
let suppressTrigger=false;
let gl,view,id,o,state,epoch=0,playing=false,audio=true,dirty=true,drag,mouseFire=false,ads=false,lastId='road';
const fp=()=>id==='range'||id==='flag';
const pressed=key=>keys.has(key)||[...touchKeys.values()].includes(key);
function resetInput(){
  keys.clear();touchKeys.clear();trial.cancel();drag=null;mouseFire=ads=suppressTrigger=false;
}
function controls(){
  let pad;
  try{pad=[...(navigator.getGamepads?.()||[])].find(x=>x?.connected);}catch{}
  const btn=i=>!!pad?.buttons[i]?.pressed;
  const axis=i=>Math.abs(pad?.axes[i])>.15?pad.axes[i]:0;
  const horizontal=Number(pressed('KeyD')||pressed('ArrowRight'))-Number(pressed('KeyA')||pressed('ArrowLeft'));
  const vertical=Number(pressed('KeyW')||pressed('ArrowUp'))-Number(pressed('KeyS')||pressed('ArrowDown'));
  if(fp())look((axis(2)+Number(pressed('KeyL'))-Number(pressed('KeyJ')))*8,
    (axis(3)+Number(pressed('KeyK'))-Number(pressed('KeyI')))*8);
  return {side:horizontal||axis(0),forward:vertical||-axis(1),fire:mouseFire||pressed('Fire')||pressed('KeyF')||btn(7),
    ads:ads||pressed('ADS')||btn(6),jump:pressed('Space')||btn(0),reload:pressed('KeyR')||btn(2),
    brake:(fp()?pressed('ShiftLeft'):pressed('Space'))||btn(1)};
}
function notify(text,timeout=3200){
  const p=$('error');p.textContent=text;p.hidden=false;
  clearTimeout(notify.timer);if(timeout)notify.timer=setTimeout(()=>p.hidden=true,timeout);
}
let lastDrive,surveyRun;
function stepScene(k,sound){
  if(id==='road'&&!state.done&&state.tick<maxTicks){
    if(!state.tick)lastDrive={trace:[],setup:{power:o.power,grip:o.grip,mass:o.mass}};
    record(lastDrive.trace,k);
  }
  advance(state,k,o,sound);
}
function sceneUI(){
  const edit=id==='editor',studio=id==='studio',s=scenes[id];
  $('editor').hidden=!edit;screen.hidden=edit;document.querySelector('.overlay').hidden=edit;
  const flying=o.terrain&&(surveyRun||state.tick>0);
  $('intro').hidden=playing||!!state.done||!!flying;
  $('title').textContent=studio?modelName(o):o.terrain?'Terrain':s?.name;
  $('title').title=$('title').textContent;
  $('type').textContent=studio?'Model studio':o.terrain?'3DL-003 · Cloudbreak':s?.genre;
  $('tools').innerHTML=(!edit&&!fp()?button('camera','Change camera (C)','camera'):'')+
    button('fullscreen','Toggle fullscreen','full');
  if($('camera'))$('camera').onclick=()=>{view?.cycle();dirty=true;};
  $('fullscreen').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await vp.requestFullscreen();}
    catch{notify('Fullscreen unavailable in this browser.');}
  };
  const play=playing?'Pause':state.done?'Retry':state.tick?'Resume':'Play';
  $('transport').innerHTML=studio?button('spin',view?.motion?.active?'Play or pause clip':'Toggle turntable',
    playing?'pause':'play',playing?'Pause':view?.motion?.active?'Play clip':'Spin','primary'):
    button('restart','Restart scene','reset')+button('play',play,playing?'pause':'play',play,'primary')+
    button('step','Step one tick','step');
  if(studio)$('spin').onclick=toggle;
  else{
    $('play').onclick=toggle;$('restart').onclick=restart;
    $('step').onclick=()=>{
      if(playing)pause();
      if(!state.done){stepScene(controls());sceneUI();dirty=true;}
    };
  }
  if(o.terrain){
    if($('runSurvey'))flightUI(!!surveyRun);
    $('camera').disabled=!!surveyRun;
    if(surveyRun){
      $('transport').innerHTML=button('play','Stop survey','pause','Stop survey','primary');
      $('play').onclick=pause;
    }
  }
  $('hints').innerHTML=hints[id].map(([key,action])=>'<span><kbd>'+key+'</kbd>'+action+'</span>').join('')+
    (s?'<span><kbd>Esc</kbd> Pause</span>':'');
  $('goal').textContent=o.terrain?'Explore the valley or run a survey to compare tile borders and draw calls.':s?.goal||'Make a change, then try it in a playable scene.';
  $('reticle').hidden=id!=='range'||!!state.done;
  $('map').hidden=id!=='flag';
  vp.classList.toggle('playing',playing);vp.classList.toggle('turntable',studio);
  $('meters').hidden=studio||(!playing&&!flying);
  $('result').hidden=!state.done;
  if(state.done){
    const details=id==='flag'?'Best '+runTime(state.run.best):state.score+' / '+(id==='range'?6:10);
    $('result').innerHTML='<h2>'+state.done+'</h2><p>'+details+' · '+runTime(state.tick/2)+'</p>';
  }
  touchControls();
}
function touchControls(){
  const move=[['KeyA','←'],['KeyD','→'],['KeyW','↑'],['KeyS','↓']];
  const right=id==='range'?[['Fire','Fire'],['ADS','Aim'],['KeyR','R'],['Space','Jump']]:
    id==='flag'?[['ShiftLeft','Run'],['Space','Jump']]:[['KeyW','↑'],['KeyS','↓'],['Space','Brake']];
  $('touch').innerHTML=(id==='studio'?'':[fp()?move:move.slice(0,2),right].map(group=>
    '<div>'+group.map(([key,label])=>'<button data-key="'+key+'">'+label+'</button>').join('')+'</div>').join(''));
  for(const b of $('touch').querySelectorAll('button')){
    b.onpointerdown=e=>{
      e.preventDefault();b.setPointerCapture(e.pointerId);
      touchKeys.set(e.pointerId,b.dataset.key);b.classList.add('held');
      trial.down(e,b.dataset.key);
    };
    b.onlostpointercapture=b.onpointercancel=b.onpointerup=e=>{
      touchKeys.delete(e.pointerId);
      if(![...touchKeys.values()].includes(b.dataset.key))b.classList.remove('held');
      if(trial.up(e))showDevices();
    };
    b.oncontextmenu=e=>e.preventDefault();
  }
}
function hud(){
  const meter=$('metrics');
  if(meter?.parentElement.open){
    const values=[['Renderer',gl.software?'Software':'WebGL 2'],['Triangles',gl.info.render.triangles.toLocaleString('en-AU')],['Draw calls',gl.info.render.calls]];
    if(gl.software)values.push(['CPU render',gl.info.render.ms.toFixed(1)+' ms'],['Buffer',screen.width+' × '+screen.height]);
    if(id!=='studio')values.push(['Simulation tick',state.tick],['Elapsed',(state.tick*dt).toFixed(2)+' s']);
    if(id==='road')values.push(['Grip used',Math.round(state.grip*100)+'%'],['Lateral speed',state.vx.toFixed(2)+' m/s']);
    if(id==='sky')values.push(['Airspeed',Math.hypot(...state.plane.velocity).toFixed(2)+' m/s']);
    if(view.terrain){
      const m=view.terrain.metrics;
      values.push(['Window update',m.replacementMs.toFixed(2)+' ms'],['Tiles before sphere test',m.visibleTiles],
        ['Canopy culled',m.groundOnly],['Max normal error',view.terrain.stats.maxNormal]);
    }
    if(fp())values.push(['Position',state.x.toFixed(1)+' / '+state.z.toFixed(1)+' m']);
    meter.innerHTML=values.map(([k,v])=>'<span class="field">'+k+'<output>'+v+'</output></span>').join('');
  }
  let stats=[];
  if(id==='road')stats=[Math.round(state.speed*3.6)+' km/h',Math.floor(state.s)+' m',state.score+' / 10 gates'];
  if(o.terrain){
    const info=view.terrain.stats;
    terrainReadout(info,gl.info.render.calls,surveyRun,view.terrain.grids);
    stats=[Math.floor(state.s).toLocaleString('en-AU')+' m',gl.info.render.calls+' calls',
      info.mismatches?info.mismatches+' faults':info.edges+' borders matched'];
  }else if(id==='sky')stats=[Math.round(state.plane.position[1])+' m altitude',state.score+' / 10 rings'];
  if(id==='range')stats=[state.score+' / 6 hits',state.reload?'Reloading':state.mag+' / 8'];
  if(id==='flag'){
    const need=state.world.need;
    stats=[state.taken?'Return to spawn':state.mask===need?'Take the flag':'Find '+['a','b'].filter((t,i)=>need&~state.mask&(1<<i)).join(' + ').toUpperCase(),runTime(state.tick/2)];
    minimap($('map'),state);
  }
  const html=stats.map(t=>'<span>'+t+'</span>').join('');
  if($('meters').innerHTML!==html)$('meters').innerHTML=html;
  $('reticle').classList.toggle('hit',state.hit>0);
  $('flash').textContent=state.fade?state.flash:'';
}
function runSurvey(metres){
  if(surveyRun){pause();return;}
  if(!view?.terrain)return;
  restart();view.resetCamera();
  const {haze,time,sun,fill,resolution,wire,shadow}=o;
  surveyRun=survey(o.seed,metres,gl.software?'Software':'WebGL 2',
    {detail:o.detail||'reference',haze,time,sun,fill,resolution,wire,shadow,aspect:screen.clientWidth/screen.clientHeight});
  sceneUI();
}
function pause(){
  surveyRun=null;
  playing=false;resetInput();mix(false);clock.reset();
  if(document.pointerLockElement)document.exitPointerLock();
  if(id)sceneUI();dirty=true;
}
function restart(){
  state=fresh(id,current(),{terrain:o.terrain});pause();
}
function lock(){
  if(document.pointerLockElement||matchMedia('(pointer:coarse)').matches)return;
  try{screen.requestPointerLock()?.catch(()=>{});}catch{}
}
function toggle(event){
  if(!view||id==='editor')return;
  if(surveyRun){pause();return;}
  if(playing){if(trial.armed)showDevices();else pause();return;}
  if(state.done)state=fresh(id,current(),{terrain:o.terrain});
  playing=true;clock.reset();screen.focus({preventScroll:true});sceneUI();
  if(fp()&&event?.pointerType!=='touch'&&!trial.armed)lock();
  unlock(audio);mix(audio,id);
}
function replaceCanvas(){
  const previous=screen;
  screen=previous.cloneNode(false);
  delete screen.dataset.renderer;
  previous.replaceWith(screen);
  bindCanvas();
}
function changeRenderer(software){
  forceSoftware=software;
  const old=gl;
  gl=null;
  replaceCanvas();
  load(false);
  if(old&&!old.software){
    const context=old.getContext();
    old.dispose();
    if(!context.isContextLost())old.forceContextLoss();
  }
}
function settings(){
  inspector(id,o,key=>{
    if(surveyRun&&key!=='metrics')pause();
    if(key==='asset'){load(false);return;}
    if(['gun','coat','sight','stock','model','paint'].includes(key)){
      if(id==='studio'||id==='range'){
        const other=id==='studio'?'range':'studio';
        config[other]??=opts(other);config[other][key]=o[key];
        if(other==='studio')config.studio.asset='Loadout';
      }
      load(false);
    }else{if(key!=='metrics')view?.effects();dirty=true;}
  });
  if(o.terrain)bindTerrain(o,seed=>{o.seed=seed;restart();},runSurvey,download,pause,()=>state.plane.position);
  if($('lightingLab'))$('lightingLab').onclick=openLighting;
  if($('testTrack'))$('testTrack').onclick=openTrack;
  if($('nativeKit'))$('nativeKit').onclick=openKit;
  if($('editLoadout'))$('editLoadout').onclick=()=>{if(config.studio)config.studio.asset='Loadout';};
  if($('openGLB'))$('openGLB').onclick=()=>$('importGLB').click();
  if($('modelSlot')){
    const files=$('modelSlot');
    models().forEach((m,i)=>files.add(new Option((i+1)+' · '+m.name,i)));
    files.value=String(selectedModel());
    files.onchange=()=>{selectModel(Number(files.value));load(false);};
    $('addModels').onclick=()=>$('appendGLB').click();
    $('removeModel').onclick=()=>{
      removeModel();
      if(!models().length)o.asset='Loadout';
      load(false);
    };
  }
  if($('example'))$('example').onchange=e=>{if(e.target.value)openGLBs([exampleFile(e.target.value)],true);};
  if($('rendererMode')){
    $('rendererMode').value=forceSoftware?'Software':'Auto';
    $('rendererMode').onchange=e=>changeRenderer(e.target.value==='Software');
  }
}
async function load(newScene=true){
  if($('flightPanel').open)$('flightPanel').close();
  if($('lightingPanel').open)$('lightingPanel').close();
  if($('trackPanel').open)$('trackPanel').close();
  if($('devicePanel').open)$('devicePanel').close();
  const token=++epoch;
  cancelEdit();
  importId++;
  delete screen.dataset.scene;
  if(id)pause();
  view?.dispose();view=null;
  const key=location.hash.slice(1);
  id=key==='terrain'?'sky':Object.hasOwn(scenes,key)||['studio','editor'].includes(key)?key:'road';
  if(id==='flag'&&!valid()){location.hash='editor';notify('Fix the map before playing.');return;}
  if(scenes[id])lastId=key==='terrain'?'terrain':id;
  $('scenesLink').href='#'+lastId;
  for(const el of document.querySelectorAll('nav a,.card')){
    const active=el.hash==='#'+id||el.hash==='#terrain'&&key==='terrain';el.classList.toggle('active',active);
    if(active)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');
  }
  o=config[id]??=opts(id);
  if(id==='sky')o.terrain=key==='terrain';
  if(newScene)state=fresh(id,current(),{terrain:o.terrain});
  $('error').hidden=true;
  sceneUI();settings();dirty=true;
  if(id==='editor')return;
  try{
    if(!gl){
      try{gl=renderer(screen,forceSoftware);}
      catch(e){
        if(forceSoftware)throw e;
        replaceCanvas();
        gl=renderer(screen,true);
      }
    }
    if(gl.software){
      for(const [name,target,key] of [['softwareTextures',gl,'textures'],
        ['softwareCutouts',gl.shadowMap,'cutouts'],['softwareMips',gl,'mipFilter']]){
        const input=$(name);
        input.parentElement.hidden=false;
        input.checked=target[key]=softwareOptions[name];
        input.onchange=()=>{softwareOptions[name]=target[key]=input.checked;dirty=true;};
      }
    }
    const next=await createView(gl,id,state,o,placements());
    if(token!==epoch){next.dispose();view?.effects();return;}
    view=next;dirty=true;
    if(view.terrain){
      const mode=$('heightMode');
      mode.disabled=false;
      mode.onchange=()=>{
        if(surveyRun||next!==view)return;
        pause();
        view.terrain.selectGenerator(mode.value==='wasm');
      };
    }
    if(view.materials)bindFoundry(view.materials,gl.software,!!view.motion,()=>{dirty=true;});
    if(view.motion){
      view.sync=bindMotion(view.motion,pause,()=>{dirty=true;},download,notify);
      sceneUI();
    }
    if($('dimensions'))$('dimensions').textContent='X × Y × Z   ·   '+view.dimensions;
  }catch(e){console.error(e);notify('Scene unavailable. '+e.message,0);}
}
$('defaults').onclick=()=>{
  if(id==='editor'){resetMap();return;}
  config[id]=opts(id);
  if(o.terrain){load();return;}
  if(id==='studio'||id==='range'){
    const other=id==='studio'?'range':'studio';
    for(const k of ['gun','coat','stock','sight'])if(config[other])config[other][k]=defaults[k];
  }
  load(false);
};
$('audio').onclick=()=>{
  audio=!audio;unlock(audio);mix(audio&&playing,id);
  $('audio').title=audio?'Mute sound':'Enable sound';$('audio').setAttribute('aria-label',$('audio').title);
  $('audio').innerHTML=icon(audio?'volume':'mute');
};
const showLighting=setupLighting(download);
function openLighting(){
  menu(false);
  if(playing||surveyRun)pause();
  showLighting();
}
const showTrack=setupTrack(download);
function openTrack(){
  menu(false);
  if(playing)pause();
  showTrack(lastDrive);
}
const showDevices=setupDevices(()=>({gl,id,playable:!!view&&!!scenes[id]}),pause,toggle,download);
const showSound=setupSoundPanel(download);
$('sound').onclick=()=>{menu(false);pause();showSound(id);};
$('help').onclick=()=>{pause();$('guide').showModal();};
$('close').onclick=()=>$('guide').close();
function menu(open){
  $('menu').hidden=!open;$('export').setAttribute('aria-expanded',String(open));
}
function download(name,bytes,mime){
  const link=document.createElement('a');link.download=name;
  link.href=URL.createObjectURL(new Blob([bytes],{type:mime}));link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
async function openGLBs(files,append=false){
  if(!files.length)return;
  const request=++importId;
  pause();menu(false);
  try{
    const inputs=await Promise.all(files);
    if(request!==importId||!await openModels(inputs,0,append,()=>request===importId))return;
    config.studio??=opts('studio');
    config.studio.asset='Imported GLB';
    if(id==='studio')load(false);else location.hash='studio';
  }catch(e){if(request===importId)notify('Import failed · '+e.message,6000);}
}
for(const input of [$('importGLB'),$('appendGLB')]){
  input.onchange=()=>{openGLBs([...input.files],input.id==='appendGLB');input.value='';};
}
async function openProject(file){
  if(!file)return;
  const request=++importId;
  pause();menu(false);
  try{
    let data,assets=[],selected=null;
    if(/\.zip$/i.test(file.name)){
      const bundle=await unpackProject(file);
      data=bundle.project;assets=bundle.models;selected=bundle.selected;
    }else{
      if(file.size>maxJSON)throw Error('Project exceeds 256 KiB.');
      data=readProject(JSON.parse(await file.text()));
    }
    if(request!==importId||!await openModels(assets,selected,false,()=>request===importId))return;
    replace(data.map,data.world);
    Object.assign(config,data.config);
    for(const [key,value] of Object.entries(data.sounds))replaceSound(key,value);
    const target=data.scene==='sky'&&data.config.sky.terrain?'terrain':data.scene;
    if(location.hash==='#'+target||(!location.hash&&target==='road'))load();else location.hash=target;
  }catch(e){if(request===importId)notify('Import failed · '+e.message,6000);}
}
$('importProject').onchange=e=>{openProject(e.target.files[0]);e.target.value='';};
vp.ondragover=e=>e.preventDefault();
vp.ondrop=e=>{
  e.preventDefault();
  const files=[...e.dataTransfer.files];
  if(files.length===1&&/\.(json|zip)$/i.test(files[0].name))openProject(files[0]);
  else openGLBs(files);
};
function openKit(){
  menu(false);
  if(playing)pause();
  try{kitPanel(current(),config.flag,download,placements());}
  catch(e){notify('Game kit needs a playable map · '+e.message,5500);}
}
$('export').onclick=()=>{
  if(!$('menu').hidden){menu(false);return;}
  if(playing)pause();
  const edit=id==='editor';
  $('menu').innerHTML=(edit?'':button('glb','Export GLB','cube',view?.motion?'Original GLB':id==='studio'?'Model GLB':'Scene GLB')+
    (view?.motion?button('pose','Export current pose GLB','layers','Current pose GLB'):'')+
    button('png','Export PNG','camera','Viewport PNG'))+button('json','Export map','grid','Level-Edit JSON');
  const entry=id==='studio'&&view?.motion?models()[selectedModel()]:null;
  if(entry?.info.meshopt&&!entry.info.draco){
    $('menu').insertAdjacentHTML('beforeend',button('unpackGLB','Expand original Meshopt GLB','cube','Uncompressed GLB'));
    $('unpackGLB').onclick=async()=>{
      menu(false);
      try{download('3DLab-unpacked.glb',await unpackMeshopt(entry.bytes),'model/gltf-binary');}
      catch(e){notify('Expansion failed · '+e.message);}
    };
  }
  $('menu').insertAdjacentHTML('beforeend','<hr>'+
    button('portable','Save portable project ZIP','cube','Portable project…')+
    button('projectJSON','Save project JSON','save','Save project JSON')+
    button('openProject','Open project ZIP or JSON','layers','Open project…')+'<hr>'+
    button('gameKit','Export playable Signal Rush project','flag','Godot game kit…')+
    button('devices','Device checks','monitor','Device checks…')+
    '<a id="blender" download="Kite.blend">'+icon('plane')+'Blender source</a>'+
    '<a id="godot" download="3DLab-Godot.zip">'+icon('cube')+'Godot viewer ZIP</a>');
  for(const name of ['blender','godot']){
    const link=$(name);
    link.href=source(link.download);
    link.onclick=()=>menu(false);
  }
  $('gameKit').onclick=openKit;
  $('devices').onclick=()=>{menu(false);showDevices();};
  $('openProject').onclick=()=>{menu(false);$('importProject').click();};
  $('portable').onclick=()=>{
    menu(false);
    try{
      view?.motion?.remember();
      portablePanel(project(id,current(),config,placements()),models(),selectedModel(),
        config.studio?.asset==='Imported GLB',download);
    }catch(e){notify('Project needs a playable map · '+e.message);}
  };
  $('projectJSON').onclick=()=>{
    menu(false);
    try{
      download('3DLab-project.json',JSON.stringify(project(id,current(),config,placements()),null,2),'application/json');
      if(models().length)notify('JSON excludes GLBs. Choose Portable project to include them.');
    }catch(e){notify('Project needs a playable map · '+e.message);}
  };
  if(!edit){
    $('glb').disabled=$('png').disabled=!view;
    const saveModel=async pose=>{
      if(!view)return;
      const name=pose?'pose':id;menu(false);
      try{download('3DLab-'+name+'.glb',await view.export(pose),'model/gltf-binary');}
      catch(e){notify('Export failed · '+e.message);}
    };
    $('glb').onclick=()=>saveModel(false);
    if($('pose'))$('pose').onclick=()=>saveModel(true);
    $('png').onclick=()=>{
      if(!view)return;
      view.render(state,false);
      const name=id;
      screen.toBlob(blob=>{
        if(blob)download('3DLab-'+name+'.png',blob,'image/png');
        else notify('PNG export failed. Try a lower render scale.');
      });
      menu(false);
    };
  }
  $('json').onclick=()=>{menu(false);download('Signal-Rush.json',JSON.stringify(current(),null,2),'application/json');};
  menu(true);
};
document.addEventListener('click',e=>{if(!e.target.closest('.actions'))menu(false);});
function look(dx,dy){
  const sensitivity=.00245*o.sens/100*(state.ads?.56:1);
  state.yaw-=dx*sensitivity;
  state.pitch=clamp(state.pitch-dy*sensitivity*(o.invert?-1:1),-1.37,1.37);dirty=true;
}
function bindCanvas(){
  screen.addEventListener('webglcontextlost',e=>{
    if(e.target!==screen)return;
    e.preventDefault();
    changeRenderer(true);
    notify('WebGL context lost. Switched to software. Select Auto to retry.',6000);
  });
  screen.oncontextmenu=e=>e.preventDefault();
  screen.onpointerdown=e=>{
    if(!view)return;
    if(fp()&&playing&&e.pointerType==='mouse'&&document.pointerLockElement!==screen){suppressTrigger=true;lock();}
    if(surveyRun||drag&&drag.id!==e.pointerId)return;
    drag={x:e.clientX,y:e.clientY,id:e.pointerId};
    if(!document.pointerLockElement)screen.setPointerCapture(e.pointerId);
  };
  screen.onpointermove=e=>{
    if(document.pointerLockElement||!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
    if(fp())look(dx,dy);else{view?.drag(dx,dy);dirty=true;}
  };
  screen.onpointerup=screen.onpointercancel=screen.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null;};
  screen.onmousedown=e=>{
    if(suppressTrigger||!playing||document.pointerLockElement!==screen||id!=='range')return;
    if(e.button===0)mouseFire=true;
    if(e.button===2)ads=true;
  };
  screen.onwheel=e=>{if(!surveyRun&&!fp()){e.preventDefault();view?.zoom(e.deltaY);dirty=true;}};
}
bindCanvas();
document.addEventListener('pointerlockchange',()=>{if(fp()&&playing&&!document.pointerLockElement)pause();});
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===screen&&playing)look(e.movementX,e.movementY);});
window.onmouseup=e=>{suppressTrigger=false;if(e.button===0)mouseFire=false;if(e.button===2)ads=false;};
window.onkeydown=e=>{
  if(document.querySelector('dialog[open]'))return;
  if(e.code==='Escape'){menu(false);if(playing||surveyRun)pause();return;}
  if(e.target.type==='number'||id==='editor'||e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.target.closest('input,select,button,a')&&['Space','Enter','ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.code))return;
  if(!e.repeat){
    if(e.code==='KeyP'||e.code==='Enter'){toggle();return;}
    if(e.code==='KeyC')$('camera')?.click();
    if(e.code==='KeyR'&&id!=='range'){restart();return;}
  }
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
  keys.add(e.code);
};
window.onkeyup=e=>keys.delete(e.code);
window.onblur=()=>{if(playing)pause();else resetInput();};
window.onhashchange=()=>{menu(false);load();};
new ResizeObserver(()=>{dirty=true;if(id==='editor')draw();}).observe(vp);
const query=new URLSearchParams(location.search);
if(location.hash==='#terrain'&&query.get('seed')&&validSeed(Number(query.get('seed')))){
  config.sky={...opts('sky'),seed:Number(query.get('seed'))};
}
let autoCheck=query.get('devices')==='1',autoTrack=query.get('track')==='1',autoLighting=query.get('lighting')==='1';
function frame(ms){
  requestAnimationFrame(frame);
  if(view&&(playing||dirty||surveyRun)){
    if(!gl.software&&gl.getContext().isContextLost())return;
    if(playing){
      const k=controls();
      clock.frame(ms,()=>{
        if(trial.armed)trial.sample();
        if(view.motion?.active)view.motion.tick(dt);
        else if(id==='studio')view.drag(-1,0);
        else stepScene(k,cue);
      });
      engine(state.speed);
      if(state.done)pause();
    }
    if(surveyRun){
      if(!screen.clientWidth||!screen.clientHeight)return;
      flyTo(state,o.seed,surveyRun.report.samples.length*interval);
    }
    view.render(state,playing||!!surveyRun);view.sync?.();hud();dirty=false;
    if(surveyRun){
      const report=surveyRun.add(state,view.terrain.stats,gl.info.render,screen);
      if(report&&(view.terrain.grids.wasm||view.terrain.grids.failed))
        report.heightGrids={...view.terrain.grids};
      if(report){
        surveyRun=null;
        saveSurvey(report);
        sceneUI();
      }
    }
    if(screen.dataset.scene!==id)screen.dataset.scene=id;
    if(autoCheck||autoTrack||autoLighting){
      const open=autoCheck?showDevices:autoTrack?openTrack:openLighting;
      autoCheck=autoTrack=autoLighting=false;
      if(!document.querySelector('dialog[open]'))open();
    }
  }
}
load();requestAnimationFrame(frame);
