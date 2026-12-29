import {budget,combine,compareTo,edgeThreshold,splits} from './lighting.js';
import {offsets,bands,variants,transition} from './stability.js';

// The middle frame supplies an immutable set of surface points.
// Keep the original slope bias but exclude the near and far clip bands.
function anchor(cpu,camera){
  const {w,h,f,depth}=cpu,receivers=cpu.receivers.slice();
  for(let i=0;i<receivers.length;i++){
    const d=1/depth[i];
    if(d<2||d>85)receivers[i]=0;
  }
  return {w,h,f,receivers,depth:depth.slice(),world:camera.matrixWorld.clone()};
}

// Keep only the winning patch. Full probe buffers last one transition.
function patch(mask,width,{x,y,w,h}){
  const result=new Uint8Array(w*h);
  for(let j=0;j<h;j++){
    const start=(y+j)*width+x;
    result.set(mask.subarray(start,start+w),j*w);
  }
  return result;
}

export async function pan(scene,camera,sun,cpu,cascades,progress,info){
  const origin=camera.position.clone(),fixed=anchor(cpu,camera);
  const {w,h}=cpu,frames=[],samples=[],previous={},worst={};
  const scratch=new Uint8Array(w*h);
  for(const [index,offset] of offsets.entries()){
    if(!await progress('Gantry pan · '+(index+1)+' / '+offsets.length))return;
    camera.position.copy(origin);
    camera.position.x+=offset;
    const start=performance.now();
    cpu.render(scene,camera,true);
    const sceneMs=performance.now()-start;
    const shift=origin.clone().applyMatrix4(camera.matrixWorldInverse).z;
    const reference=combine(cpu.receivers,cascades(scene,camera,sun,cpu,1024));
    const score=compareTo(reference,w),masks={},results={};
    // Rotate the first pass so one variant does not always pay warm-up costs.
    for(let k=0;k<variants.length;k++){
      const option=variants[(k+index)%variants.length],{id}=option;
      if(!await progress('Gantry pan · '+(index+1)+' / '+offsets.length+' · '+option.label))return;
      const probes=new Uint8Array(w*h);
      const timing={mapMs:0,resolveMs:0};
      const raw=cascades(scene,camera,sun,cpu,512,{...option,fixed,shift,probes,scratch,timing});
      masks[id]=combine(cpu.receivers,raw);
      const delta=index?transition(previous[id],probes,fixed.receivers,w,h):null;
      results[id]={...score(masks[id]),...timing,delta};
      if(delta&&(!worst[id]||delta.crop.energy>worst[id].crop.energy)){
        const {crop}=delta;
        worst[id]={index,crop,before:patch(previous[id],w,crop),after:patch(probes,w,crop)};
      }
      previous[id]=probes;
    }
    samples.push({index,offset,world:camera.matrixWorld.toArray(),sceneMs,results});
    frames.push({pixels:cpu.pixels,reference,masks});
  }
  const summary=variants.map(option=>{
    const rows=samples.map(s=>s.results[option.id]);
    const mean=values=>values.reduce((a,b)=>a+b,0)/values.length;
    const {index,crop}=worst[option.id];
    return {...option,edgeF1:mean(rows.map(r=>r.edgeF1)),
      shimmer:mean(rows.slice(1).map(r=>r.delta.mean)),
      cascadeMs:mean(rows.map(r=>r.mapMs+r.resolveMs)),worst:{index,crop}};
  });
  const report={...info,format:'3dl-shadow-pan/1',view:'pan',renderer:'software',width:w,height:h,
    projection:camera.projectionMatrix.toArray(),direction:sun.toArray(),splits,bands,
    edgeThreshold,edgeTolerancePx:1,referenceSize:1024,...budget(512,false,false),
    scratchBytes:scratch.byteLength,frameCacheBytes:frames.length*w*h*(5+variants.length),
    cropBytes:Object.values(worst).reduce((n,v)=>n+v.before.byteLength+v.after.byteLength,0),
    summary,samples};
  return {report,frames,worst};
}
