// Preflight is intentionally independent of Three.js. Never hand a URI or an
// unbounded decompression request from an imported file to the browser loader.
import {crc32} from './archive.js';
export const maxBytes=32*1024*1024;
const DRACO='KHR_draco_mesh_compression',MESHOPT='EXT_meshopt_compression';
const supported=new Set([DRACO,MESHOPT,'KHR_mesh_quantization','KHR_materials_unlit',
  'KHR_materials_emissive_strength','KHR_texture_transform']);
const uint=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>uint(n)&&n>0;
const at=(list,i)=>uint(i)?list?.[i]:undefined;
const fits=(start,size,n)=>uint(start)&&positive(size)&&start+size<=n;
function check(ok,reason){if(!ok)throw Error(reason);}

function manifest(bytes){
  check(bytes instanceof ArrayBuffer&&bytes.byteLength>=28&&bytes.byteLength%4===0&&bytes.byteLength<=maxBytes,'Choose a GLB up to 32 MiB.');
  const v=new DataView(bytes),u32=i=>v.getUint32(i,true);
  check(u32(0)===0x46546c67&&u32(4)===2&&u32(8)===bytes.byteLength,'Expected a complete GLB 2.0 file.');
  const end=u32(12)+20;
  check(u32(16)===0x4e4f534a&&end<=bytes.byteLength-8&&end%4===0&&end<=4194304,'Invalid or oversized GLB manifest.');
  check(u32(end+4)===0x004e4942&&end+8+u32(end)===bytes.byteLength,'Expected one embedded binary chunk.');
  const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(bytes,20,end-20)),(k,val)=>{
    check(k!=='uri'&&k!=='url','Only embedded GLB data is allowed. Pack textures into the file.');
    check(!['__proto__','constructor','prototype'].includes(k),'Invalid metadata key.');
    if(k==='extensions')check(val&&typeof val==='object'&&!Array.isArray(val)&&
      Object.entries(val).every(([name,obj])=>supported.has(name)&&obj&&typeof obj==='object'&&!Array.isArray(obj)),
      'Unsupported GLB extension.');
    if(typeof val==='number')check(Number.isFinite(val),'Invalid GLB number.');
    return val;
  });
  const length=doc.buffers?.[0]?.byteLength;
  check(doc.asset?.version==='2.0'&&positive(length)&&length<=u32(end)&&length>=u32(end)-3,'Invalid GLB buffer.');
  for(const key of ['extensionsUsed','extensionsRequired']){
    check(doc[key]===undefined||Array.isArray(doc[key]),'Invalid extension list.');
  }
  check([...(doc.extensionsRequired||[]),...(doc.extensionsUsed||[])].every(e=>supported.has(e)),'Unsupported GLB extension.');
  return doc;
}

function buffers(doc){
  const list=doc.buffers,views=doc.bufferViews,uses=doc.extensionsUsed||[];
  // Meshopt may reserve a virtual, URI-free second buffer for decoded data.
  check(list.length===1||(list.length===2&&uses.includes(MESHOPT)&&doc.extensionsRequired?.includes(MESHOPT)&&
    positive(list[1].byteLength)&&list[1].byteLength<=maxBytes*4),'Invalid GLB fallback buffer.');
  check(Array.isArray(views)&&views.length<=16384,'Invalid GLB buffer views.');
  let expanded=0;
  for(const part of views){
    const m=part.extensions?.[MESHOPT];
    check((part.buffer===0||part.buffer===1&&m)&&fits(part.byteOffset??0,part.byteLength,list[part.buffer]?.byteLength),
      'Invalid GLB buffer range.');
    if(!m)continue;
    check(uses.includes(MESHOPT)&&m.buffer===0&&fits(m.byteOffset??0,m.byteLength,list[0].byteLength),
      'Meshopt requires embedded compressed data.');
    const {mode,count,byteStride:stride,filter='NONE'}=m;
    check(positive(count)&&positive(stride)&&count*stride===part.byteLength&&
      [undefined,stride].includes(part.byteStride),'Invalid Meshopt layout.');
    if(mode==='ATTRIBUTES'){
      check(stride<=256&&stride%4===0&&
        (filter==='NONE'||filter==='OCTAHEDRAL'&&[4,8].includes(stride)||
        filter==='QUATERNION'&&stride===8||filter==='EXPONENTIAL'),'Invalid Meshopt attribute filter.');
    }else check((mode==='INDICES'||mode==='TRIANGLES'&&count%3===0)&&[2,4].includes(stride)&&filter==='NONE',
      'Invalid Meshopt index data.');
    expanded+=part.byteLength;
    check(expanded<=maxBytes*4,'Meshopt output exceeds 128 MiB.');
  }
}

function accessors(doc){
  const data=doc.accessors,views=doc.bufferViews;
  const widths={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4};
  const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
  const implicit=new Set();
  let total=0,scalars=0;
  for(const [i,a] of data.entries()){
    check(positive(a.count)&&a.count<=3000000,'Invalid or unsupported accessor.');
    if(a.normalized!==undefined)check(typeof a.normalized==='boolean'&&(!a.normalized||a.componentType<=5123),'Invalid normalization.');
    scalars+=components[a.type]*a.count;
    check(scalars<=33554432,'Too many geometry components.');
    const width=widths[a.componentType],size=components[a.type]*width;
    check(positive(size),'Unsupported GLB data type.');
    total+=a.count;
    check(total<=7500000,'Too many geometry attributes.');
    if(a.bufferView!==undefined){
      const view=at(views,a.bufferView),stride=view?.byteStride??size;
      check(view&&uint(stride)&&stride>=size&&stride<=252&&stride%width===0&&
        fits(a.byteOffset??0,(a.count-1)*stride+size,view.byteLength),'Invalid accessor range.');
    }else if(!a.sparse)implicit.add(i);
    if(a.sparse){
      const {count,indices,values}=a.sparse;
      check(positive(count)&&count<=a.count&&[5121,5123,5125].includes(indices.componentType)&&
        fits(indices.byteOffset??0,count*widths[indices.componentType],at(views,indices.bufferView)?.byteLength)&&
        fits(values.byteOffset??0,count*size,at(views,values.bufferView)?.byteLength),'Invalid sparse accessor.');
    }
  }
  return implicit;
}

function animations(doc,seen){
  const clips=doc.animations||[];
  check(Array.isArray(clips)&&clips.length<=128,'Too many animation clips.');
  let channels=0;
  for(const clip of clips){
    check(clip.channels?.length&&clip.samplers?.length,'Empty animation clip.');
    const bindings=new Set();
    for(const {sampler,target} of clip.channels){
      check(++channels<=8192&&seen.has(target.node),'Invalid animation target.');
      const node=doc.nodes[target.node],s=at(clip.samplers,sampler);
      const input=at(doc.accessors,s?.input),output=at(doc.accessors,s?.output),path=target.path;
      const signature=target.node+'.'+path;
      check(!bindings.has(signature)&&['rotation','translation','scale','weights'].includes(path),'Invalid animation channel.');
      bindings.add(signature);
      const type=path==='rotation'?'VEC4':path==='weights'?'SCALAR':'VEC3';
      const arity=path==='weights'?doc.meshes[node.mesh]?.primitives[0].targets?.length:1;
      const mode=s?.interpolation??'LINEAR';
      check(['LINEAR','STEP','CUBICSPLINE'].includes(mode)&&input?.type==='SCALAR'&&input.componentType===5126&&
        output?.type===type&&output.count===input.count*arity*(mode==='CUBICSPLINE'?3:1),'Invalid animation sampler.');
    }
  }
  return clips.length;
}

// Validate the container without creating an image or expanding pixel data.
export function imageContainer(v,mime){
  // The Three.js exporter includes zero alignment bytes in image views.
  let n=v.byteLength;
  if(n%4===0)while(n>0&&v.byteLength-n<3&&v.getUint8(n-1)===0)n--;
  const valid=ok=>check(ok,'Invalid embedded image.');
  if(mime==='image/png'){
    valid(n>=45&&v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a);
    let data=false;
    for(let i=8;i+12<=n;){
      const length=v.getUint32(i),type=v.getUint32(i+4),end=i+12+length;
      valid(end<=n&&crc32(new Uint8Array(v.buffer,v.byteOffset+i+4,4+length))===v.getUint32(end-4));
      if(i===8)valid(type===0x49484452&&length===13&&v.getUint32(i+8)>0&&v.getUint32(i+12)>0);
      if(type===0x49444154&&length)data=true;
      if(type===0x49454e44){valid(data&&length===0&&end===n);return n;}
      i=end;
    }
    valid(false);
  }
  valid(mime==='image/jpeg'&&n>=4&&v.getUint16(0)===0xffd8&&v.getUint16(n-2)===0xffd9);
  let frame=false;
  for(let i=2;i+4<=n;){
    valid(v.getUint8(i++)===255);
    while(i<n&&v.getUint8(i)===255)i++;
    const marker=v.getUint8(i++),size=v.getUint16(i);
    valid(size>=2&&i+size<=n-2);
    if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xc8,0xcc].includes(marker)){
      valid(size>=8&&v.getUint16(i+3)>0&&v.getUint16(i+5)>0);
      frame=true;
    }
    if(marker===0xda){valid(frame&&size>=6&&i+size<n-2);return n;}
    i+=size;
  }
  valid(false);
}

function materials(doc){
  for(const t of doc.textures??[]){
    check(at(doc.images,t.source)&&(t.sampler===undefined||at(doc.samplers,t.sampler)),'Invalid texture reference.');
  }
  for(const m of doc.materials??[]){
    const p=m.pbrMetallicRoughness;
    for(const t of [m.normalTexture,m.occlusionTexture,m.emissiveTexture,p?.baseColorTexture,p?.metallicRoughnessTexture]){
      if(t!==undefined)check(at(doc.textures,t.index),'Invalid material texture.');
    }
  }
}

export function readGLB(bytes){
  const doc=manifest(bytes),uses=doc.extensionsUsed||[];
  buffers(doc);
  check(doc.nodes?.length<=4096&&doc.meshes?.length<=4096&&doc.accessors?.length<=16384,'Invalid or oversized mesh list.');
  const implicit=accessors(doc),data=doc.accessors;
  const seen=new Set(),skins=doc.skins||[];
  let triangles=0,vertices=0,morphs=0;
  function primitive(p,n){
    check((p.mode??4)===4,'Use triangle meshes.');
    if(p.material!==undefined)check(at(doc.materials,p.material),'Invalid material reference.');
    const pos=at(data,p.attributes.POSITION),index=at(data,p.indices);
    check(pos?.type==='VEC3'&&(pos.componentType===5126||uses.includes('KHR_mesh_quantization')&&
      [5120,5121,5122,5123].includes(pos.componentType)),'Invalid vertex positions.');
    check(p.indices===undefined||(index?.type==='SCALAR'&&!index.normalized&&[5121,5123,5125].includes(index.componentType)),'Invalid triangle indices.');
    const count=index?.count??pos.count;
    vertices+=pos.count;triangles+=count/3;
    check(vertices<=3000000&&count%3===0&&triangles<=750000,'Use complete triangles, up to 750,000.');
    for(const [key,id] of Object.entries(p.attributes)){
      const a=at(data,id);
      check(a?.count===pos.count,'Inconsistent vertex attributes.');
      const unsigned=[5121,5123].includes(a.componentType);
      const normalized=unsigned&&a.normalized;
      if(key==='JOINTS_0')check(a.type==='VEC4'&&unsigned&&!a.normalized,'Invalid joint indices.');
      if(key==='WEIGHTS_0')check(a.type==='VEC4'&&(a.componentType===5126||normalized),'Invalid joint weights.');
      if(key.startsWith('TEXCOORD_'))check(a.type==='VEC2'&&(a.componentType===5126||normalized||
        uses.includes('KHR_mesh_quantization')&&a.componentType<=5123),'Invalid texture coordinates.');
    }
    const d=p.extensions?.[DRACO];
    if(d){
      check(uses.includes(DRACO)&&at(doc.bufferViews,d.bufferView)&&uint(d.attributes?.POSITION),'Invalid Draco mesh.');
      for(const [key,value] of Object.entries(d.attributes)){
        check(uint(value)&&at(data,p.attributes[key]),'Invalid Draco attribute.');
        implicit.delete(p.attributes[key]);
      }
      implicit.delete(p.indices);
    }
    if(n.skin!==undefined){
      check(at(skins,n.skin)&&at(data,p.attributes.JOINTS_0)?.type==='VEC4'&&
        at(data,p.attributes.WEIGHTS_0)?.type==='VEC4'&&p.attributes.JOINTS_1===undefined,'Use four joint weights per vertex.');
    }
    const targets=p.targets||[];
    check(targets.length<=32,'Use at most 32 morph targets per mesh.');
    for(const t of targets){
      check(t.POSITION!==undefined||t.NORMAL!==undefined,'Use position or normal morph targets.');
      for(const [key,id] of Object.entries(t)){
        const a=at(data,id);
        check(['POSITION','NORMAL'].includes(key)&&a?.type==='VEC3'&&a.count===pos.count,'Invalid or unsupported morph target.');
      }
    }
    morphs+=targets.length;
    check(morphs<=512,'Too many morph targets.');
  }
  function visit(i,depth){
    check(at(doc.nodes,i)&&!seen.has(i)&&depth<80,'Invalid or deeply nested scene.');
    seen.add(i);
    const n=doc.nodes[i];
    check(n.camera===undefined,'Export without cameras.');
    for(const [key,size] of [['translation',3],['scale',3],['rotation',4],['matrix',16]]){
      if(n[key]!==undefined)check(Array.isArray(n[key])&&n[key].length===size&&n[key].every(Number.isFinite),'Invalid node transform.');
    }
    if(n.matrix!==undefined){
      const a=n.matrix;
      check(n.translation===undefined&&n.rotation===undefined&&n.scale===undefined&&
        !a[3]&&!a[7]&&!a[11]&&Math.abs(a[15]-1)<=1e-12,'Use one affine transform.');
      const dot=(i,j)=>a[i]*a[j]+a[i+1]*a[j+1]+a[i+2]*a[j+2];
      for(const i of [0,4,8]){
        const j=(i+4)%12;
        // GLTFLoader decomposes matrices to TRS. A zero basis vector has
        // no rotation to extract, even if another axis still has extent.
        check(dot(i,i)>0,'Singular node matrix.');
        check(Math.abs(dot(i,j))<=1e-6*Math.sqrt(dot(i,i)*dot(j,j)),'Invalid matrix shear.');
      }
    }
    if(n.rotation)check(Math.abs(n.rotation.reduce((s,x)=>s+x*x,0)-1)<1e-4,'Invalid rotation.');
    if(n.mesh!==undefined){
      const parts=at(doc.meshes,n.mesh)?.primitives;
      check(parts?.length,'Missing mesh primitives.');
      for(const p of parts){
        for(const w of [n.weights,doc.meshes[n.mesh].weights]){
          if(w!==undefined)check(Array.isArray(w)&&w.length===(p.targets?.length??0)&&w.every(Number.isFinite),'Invalid morph weights.');
        }
        primitive(p,n);
      }
    }
    for(const c of n.children||[])visit(c,depth+1);
  }
  check(doc.scenes?.length===1&&(doc.scene??0)===0,'Export a single GLB scene.');
  for(const i of doc.scenes[0].nodes||[])visit(i,0);
  check(triangles>0&&implicit.size===0,'Missing embedded geometry.');
  for(const skin of skins){
    const joints=skin.joints,inv=at(data,skin.inverseBindMatrices);
    check(joints?.length&&joints.length<=256&&new Set(joints).size===joints.length&&
      joints.every(i=>seen.has(i))&&(skin.skeleton===undefined||seen.has(skin.skeleton))&&
      (skin.inverseBindMatrices===undefined||inv?.type==='MAT4'&&inv.componentType===5126&&inv.count===joints.length),
      'Invalid skeleton or inverse bind matrices.');
  }
  const checked=new Set(),start=28+new DataView(bytes).getUint32(12,true);
  for(const key of ['images','textures','samplers','materials']){
    check(doc[key]===undefined||Array.isArray(doc[key]),'Invalid material list.');
  }
  materials(doc);
  for(const image of doc.images||[]){
    const part=at(doc.bufferViews,image.bufferView);
    check(part&&['image/png','image/jpeg'].includes(image.mimeType),'Use embedded PNG or JPEG images.');
    const key=image.bufferView+':'+image.mimeType;
    if(!part.extensions?.[MESHOPT]&&!checked.has(key)){
      imageContainer(new DataView(bytes,start+(part.byteOffset??0),part.byteLength),image.mimeType);
      checked.add(key);
    }
  }
  const info={triangles,vertices,clips:animations(doc,seen),skins:skins.length,morphs,
    draco:uses.includes(DRACO),meshopt:uses.includes(MESHOPT)};
  return {info,doc,seen};
}

export function inspectGLB(bytes){
  return readGLB(bytes).info;
}
