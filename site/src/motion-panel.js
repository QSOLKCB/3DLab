import {reach} from './reach.js';
import {HZ} from '../vendor/clock.js';
const $=id=>document.getElementById(id);
function setRange(el,value){
  el.value=value;
  el.style.setProperty('--fill',100*el.value/el.max+'%');
}
export function bindMotion(motion,pause,refresh,download,notify){
  const {info,clips,targets}=motion;
  const shapes=targets.map(group=>group[0]);
  const tags=[info.triangles.toLocaleString('en-AU')+' triangles'];
  if(info.draco)tags.push('Draco');
  if(info.meshopt)tags.push('Meshopt');
  if(info.skins)tags.push(info.skins===1?'1 skin':info.skins+' skins');
  if(shapes.length)tags.push(shapes.length===1?'1 morph':shapes.length+' morphs');
  $('modelInfo').textContent=tags.join(' · ');
  if(!clips.length&&!shapes.length&&!motion.bones.length)return;
  $('motion').hidden=false;
  const select=$('clip'),time=$('timeline'),shape=$('shape'),amount=$('weight');
  $('clipRow').hidden=!clips.length;
  $('shapeRow').hidden=!shapes.length;
  clips.forEach((clip,i)=>select.add(new Option(clip.name||'Clip '+(i+1),i)));
  select.add(new Option('Turntable',-1));
  select.value=String(motion.clip);
  $('rate').value=String(motion.rate);
  shapes.forEach((s,i)=>shape.add(new Option(s.label,i)));
  const other=$('blendClip'),mix=$('clipMix'),joint=$('joint');
  let start=0,end=motion.duration;
  function choices(){
    other.replaceChildren(new Option('None',-1));
    clips.forEach((clip,i)=>{
      if(i!==motion.clip)other.add(new Option(clip.name||'Clip '+(i+1),i));
    });
    other.value=String(motion.blend?.clip??-1);
    setRange(mix,100*(motion.blend?.weight??.5));
    start=0;end=motion.duration;
  }
  choices();
  $('jointRow').hidden=!motion.bones.length;
  motion.bones.forEach((b,i)=>joint.add(new Option(b.name||'Joint '+(i+1),i)));
  const axes=['X','Y','Z'].map(axis=>$('reach'+axis));
  function resetReach(){
    motion.clearReach();
    for(const input of axes){
      input.value=0;
      input.style.setProperty('--fill','50%');
      input.parentNode.querySelector('output').textContent='0%';
    }
    $('reachNote').textContent='Offset by a percentage of both links combined. Save with Current pose GLB. Seeking clears the adjustment.';
  }
  joint.onchange=()=>{
    resetReach();
    motion.pin=motion.bones[joint.value];
    $('reach').hidden=!motion.pin?.parent?.isBone||!motion.pin.parent.parent?.isBone;
    refresh();
  };
  for(const input of axes)input.oninput=()=>{
    pause();
    input.style.setProperty('--fill',(50+input.value/2)+'%');
    input.parentNode.querySelector('output').textContent=input.value+'%';
    motion.clearReach();
    motion.adjustment=reach(motion.pin,axes.map(axis=>Number(axis.value)/100));
    $('reachNote').textContent=!motion.adjustment?'Choose two nonzero links with uniform positive scale.':
      (motion.adjustment.limited?'Clamped to reach. ':'')+'Save with Current pose GLB. Seeking clears the adjustment.';
    refresh();
  };
  $('clearReach').onclick=()=>{resetReach();refresh();};
  $('mixRow').hidden=clips.length<2;
  other.onchange=mix.oninput=()=>{
    pause();motion.mix(Number(other.value),Number(mix.value)/100);sync();refresh();
  };
  function step(sign){
    pause();motion.seek(motion.time+sign/HZ);sync();refresh();
  }
  $('prevTick').onclick=()=>step(-1);
  $('nextTick').onclick=()=>step(1);
  $('clipIn').onclick=()=>{pause();start=motion.time;sync();};
  $('clipOut').onclick=()=>{pause();end=motion.time;sync();};
  $('saveClip').onclick=()=>{
    pause();
    try{download('Studio-edit.glb',motion.exportClip(start,end),'model/gltf-binary');}
    catch(e){notify('Clip export failed · '+e.message);}
  };
  $('saveSample').onclick=()=>{
    pause();download('Pose.json',JSON.stringify(motion.sample(),null,2),'application/json');
  };
  function sync(){
    if(!motion.adjustment&&axes.some(input=>Number(input.value)!==0))resetReach();
    $('editClip').hidden=!motion.active;
    $('blendRow').hidden=!motion.blend;
    $('mixValue').textContent=mix.value+'%';
    const seconds=(end-start)/motion.rate;
    $('saveClip').disabled=seconds<=0||seconds>60;
    $('cutTimes').textContent=start.toFixed(3)+' – '+end.toFixed(3)+' s · '+
      (seconds>0?seconds.toFixed(3)+' s output':'Choose a later end');
    $('timelineRow').hidden=!motion.active;
    if(motion.active){
      setRange(time,motion.duration?1000*motion.time/motion.duration:0);
      $('clipTime').textContent=motion.time.toFixed(2)+' / '+motion.duration.toFixed(2)+' s';
    }
    if(shapes.length){
      const s=shapes[shape.value],v=s.mesh.morphTargetInfluences[s.i];
      setRange(amount,v*100);
      $('weightValue').textContent=Math.round(100*v)+'%';
    }
  }
  select.onchange=()=>{
    motion.select(Number(select.value));choices();
    pause();sync();refresh();
  };
  $('rate').onchange=e=>{motion.rate=Number(e.target.value);sync();};
  time.oninput=()=>{pause();motion.seek(time.value*motion.duration/1000);sync();refresh();};
  shape.onchange=sync;
  amount.oninput=()=>{
    pause();
    for(const s of targets[shape.value])s.mesh.morphTargetInfluences[s.i]=Number(amount.value)/100;
    sync();refresh();
  };
  sync();
  return sync;
}
