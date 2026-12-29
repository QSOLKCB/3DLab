import * as T from 'three';
import {tile,size} from './finish.js';

// Group the per-mesh preview clones by source identity, never by display name.
export function previewMaterial(source){
  const copy=source.clone();
  copy.sourceId=source.uuid;
  return copy;
}

function maps(kind,seed){
  const data=tile(kind,seed);
  return Object.entries(data).map(([name,bytes])=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    canvas.getContext('2d').putImageData(new ImageData(bytes,size,size),0,0);
    const map=new T.CanvasTexture(canvas);
    map.name=kind+' '+name;
    map.flipY=false;
    map.wrapS=map.wrapT=T.RepeatWrapping;
    if(name==='colour')map.colorSpace=T.SRGBColorSpace;
    return map;
  });
}

// Two softboxes and a cool ceiling. Three prefilters this local environment
// for the material roughness. It belongs to the turntable, never the GLB.
function studioLight(){
  const w=256,h=128,data=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4;
    const card=(Math.abs(x-55)<17||Math.abs(x-185)<9)&&Math.abs(y-75)<27;
    const light=card?255:y>105?124:y>64?43:16;
    data[i]=light;data[i+1]=light;data[i+2]=Math.min(255,light+13);data[i+3]=255;
  }
  const map=new T.DataTexture(data,w,h);
  map.mapping=T.EquirectangularReflectionMapping;
  map.needsUpdate=true;
  return map;
}

export function foundry(model,scene){
  const byId=new Map();
  let light,enabled=true;
  model.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.material.isMeshStandardMaterial)return;
    const m=mesh.material,key=m.sourceId??m.uuid;
    if(!byId.has(key))byId.set(key,{name:m.name||'Material',parts:[],uv:true});
    const slot=byId.get(key);
    slot.uv&&=!!mesh.geometry.attributes.uv&&!m.transparent&&!m.alphaTest;
    slot.parts.push({mesh,original:m});
  });
  const slots=[...byId.values()];
  function sync(slot){
    for(const {mesh,original,edit} of slot.parts){
      const next=enabled&&edit?edit:original;
      next.wireframe=mesh.material.wireframe;
      mesh.material=next;
    }
  }
  function show(on){
    if(enabled===on)return;
    enabled=on;
    slots.forEach(sync);
  }
  function release(slot){
    slot.maps?.forEach(map=>map.dispose());
    slot.maps=null;
  }
  function reset(slot){
    for(const part of slot.parts){
      part.original.wireframe=part.mesh.material.wireframe;
      part.mesh.material=part.original;
      part.edit?.dispose();
      part.edit=null;
    }
    release(slot);
    slot.recipe=null;
  }
  function apply(slot,r){
    const previous=slot.recipe;
    if(r.kind!=='Source'&&!slot.uv)throw Error('Needs opaque UV0 surface.');
    if(r.kind!==previous?.kind||r.seed!==previous?.seed){
      const next=r.kind==='Source'?null:maps(r.kind,r.seed);
      release(slot);
      slot.maps=next;
    }
    if(slot.maps)for(const map of slot.maps){
      map.repeat.setScalar(r.repeat);
      map.magFilter=r.smooth?T.LinearFilter:T.NearestFilter;
      map.minFilter=r.smooth?T.LinearMipmapLinearFilter:T.NearestFilter;
      map.generateMipmaps=r.smooth;
      if(!previous||r.smooth!==previous.smooth)map.needsUpdate=true;
    }
    for(const part of slot.parts){
      const src=part.original,m=part.edit??=src.clone();
      m.color.copy(src.color);
      if(r.colour!==null)m.color.set(r.colour);
      m.metalness=r.metalness;
      m.roughness=r.roughness;
      m.map=slot.maps?.[0]??src.map;
      m.normalMap=slot.maps?(r.strength>0?slot.maps[1]:null):src.normalMap;
      m.normalScale.copy(src.normalScale);
      // Match GLTFLoader's handedness when the shader derives tangents.
      if(slot.maps)m.normalScale.set(r.strength,part.mesh.geometry.attributes.tangent?r.strength:-r.strength);
      m.roughnessMap=slot.maps?.[2]??src.roughnessMap;
      m.metalnessMap=slot.maps?.[2]??src.metalnessMap;
      m.needsUpdate=true;
    }
    slot.recipe=r;
    sync(slot);
  }
  return {slots,apply,reset,show,
    reflect(on){scene.environment=on?(light??=studioLight()):null;},
    dispose(){
      for(const slot of slots)reset(slot);
      scene.environment=null;light?.dispose();
    }
  };
}
