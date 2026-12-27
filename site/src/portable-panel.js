import {packProject} from './portable.js';

const $=id=>document.getElementById(id);
const size=n=>n<1048576?Math.ceil(n/1024)+' KiB':(n/1048576).toFixed(2)+' MiB';

export function portablePanel(project,models,current,usingImport,download){
  const panel=$('packagePanel'),list=$('packageModels'),save=$('savePackage');
  const error=$('packageError');
  list.replaceChildren();
  error.textContent='';
  const choices=models.map((model,index)=>{
    const row=document.createElement('label'),description=document.createElement('span');
    const title=document.createElement('strong'),detail=document.createElement('small');
    const include=document.createElement('input');
    include.type='checkbox';include.checked=true;
    title.textContent=model.name+'.glb';
    const dims=model.dimensions.map(v=>Number(v.toPrecision(4))).join(' × ');
    detail.textContent=(usingImport&&index===current?'Active  ·  ':'')+dims+' m  ·  '+size(model.bytes.byteLength);
    description.append(title,detail);row.append(description,include);list.append(row);
    include.onchange=update;
    return include;
  });
  const selected=()=>models.filter((_,i)=>choices[i].checked);
  function update(){
    const items=selected();
    const next=items.includes(models[current])?models[current]:items[0];
    $('packageHint').textContent=!models.length?'Open a GLB in Model studio to include it here.':
      !next?'No GLBs will be included. The project keeps its built-in models.':
      usingImport?'Model studio will open '+next.name+'.glb.':'Find included files under Model studio → Source → Imported GLB.';
    const bytes=items.reduce((total,m)=>total+m.bytes.byteLength,0);
    $('packageCount').textContent=items.length+' of '+models.length+' selected'+(bytes?'  ·  '+size(bytes):'');
    save.textContent='Download ZIP';
  }
  $('closePackage').onclick=()=>panel.close();
  save.disabled=false;
  save.onclick=async()=>{
    const items=selected(),index=items.indexOf(models[current]);
    save.disabled=true;
    for(const c of choices)c.disabled=true;
    save.textContent='Packaging…';
    try{
      const zip=await packProject(project,items,items.length?Math.max(index,0):null,usingImport&&items.length>0);
      if(panel.open&&panel.generation===generation){
        download('3DLab-project.zip',zip,'application/zip');
        panel.close();
      }
    }catch(e){
      if(panel.generation!==generation)return;
      error.textContent=e.message;save.disabled=false;
      for(const c of choices)c.disabled=false;
      update();
    }
  };
  const generation=Symbol();
  panel.generation=generation;
  panel.onclose=()=>{
    if(panel.open)return;
    list.replaceChildren();
    save.onclick=panel.onclose=$('closePackage').onclick=null;
    delete panel.generation;
  };
  update();panel.showModal();
}
