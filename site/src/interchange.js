// Deterministic, self-contained GLB exchange. Keep region vertices local so
// float32 coordinates retain their precision far from the simulation origin.
import {cells,spacing,width,tile,validSeed} from './terrain.js';
import {maxBytes,readGLB} from './glb.js';
import {viewOf} from './surface.js';

const align=n=>Math.ceil(n/4)*4;
function assemble(doc,parts){
  let length=0;
  for(const part of parts)length+=align(part.byteLength);
  doc.buffers=[{byteLength:length}];
  const json=new TextEncoder().encode(JSON.stringify(doc)),size=align(json.length);
  if(28+size+length>maxBytes)throw Error('Expanded GLB exceeds 32 MiB.');
  const file=new Uint8Array(28+size+length),view=new DataView(file.buffer);
  [0x46546c67,2,file.length,size,0x4e4f534a].forEach((v,i)=>view.setUint32(4*i,v,true));
  file.fill(32,20,20+size);
  file.set(json,20);
  view.setUint32(20+size,length,true);
  view.setUint32(24+size,0x004e4942,true);
  let offset=28+size;
  for(const part of parts){
    file.set(new Uint8Array(part.buffer,part.byteOffset,part.byteLength),offset);
    offset+=align(part.byteLength);
  }
  readGLB(file.buffer);
  return file.buffer;
}

// Preserve node and accessor indices, including embedded images and animation
// samplers. Decode before changing each view's source offset.
export async function unpackMeshopt(bytes){
  const {doc,info}=readGLB(bytes),key='EXT_meshopt_compression';
  if(!info.meshopt||info.draco)throw Error('Choose a Meshopt model without Draco.');
  if(doc.bufferViews.reduce((n,v)=>n+align(v.byteLength),0)>maxBytes)
    throw Error('Expanded GLB exceeds 32 MiB.');
  const parts=[];
  let offset=0;
  for(const [i,v] of doc.bufferViews.entries()){
    const data=await viewOf(bytes,doc,i);
    parts.push(data);
    v.buffer=0;v.byteOffset=offset;offset+=align(data.byteLength);
    if(v.extensions){
      delete v.extensions[key];
      if(!Object.keys(v.extensions).length)delete v.extensions;
    }
  }
  for(const k of ['extensionsUsed','extensionsRequired']){
    if(doc[k])doc[k]=doc[k].filter(name=>name!==key);
    if(!doc[k]?.length)delete doc[k];
  }
  return assemble(doc,parts);
}

export function regionGLB(seed,east,forward,side,living){
  if(!validSeed(seed)||![east,forward].every(v=>Number.isInteger(v)&&Math.abs(v)<=1000000)||
     ![1,3,5].includes(side)||typeof living!=='boolean')throw Error('Invalid terrain region.');
  const half=(side-1)/2,x0=east-half,s0=forward-half;
  const n=side*cells+1,count=n*n;
  const pos=new Float32Array(count*3),normal=new Float32Array(pos.length),color=new Float32Array(pos.length);
  const index=new Uint16Array((n-1)**2*6);
  let min=Infinity,max=-Infinity,k=0;
  for(let z=0;z<side;z++)for(let x=0;x<side;x++){
    const t=tile(seed,x0+x,s0+z,living);
    // The preceding tile owns each shared row or column.
    for(let j=z?1:0;j<=cells;j++)for(let i=x?1:0;i<=cells;i++){
      const v=3*(j*(cells+1)+i),a=x*cells+i,b=z*cells+j,d=3*(b*n+a);
      const y=t.position[v+1];
      pos.set([a*spacing,y,-b*spacing],d);
      min=Math.min(min,y);max=Math.max(max,y);
      normal.set(t.normal.subarray(v,v+3),d);
      // Snow highlights can exceed the glTF COLOR_0 unit interval.
      for(let c=0;c<3;c++)color[d+c]=Math.min(1,t.color[v+c]);
    }
    for(const v of t.index)index[k++]=(z*cells+Math.floor(v/(cells+1)))*n+x*cells+v%(cells+1);
  }
  const span=side*width;
  const extras={format:'3dlab.region/1',seed,east,forward,side,living,spacing,origin:[x0*width,0,-s0*width]};
  const parts=[pos,normal,color,index],bufferViews=[];
  let offset=0;
  for(const part of parts){
    bufferViews.push({buffer:0,byteOffset:offset,byteLength:part.byteLength});
    offset+=part.byteLength;
  }
  const vector=bufferView=>({bufferView,componentType:5126,type:'VEC3',count});
  return assemble({
    asset:{version:'2.0',generator:'3D Lab · Cloudbreak'},scene:0,scenes:[{nodes:[0]}],
    nodes:[{name:'Cloudbreak',mesh:0,extras}],
    meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,COLOR_0:2},indices:3,material:0}]}],
    materials:[{name:living?'Living':'Reference',pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:1}}],
    bufferViews,accessors:[{...vector(0),min:[0,min,-span],max:[span,max,0]},vector(1),vector(2),
      {bufferView:3,componentType:5123,type:'SCALAR',count:index.length}]
  },parts);
}
