const $=id=>document.getElementById(id);
function setRange(el,value){
  el.value=value;
  el.style.setProperty('--fill',100*el.value/el.max+'%');
}
export function bindMotion(motion,pause,refresh){
  const {info,clips,shapes}=motion;
  const tags=[info.triangles.toLocaleString('en-AU')+' triangles'];
  if(info.draco)tags.push('Draco');
  if(info.meshopt)tags.push('Meshopt');
  if(info.skins)tags.push(info.skins===1?'1 skin':info.skins+' skins');
  if(shapes.length)tags.push(shapes.length===1?'1 morph':shapes.length+' morphs');
  $('modelInfo').textContent=tags.join(' · ');
  if(!clips.length&&!shapes.length)return;
  $('motion').hidden=false;
  const select=$('clip'),time=$('timeline'),shape=$('shape'),amount=$('weight');
  $('clipRow').hidden=!clips.length;
  $('shapeRow').hidden=!shapes.length;
  clips.forEach((clip,i)=>select.add(new Option(clip.name||'Clip '+(i+1),i)));
  select.add(new Option('Turntable',-1));
  select.value=String(motion.clip);
  $('rate').value=String(motion.rate);
  shapes.forEach((s,i)=>shape.add(new Option(s.label,i)));
  function sync(){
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
    motion.select(Number(select.value));
    pause();sync();refresh();
  };
  $('rate').onchange=e=>{motion.rate=Number(e.target.value);};
  time.oninput=()=>{pause();motion.seek(time.value*motion.duration/1000);sync();refresh();};
  shape.onchange=sync;
  amount.oninput=()=>{
    pause();
    const s=shapes[shape.value];
    s.mesh.morphTargetInfluences[s.i]=Number(amount.value)/100;
    sync();refresh();
  };
  sync();
  return sync;
}
