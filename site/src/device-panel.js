import {graphicsPath,TouchTrial} from './devices.js';
import {stereoCheck,stopPreview} from './audio.js';
import {source} from './art.js';

const $=id=>document.getElementById(id);
export const trial=new TouchTrial();

function graphics(gl,scene){
  const preview=$('checkFrame'),ctx=preview.getContext('2d',{willReadFrequently:true});
  ctx.clearRect(0,0,preview.width,preview.height);
  if(!gl||scene==='editor')return {api:'No 3D view',frame:false,path:'unavailable'};
  const canvas=gl.domElement,api=gl.software?'Canvas 2D':'WebGL 2';
  let renderer='3D Lab software';
  if(!gl.software){
    const context=gl.getContext(),ext=context.getExtension('WEBGL_debug_renderer_info');
    renderer=context.getParameter(ext?.UNMASKED_RENDERER_WEBGL??context.RENDERER)||'Undisclosed';
  }
  const path=graphicsPath(api,renderer);
  if(!canvas.width||!canvas.height)return {api,renderer,path,frame:false};
  const w=preview.width,h=Math.max(1,Math.round(w*canvas.height/canvas.width));
  preview.height=h;
  ctx.drawImage(canvas,0,0,w,h);
  const rgba=ctx.getImageData(0,0,w,h).data;
  const pixels=new Set(new Uint32Array(rgba.buffer));
  const frame=canvas.dataset.scene===scene&&pixels.size>8;
  return {api,renderer,path,frame,width:canvas.width,height:canvas.height};
}

export function setupDevices(getScene,pause,play,download){
  const panel=$('devicePanel'),gpu=$('gpuResult'),sound=$('soundResult'),touch=$('touchResult');
  let video,audio=null,scene,ticket=0;
  function requireObservation(select,ok){
    select.options[1].disabled=!ok;
    if(!ok&&select.value==='confirmed')select.value='pending';
  }
  function open(){
    pause();
    const active=getScene();
    scene=active.id;
    const last=video;
    video=graphics(active.gl,scene);
    if(last?.renderer!==video.renderer||last?.api!==video.api)gpu.value='pending';
    const allowed=video.frame&&video.path==='unverified';
    requireObservation(gpu,allowed);
    $('checkFrame').hidden=!video.frame;
    $('gpuPath').textContent=[video.api,video.renderer].filter(Boolean).join(' · ');
    $('gpuHint').textContent=!video.frame?'Open a 3D scene with a visible frame and retry.':
      allowed?'Browser names can be masked. Check the preview and verify acceleration in your browser’s GPU diagnostics.':
      'Software rendering detected. Choose Auto on a GPU-equipped device to test acceleration.';
    const tap=trial.result;
    requireObservation(touch,!!tap);
    $('touchHint').textContent=tap?'Received '+tap.actions.join(' + ')+' in '+tap.scene+' and both released. Confirm only on a physical touchscreen.':
      !active.playable?'Open a playable scene to check touch controls.':
      'Hold ↑ and ← together in the game. Release both to return here. Pause to cancel.';
    $('tryTouch').disabled=!active.playable||!matchMedia('(any-pointer: coarse)').matches;
    if($('tryTouch').disabled&&active.playable)$('touchHint').textContent='No touch controls detected. Run this check on a phone or tablet.';
    panel.showModal();
  }
  $('closeDevices').onclick=()=>panel.close();
  $('viewerDownload').href=source('3DLab-Godot.zip');
  $('tryTouch').onclick=()=>{
    panel.close();
    touch.value='pending';
    $('viewport').scrollIntoView({block:'nearest'});
    trial.begin(scene);
    play();
  };
  const listen=$('testStereo');
  requireObservation(sound,false);
  listen.onclick=async()=>{
    const current=++ticket;
    audio=null;listen.disabled=true;
    sound.value='pending';requireObservation(sound,false);
    $('audioHint').textContent='Playing left, then right…';
    let timer;
    try{
      const playback=await Promise.race([stereoCheck(),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('Check audio permissions and try again.')),6000);
      })]);
      if(current!==ticket||!playback)return;
      audio=playback;
      $('audioHint').textContent='Signal finished at '+audio.sampleRate.toLocaleString('en-AU')+' Hz. Did you hear left, then right?';
      requireObservation(sound,true);
    }catch(e){
      if(current===ticket){stopPreview();$('audioHint').textContent='Playback failed. '+e.message;}
    }finally{clearTimeout(timer);if(current===ticket)listen.disabled=false;}
  };
  panel.onclose=()=>{
    ticket++;
    if(listen.disabled){
      stopPreview();listen.disabled=false;
      $('audioHint').textContent='Playback interrupted. Try again to check both channels.';
    }
  };
  $('saveDevices').onclick=()=>{
    const data={format:'3dlab.devices/1',recordedAt:new Date().toISOString(),scene,
      viewport:[innerWidth,innerHeight],pixelRatio:devicePixelRatio,
      graphics:{...video,operator:gpu.value},
      touch:{maxPoints:navigator.maxTouchPoints,observed:trial.result??null,operator:touch.value},
      audio:{playback:audio,operator:sound.value},
      godotDrop:{operator:$('dropResult').value},notes:$('deviceNotes').value.trim()};
    download('3DLab-device-checks.json',JSON.stringify(data,null,2)+'\n','application/json');
  };
  return open;
}
