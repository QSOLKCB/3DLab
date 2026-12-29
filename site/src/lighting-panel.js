import {writeArchive} from './archive.js';
import {capture} from './lighting-render.js';
import {sizes} from './lighting.js';

const $=id=>document.getElementById(id);
const percent=x=>(100*x).toFixed(1)+'%';
const mapName=size=>size?'3 × '+size+'²':'Off';

// The PNG masks store the exact bytes scored. Only the on-screen preview
// stretches the contrast. Orange means lost shadow, cyan means extra shadow.
function frame(shot,mask,mode){
  const {width,height}=shot.info,output=new ImageData(width,height);
  const rgb=new Uint8ClampedArray(shot.pixels.buffer),data=output.data;
  for(let i=0,j=0;i<mask.length;i++,j+=4){
    if(mode==='scene'){
      const gain=Math.sqrt(1-mask[i]/255);
      for(let c=0;c<3;c++)data[j+c]=rgb[j+c]*gain;
    }else if(mode==='difference'){
      const delta=shot.reference[i]-mask[i],strength=Math.min(1,Math.abs(delta)/110);
      data[j]=14+(delta>0?241:41)*strength;
      data[j+1]=17+(delta>0?103:206)*strength;
      data[j+2]=22+(delta>0?42:205)*strength;
    }else data[j]=data[j+1]=data[j+2]=mask[i]*(mode==='mask'?2:1);
    data[j+3]=255;
  }
  return output;
}

function cropImage({before,after,crop}){
  const {w,h}=crop,image=new ImageData(w*3,h);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const k=j*w+i;
    const values=[before[k],after[k],Math.abs(before[k]-after[k])];
    for(let c=0;c<3;c++){
      const p=(j*w*3+c*w+i)*4,v=values[c];
      image.data.set([v,v,v,255],p);
    }
  }
  return image;
}

async function archive(shot,report,active,crop){
  const {width,height}=shot.info,canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d'),files=[];
  async function png(name,mask,mode){
    ctx.putImageData(frame(shot,mask,mode),0,0);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob)throw Error('PNG encoding failed.');
    files.push([name+'.png',new Uint8Array(await blob.arrayBuffer())]);
  }
  const size=report.selectedSize;
  const layers=crop?[['reference',shot.reference],['selected',active]]:[
    ['reference',shot.reference],['selected',active],
    ['unshadowed',shot.mask(0,false,false)],['cascades',shot.mask(size,false,false)],
    ['baked',shot.mask(0,true,false)],['contacts',shot.mask(0,false,true)]
  ];
  for(const [name,mask] of layers){
    await png(name,mask,'scene');
    await png(name+'-mask',mask,'raw');
  }
  await png('difference',active,'difference');
  if(crop){
    canvas.width=crop.width;canvas.height=crop.height;
    ctx.putImageData(crop,0,0);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob)throw Error('Crop encoding failed.');
    files.push(['worst.png',new Uint8Array(await blob.arrayBuffer())]);
  }
  files.push(['capture.json',new TextEncoder().encode(JSON.stringify(report,null,2))]);
  return writeArchive(files);
}

export function setupLighting(download){
  const panel=$('lightingPanel'),canvas=$('lightImage'),ctx=canvas.getContext('2d');
  const split=$('lightSplit'),bake=$('lightBake'),contact=$('lightContact'),status=$('lightStatus');
  const table=$('lightResults'),zip=$('lightZIP'),json=$('lightJSON');
  let shot,measurements,active,left,right,version=0,mode='scene',size=256;
  let pan,crop,variant='snap';
  const slider=$('panIndex'),rows=$('panResults');
  function showPan(){
    slider.style.setProperty('--fill',100*slider.value/slider.max+'%');
    const index=Number(slider.value),sample=pan.report.samples[index],current=pan.frames[index];
    shot={info:pan.report,pixels:current.pixels,reference:current.reference};
    active=current.masks[variant];
    for(const b of rows.children)b.setAttribute('aria-pressed',b.dataset.variant===variant);
    $('lightChoice').textContent=pan.report.summary.find(r=>r.id===variant).label;
    $('panPose').textContent=(index+1)+' / '+pan.frames.length+' · '+sample.offset.toFixed(1)+' m';
    const r=sample.results[variant];
    $('panScore').textContent=percent(r.edgeF1)+' edge F1'+(r.delta?' · '+r.delta.changed.toLocaleString('en-AU')+' points changed by >8':' · Start of pan');
    draw();
  }
  function choosePan(id){
    variant=id;
    const worst=pan.worst[id];
    crop=cropImage(worst);
    $('panCrop').getContext('2d').putImageData(crop,0,0);
    $('panCaption').textContent='Worst crop · '+worst.index+' → '+(worst.index+1)+' · Before / after / change';
    showPan();
  }
  let playback;
  function stopPan(){
    clearInterval(playback);
    playback=null;
    $('panPlay').textContent='Play pan';
  }
  $('panPlay').onclick=()=>{
    if(playback)return stopPan();
    if(slider.value===slider.max)slider.value=0;
    showPan();
    $('panPlay').textContent='Pause';
    playback=setInterval(()=>{
      if(!panel.open||!pan)return stopPan();
      slider.stepUp();
      showPan();
      if(slider.value===slider.max)stopPan();
    },220);
  };
  slider.oninput=()=>{stopPan();showPan();};
  $('panWorst').onclick=()=>{stopPan();slider.value=pan.worst[variant].index;showPan();};
  function displayPan(result){
    pan=result;
    slider.max=pan.frames.length-1;
    status.textContent='Tick 480 · 960 × 540 · Software · Directional shadows only · Reference 3 × 1024²';
    rows.replaceChildren(...pan.report.summary.map(({id,label,cascadeMs,shimmer,edgeF1})=>{
      const b=document.createElement('button');
      b.dataset.variant=id;
      b.onclick=()=>choosePan(id);
      for(const v of [label,cascadeMs.toFixed(1),shimmer.toFixed(3),percent(edgeF1)]){
        const cell=document.createElement('span');
        cell.textContent=v;b.append(cell);
      }
      return b;
    }));
    choosePan(variant);
  }
  function wipe(){
    const cut=Math.round(canvas.width*split.value/100);
    $('lightLine').style.left=split.value+'%';
    $('lightWipe').firstElementChild.hidden=split.value<25;
    $('lightChoice').hidden=split.value>75;
    if(cut)ctx.putImageData(left,0,0,0,0,cut,canvas.height);
    if(cut<canvas.width)ctx.putImageData(right,0,0,cut,0,canvas.width-cut,canvas.height);
  }
  function draw(){
    const delta=mode==='difference';
    $('lightWipe').hidden=delta;
    $('lightHint').textContent=delta?'Orange · lost shadow     Cyan · extra shadow':'Drag the divider to compare';
    canvas.setAttribute('aria-label',delta?'Shadow difference':'Reference on the left, selected shadow budget on the right');
    if(delta)ctx.putImageData(frame(shot,active,mode),0,0);
    else{
      left=frame(shot,shot.reference,mode);
      right=frame(shot,active,mode);
      wipe();
    }
  }
  function choose(value){
    size=value;
    active=shot.mask(size,bake.checked,contact.checked);
    for(const b of table.children)b.setAttribute('aria-pressed',Number(b.dataset.size)===size);
    const selected=measurements.find(row=>row.size===size);
    $('lightChoice').textContent=size?mapName(size):'Maps off';
    const saving=1-selected.depthBytes/measurements[0].depthBytes;
    $('lightCost').textContent=(size===sizes[0]?'Full map budget':percent(saving)+' fewer depth texels')+
      ' · '+selected.bakeBytes/1024+' KiB bake · '+selected.contactSteps+' ray steps max';
    draw();
  }
  function compare(){
    measurements=[...sizes,0].map(n=>shot.measure(n,bake.checked,contact.checked));
    table.replaceChildren(...measurements.map(row=>{
      const button=document.createElement('button');
      button.dataset.size=row.size;
      button.onclick=()=>choose(row.size);
      for(const value of [mapName(row.size),Number((row.depthBytes/1048576).toFixed(3)),percent(row.overlap),percent(row.edgeF1)]){
        const cell=document.createElement('span');
        cell.textContent=value;button.append(cell);
      }
      return button;
    }));
    choose(size);
  }
  function report(){
    if(pan)return {...pan.report,variant,index:Number(slider.value)};
    return {...shot.info,selectedSize:size,baked:bake.checked,contacts:contact.checked,measurements,
      isolated:{cascades:shot.measure(size,false,false),baked:shot.measure(0,true,false),
        contacts:shot.measure(0,false,true),unshadowed:shot.measure(0,false,false)}};
  }
  function name(){return pan?'3DL-R002-'+pan.report.preset+'-'+variant+'-'+slider.value:'3DL-004-'+shot.info.view+'-'+size;}
  async function refresh(){
    stopPan();
    const request=++version;
    pan=crop=shot=active=left=right=null;
    json.disabled=zip.disabled=$('lightBody').hidden=true;
    const moving=$('lightView').value.startsWith('pan-');
    $('lightStudy').textContent=(moving?'3DL-R002':'3DL-004')+' · Copper Run';
    $('stillControls').hidden=$('lightAbout').hidden=moving;
    $('panControls').hidden=$('panAbout').hidden=!moving;
    // Yield between passes so closing the dialog or switching cameras
    // cancels the old job before it can publish any results.
    const current=()=>request===version&&panel.open;
    async function progress(label){
      if(!current())return false;
      status.textContent=label;
      await new Promise(requestAnimationFrame);
      return current();
    }
    try{
      if(!await progress('Preparing Copper Run…'))return;
      const result=await capture($('lightView').value,progress);
      if(!current())return;
      if(moving){
        displayPan(result);
        json.disabled=zip.disabled=$('lightBody').hidden=false;
        return;
      }
      shot=result;
      const {width,height,tick,hz}=shot.info;
      status.textContent='Tick '+tick+' · '+(tick/hz).toFixed(2)+' s · '+width+' × '+height+' · Software capture · Reference 3 × 1024² with both effects';
      compare();
      json.disabled=zip.disabled=$('lightBody').hidden=false;
    }catch(error){if(current())status.textContent='Capture failed. '+error.message;}
  }
  $('closeLighting').onclick=()=>panel.close();
  panel.onclose=()=>{if(!panel.open){stopPan();version++;pan=crop=shot=active=left=right=null;}};
  $('lightView').onchange=refresh;
  bake.onchange=contact.onchange=compare;
  split.oninput=wipe;
  for(const button of $('lightModes').children)button.onclick=()=>{
    mode=button.dataset.light;
    for(const b of $('lightModes').children)b.setAttribute('aria-pressed',b===button);
    draw();
  };
  json.onclick=()=>download(name()+'.json',JSON.stringify(report(),null,2),'application/json');
  zip.onclick=async()=>{
    const request=version,filename=name()+'.zip';
    zip.disabled=true;
    try{
      const data=await archive(shot,report(),active,crop);
      if(request===version)download(filename,data,'application/zip');
    }catch(error){if(request===version)status.textContent='Export failed. '+error.message;}
    finally{if(request===version)zip.disabled=false;}
  };
  return ()=>{panel.showModal();refresh();};
}
