// Rebuild the shadow passes from the same frozen camera/depth prepass as
// 3DL-004. The packaged inputs contain no shadow maps, masks or scores.
import {DepthMap} from '../src/depth-map.js';
import {budget,combine,compareTo,contactMask,groundMask,sizes,splits,bakeSize} from '../src/lighting.js';

export const views=Object.freeze(['chase','overhead','kerb']);
export const budgets=[...sizes,0];
export function lightingInput(input){
  if(input?.format!=='3dl-lighting/1')return null;
  const {view,selectedSize=256,baked=true,contacts=true,tick=480,hz=120,width=960,height=540}=input;
  if(!views.includes(view)||!budgets.includes(selectedSize)||tick!==480||hz!==120||
    width!==960||height!==540||typeof baked!=='boolean'||typeof contacts!=='boolean')return null;
  return {format:input.format,view,selectedSize,baked,contacts};
}

async function load(name){
  if(name!=='casters'&&!views.includes(name))throw Error('Unknown prepass.');
  const path='lighting/'+name+'.z';
  let blob;
  if(globalThis.media?.[path]){
    const raw=atob(globalThis.media[path].split(',')[1]);
    blob=new Blob([Uint8Array.from(raw,c=>c.charCodeAt(0))]);
  }else{
    const url=new URL('./'+path,import.meta.url);
    if(typeof Bun!=='undefined')blob=Bun.file(url);
    else{
      const response=await fetch(url,{mode:'same-origin',redirect:'error'});
      if(!response.ok)throw Error('Missing lighting input.');
      blob=await response.blob();
    }
  }
  const bytes=await new Response(blob.stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
  const end=4+new DataView(bytes).getUint32(0,true);
  const header=JSON.parse(new TextDecoder().decode(bytes.slice(4,end)));
  return [header,bytes.slice(end)];
}

function raster(spec,n,base,meshes){
  const map=new DepthMap(),scale=n/base;
  map.n=n;map.depth=new Float32Array(n*n).fill(1);
  const resize=m=>m.map((v,i)=>i%4<2?v*scale:v);
  map.bias=spec.bias/scale;
  map.fromCamera={elements:resize(spec.matrix)};
  for(const [id,m] of spec.meshes)map.castTriangles(resize(m),meshes[id]);
  return map;
}

export async function measureLight({view,selectedSize,baked,contacts}){
  const [[header,bytes],[lengths,geometry]]=await Promise.all([load(view),load('casters')]);
  const {pose,f,light,maps}=header,{width:w,height:h}=pose;
  const bits=new Uint32Array(bytes,0,w*h);
  for(let pass=0;pass<2;pass++)for(let i=1;i<bits.length;i++)bits[i]+=bits[i-1];
  const cpu={w,h,f,receivers:new Uint16Array(bytes,4*w*h),depth:new Float32Array(bytes,0,w*h),
    light:{x:light[0],y:light[1],z:light[2]}};
  let offset=0;
  const meshes=lengths.map(n=>{
    const p=new Float32Array(geometry,offset,n);
    offset+=4*n;
    return p;
  });
  const top=raster(maps[0],bakeSize,bakeSize,meshes);
  const ao=groundMask(cpu,pose.camera.world,maps[0].matrix,top.depth,maps[0].vertical);
  const ray=contactMask(cpu);
  const layers=new Map();
  for(const size of sizes){
    const layer=new Uint8Array(w*h);
    for(let i=1;i<splits.length;i++){
      raster(maps[i],size,1024,meshes).apply(cpu,layer,splits[i-1],splits[i]);
    }
    layers.set(size,layer);
  }
  const mask=(size,a,c)=>combine(cpu.receivers,layers.get(size),a?ao:null,c?ray.mask:null);
  const score=compareTo(mask(1024,true,true),w);
  const measure=(size,a,c)=>({...budget(size,a,c),...score(mask(size,a,c))});
  return {...pose,contactSamples:ray.samples,selectedSize,baked,contacts,
    measurements:budgets.map(n=>measure(n,baked,contacts)),
    isolated:{cascades:measure(selectedSize,false,false),baked:measure(0,true,false),
      contacts:measure(0,false,true),unshadowed:measure(0,false,false)}};
}
