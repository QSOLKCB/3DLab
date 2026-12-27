// No scene or canvas is created. The browser and Bun use the same preflight,
// embedded codecs and pose rules. A caller supplies bytes, never a path.
import {readGLB,maxBytes} from '../src/glb.js';
import {readPortable,validatedPose,hash,maxArchive} from '../src/portable.js';
import {measure} from './bounds.js';
import {viewOf,surfaces} from '../src/surface.js';
import {wrapper,wasm} from '../vendor/draco.js';

export {maxArchive};
const DRACO='KHR_draco_mesh_compression';
const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
const types={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};

function check(ok){if(!ok)throw Error('Invalid model payload.');}

// Only this fixed function and the repository's pinned decoder form worker
// source. Mesh bytes and attribute IDs arrive separately by structured clone.
function dracoWorker(){
  self.onmessage=({data:{binary,jobs}})=>{
    DracoDecoderModule({wasmBinary:binary,printErr:()=>{},onModuleLoaded:d=>{
      const results=[];
      try{
        for(const {bytes,vertices,faces,attrs} of jobs){
          const decoder=new d.Decoder(),mesh=new d.Mesh();
          try{
            const status=decoder.DecodeArrayToMesh(new Int8Array(bytes.buffer,bytes.byteOffset,bytes.length),bytes.length,mesh);
            if(!status.ok()||mesh.num_points()!==vertices||mesh.num_faces()!==faces)throw Error();
            const p=d._malloc(12*faces);
            if(!decoder.GetTrianglesUInt32Array(mesh,12*faces,p))throw Error();
            const indices=new Uint32Array(d.HEAPF32.buffer,p,3*faces);
            if(indices.some(n=>n>=vertices))throw Error();
            d._free(p);
            const attributes=[];
            for(const [id,arity] of attrs){
              const attr=decoder.GetAttributeByUniqueId(mesh,id);
              if(!attr.ptr||attr.num_components()!==arity)throw Error();
              const size=vertices*arity*4,ptr=d._malloc(size);
              if(!decoder.GetAttributeDataArrayForAllPoints(mesh,attr,d.DT_FLOAT32,size,ptr))throw Error();
              const a=new Float32Array(d.HEAPF32.buffer,ptr,vertices*arity);
              let min=Infinity,max=-Infinity,spread=false;
              for(let i=0;i<a.length;i++){
                if(!Number.isFinite(a[i]))throw Error();
                min=Math.min(min,a[i]);max=Math.max(max,a[i]);
                if(a[i]!==a[i%arity])spread=true;
              }
              attributes.push({min,max,spread,values:arity>=3?a.slice():null});
              d._free(ptr);
            }
            results.push(attributes);
          }finally{d.destroy(mesh);d.destroy(decoder);}
        }
        self.postMessage(results);
      }catch{self.postMessage(null);}
    }});
  };
}
async function draco(jobs){
  const source=new Blob(['const process=undefined;\n',wrapper,'\n(',dracoWorker.toString(),')()'],{type:'text/javascript'});
  const url=URL.createObjectURL(source);
  let worker,timer;
  try{
    worker=new Worker(url);
    return await new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('Draco timeout.')),30000);
      worker.onerror=e=>{e.preventDefault();reject(Error('Draco error.'));};
      worker.onmessage=({data})=>data?resolve(data):reject(Error('Invalid Draco geometry.'));
      worker.postMessage({jobs,binary:Uint8Array.from(atob(wasm),c=>c.charCodeAt(0)).buffer});
    });
  }finally{clearTimeout(timer);worker?.terminate();URL.revokeObjectURL(url);}
}

// Walk strided values in place. Apply sparse replacements before checking
// bounds, finite numbers and strictly increasing animation key times.
function normalized(v,ty){
  return Math.max(-1,v/({5120:127,5121:255,5122:32767,5123:65535})[ty]);
}
function scan(a,views,parts){
  if(a.bufferView===undefined&&!a.sparse)return null;
  const type=types[a.componentType],width=type.BYTES_PER_ELEMENT,arity=components[a.type];
  const stride=parts[a.bufferView]?.byteStride??width*arity;
  const read=DataView.prototype['get'+type.name.slice(0,-5)];
  const base=views[a.bufferView],start=a.byteOffset??0;
  const first=new Float64Array(arity);
  let min=Infinity,max=-Infinity,last=-Infinity,increasing=true,spread=false;
  const decoded=arity>=3?new Float32Array(a.count*arity):null;
  const {indices,values,count=0}=a.sparse??{};
  let next=-1,cursor=0;
  function advance(){
    if(cursor===count){next=-1;return;}
    const t=types[indices.componentType];
    const n=views[indices.bufferView]['get'+t.name.slice(0,-5)]((indices.byteOffset??0)+cursor*t.BYTES_PER_ELEMENT,true);
    check(n>next&&n<a.count);next=n;
  }
  advance();
  for(let i=0;i<a.count;i++){
    const patch=i===next;
    const src=patch?views[values.bufferView]:base;
    const pos=patch?(values.byteOffset??0)+cursor*arity*width:start+i*stride;
    for(let j=0;j<arity;j++){
      const value=src?read.call(src,pos+j*width,true):0;
      check(Number.isFinite(value));
      if(decoded)decoded[i*arity+j]=a.normalized?normalized(value,a.componentType):value;
      if(i===0)first[j]=value;
      else if(value!==first[j])spread=true;
      min=Math.min(value,min);max=Math.max(value,max);
      if(value<=last)increasing=false;
      last=value;
    }
    if(patch){cursor++;advance();}
  }
  return {min,max,last,increasing,spread,values:decoded};
}

async function checkPayload(bytes,{doc,info,seen},pose){
  const views=[];
  for(let i=0;i<doc.bufferViews.length;i++)views.push(await viewOf(bytes,doc,i));
  const stats=doc.accessors.map(a=>scan(a,views,doc.bufferViews)),jobs=[],parts=[];
  for(const i of seen){
    const node=doc.nodes[i];
    if(node.mesh===undefined)continue;
    for(const p of doc.meshes[node.mesh].primitives){
      const vertices=doc.accessors[p.attributes.POSITION].count;
      const d=p.extensions?.[DRACO];
      if(d){
        const buf=views[d.bufferView];
        const attrs=Object.entries(d.attributes).map(([name,id])=>{
          const index=p.attributes[name];
          return [id,components[doc.accessors[index].type],index];
        });
        const faces=(doc.accessors[p.indices]?.count??vertices)/3;
        jobs.push({bytes:new Uint8Array(buf.buffer,buf.byteOffset,buf.byteLength),vertices,faces,attrs});
      }
      parts.push({p,node,vertices});
    }
  }
  const decoded=jobs.length?await draco(jobs):[];
  let spread=false,job=0;
  for(const {p,node,vertices} of parts){
    const a=p.attributes;
    if(p.extensions?.[DRACO]){
      const {attrs}=jobs[job];
      decoded[job++].forEach((record,i)=>{
        const index=attrs[i][2],a=doc.accessors[index];
        if(a.normalized&&record.values)record.values=record.values.map(v=>normalized(v,a.componentType));
        stats[index]=record;
      });
    }else if(p.indices!==undefined)check(stats[p.indices].max<vertices);
    if(stats[a.POSITION].spread)spread=true;
    if(node.skin!==undefined){
      check([5121,5123].includes(doc.accessors[a.JOINTS_0].componentType));
      check(stats[a.JOINTS_0].max<doc.skins[node.skin].joints.length&&stats[a.WEIGHTS_0].min>=0);
    }
  }
  check(spread);
  info.bounds=measure(doc,stats);
  Object.assign(info,await surfaces(bytes,doc,views));
  const durations=(doc.animations??[]).map(clip=>{
    let duration=0;
    for(const channel of clip.channels){
      const times=stats[clip.samplers[channel.sampler].input];
      check(times.increasing&&times.min>=0);
      duration=Math.max(duration,times.last);
    }
    return duration;
  });
  return validatedPose(pose,durations,info.morphs);
}

export async function inspectBinary(input,kind){
  if((input.size??input.byteLength)>maxArchive)return {code:'SIZE'};
  const file=input instanceof Blob?input:new Blob([input]);
  const head=new Uint8Array(await file.slice(0,4).arrayBuffer());
  const zip=kind==='zip'||(!kind&&head[0]===80&&head[1]===75);
  if(!zip&&file.size>maxBytes)return {code:'SIZE'};
  try{
    if(!zip){
      const bytes=await file.arrayBuffer(),parsed=readGLB(bytes);
      await checkPayload(bytes,parsed,null);
      return {result:{format:'glb/2',size:file.size,sha256:await hash(bytes),info:parsed.info}};
    }
    const {bundle,manifest}=await readPortable(file,checkPayload);
    const models=bundle.models.map(({info,pose,name},i)=>{
      const {path,size,sha256}=manifest.models[i];
      return {path,name,size,sha256,pose,info};
    });
    const {format,projectSHA256,selected,showModel}=manifest;
    return {result:{format,projectSHA256,scene:bundle.project.scene,selected,showModel,models,
      modelBytes:models.reduce((n,m)=>n+m.size,0),triangles:models.reduce((n,m)=>n+m.info.triangles,0),
      vertices:models.reduce((n,m)=>n+m.info.vertices,0)}};
  }catch{return {code:zip?'PORTABLE':'GLB'};}
}
