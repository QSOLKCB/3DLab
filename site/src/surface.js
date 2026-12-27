// Evaluate embedded assets without a WebGL context. Decode straight RGBA8,
// ignoring browser colour management, EXIF orientation and alpha premultiplication.
import {pixels} from '../vendor/pixels.js';
import {imageContainer} from './glb.js';
import {hash} from './portable.js';
import {MeshoptDecoder} from '../vendor/meshopt_decoder.module.js';

const check=ok=>{if(!ok)throw Error('Invalid material or embedded texture.');};
const record=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const unit=x=>Number.isFinite(x)&&x>=0&&x<=1;
const pair=a=>Array.isArray(a)&&a.length===2&&a.every(Number.isFinite);
const coord=n=>Number.isInteger(n)&&n>=0&&n<4;
export const round=x=>Math.sign(x)*Math.round(Math.abs(x)*1e6)/1e6;
// Renderers upload positions as float32. Reject overflowing world positions
// even if JavaScript can still represent their extrema as double precision.
export function boundsReport(min,max,size){
  if(![...min,...max].every(x=>Number.isFinite(Math.fround(x))))throw Error('Unbounded scene.');
  return {min:min.map(round),max:max.map(round),size:size.map(round)};
}
let compiled;
async function compile(){
  const compressed=Uint8Array.from(atob(pixels),c=>c.charCodeAt(0));
  const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate'));
  return WebAssembly.compile(await new Response(stream).arrayBuffer());
}

export async function viewOf(bytes,doc,i){
  const offset=28+new DataView(bytes).getUint32(12,true);
  const v=doc.bufferViews[i],m=v.extensions?.EXT_meshopt_compression;
  const part=m??v,raw=new Uint8Array(bytes,offset+(part.byteOffset??0),part.byteLength);
  const data=m?await MeshoptDecoder.decodeGltfBufferAsync(m.count,m.byteStride,raw,m.mode,m.filter):raw;
  return new DataView(data.buffer,data.byteOffset,data.byteLength);
}

export async function decodeImages(bytes,doc,views){
  const out=[];
  if(!doc.images?.length)return out;
  check(doc.images.length<=256);
  const wasm=(await WebAssembly.instantiate(await (compiled??=compile()))).exports;
  let budget=33554432;
  for(const {bufferView,mimeType} of doc.images){
    const v=views?.[bufferView]??await viewOf(bytes,doc,bufferView);
    const length=imageContainer(v,mimeType);
    const start=wasm.reserve(length);
    check(start);
    new Uint8Array(wasm.memory.buffer,start,length).set(new Uint8Array(v.buffer,v.byteOffset,length));
    const ptr=wasm.pixels(budget);
    check(ptr);
    const n=wasm.length()-8,tail=new DataView(wasm.memory.buffer,ptr+n,8);
    const width=tail.getUint32(0,true),height=tail.getUint32(4,true);
    check(width*height*4===n);
    budget-=width*height;
    const rgba=new Uint8Array(wasm.memory.buffer,ptr,n).slice();
    out.push({mimeType,width,height,rgba,rgbaSHA256:await hash(rgba)});
  }
  return out;
}

function sampler({wrapS=10497,wrapT=10497,magFilter=9729,minFilter=9987}){
  check([wrapS,wrapT].every(x=>[10497,33071,33648].includes(x))&&
    [9728,9729].includes(magFilter)&&[9728,9729,9984,9985,9986,9987].includes(minFilter));
  return {wrapS,wrapT,magFilter,minFilter};
}
function wrap(x,n,mode){
  if(mode===33071)return Math.max(0,Math.min(n-1,x));
  const y=((x%(2*n))+2*n)%(2*n);
  return mode===33648?Math.min(y,2*n-1-y):y%n;
}
const linear=x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4;
function sample({rgba,width,height},{scale,offset,rotation,wrapS,wrapT,magFilter,srgb}){
  const s=Math.sin(rotation),c=Math.cos(rotation);
  const x=width*(offset[0]+(scale[0]*c-scale[1]*s)/2);
  const y=height*(offset[1]+(scale[0]*s+scale[1]*c)/2);
  check(Math.abs(x)<4.5e15&&Math.abs(y)<4.5e15);
  const texel=(u,v,k)=>{
    const i=wrap(v,height,wrapT)*width+wrap(u,width,wrapS);
    const value=rgba[i*4+k]/255;
    return srgb&&k<3?linear(value):value;
  };
  const a=Math.floor(x-.5),b=Math.floor(y-.5),u=x-.5-a,v=y-.5-b;
  return [0,1,2,3].map(k=>{
    if(magFilter===9728)return texel(Math.floor(x),Math.floor(y),k);
    const row=j=>(1-u)*texel(a,j,k)+u*texel(a+1,j,k);
    return (1-v)*row(b)+v*row(b+1);
  });
}

function material(doc,images,m,index){
  check(record(m));
  const {name='',alphaMode='OPAQUE',alphaCutoff=.5,doubleSided=false,emissiveFactor=[0,0,0],
    pbrMetallicRoughness:p={}}=m;
  check(record(p));
  const {baseColorFactor=[1,1,1,1],metallicFactor=1,roughnessFactor=1}=p;
  const unlit=m.extensions?.KHR_materials_unlit!==undefined;
  const {emissiveStrength=1}=m.extensions?.KHR_materials_emissive_strength??{};
  const {strength:occlusionStrength=1}=m.occlusionTexture??{};
  const {scale:normalScale=1}=m.normalTexture??{};
  check(typeof name==='string'&&typeof doubleSided==='boolean'&&['OPAQUE','MASK','BLEND'].includes(alphaMode)&&
    Number.isFinite(alphaCutoff)&&alphaCutoff>=0&&Number.isFinite(emissiveStrength)&&emissiveStrength>=0&&
    Number.isFinite(normalScale)&&[metallicFactor,roughnessFactor,occlusionStrength].every(unit)&&
    Array.isArray(baseColorFactor)&&baseColorFactor.length===4&&baseColorFactor.every(unit)&&
    Array.isArray(emissiveFactor)&&emissiveFactor.length===3&&emissiveFactor.every(unit));
  const maps={};
  function read(key,obj,srgb=false,fallback=[1,1,1,1]){
    const t=obj[key];
    if(t===undefined)return fallback;
    const texture=doc.textures[t.index],image=texture.source;
    const {KHR_texture_transform:transform={}}=t.extensions??{};
    const {offset=[0,0],scale=[1,1],rotation=0,texCoord=t.texCoord===undefined?0:t.texCoord}=transform;
    check(record(transform)&&pair(scale)&&pair(offset)&&Number.isFinite(rotation)&&coord(texCoord)&&
      (t.texCoord===undefined||coord(t.texCoord)));
    const settings=texture.sampler===undefined?{}:doc.samplers[texture.sampler];
    maps[key]={index:t.index,image,texCoord,offset,scale,rotation,...sampler(settings),srgb};
    return sample(images[image],maps[key]);
  }
  const base=read('baseColorTexture',p,true).map((v,k)=>v*baseColorFactor[k]);
  const mr=read('metallicRoughnessTexture',p),em=read('emissiveTexture',m,true),ao=read('occlusionTexture',m);
  const n=read('normalTexture',m,false,[.5,.5,1,1]);
  const xyz=[(2*n[0]-1)*normalScale,(2*n[1]-1)*normalScale,2*n[2]-1];
  const len=Math.sqrt(xyz.reduce((v,x)=>v+x*x,0));
  const emissive=emissiveFactor.map((x,i)=>round(x*emissiveStrength*em[i]));
  check(Number.isFinite(len)&&emissive.every(Number.isFinite));
  if(alphaMode==='OPAQUE')base[3]=1;
  const lit=unlit?null:{metallic:round(metallicFactor*mr[2]),roughness:round(roughnessFactor*mr[1]),
    occlusion:round(1+occlusionStrength*(ao[0]-1)),normal:xyz.map(x=>round(x/(len||1))),emissive};
  return {index,name,unlit,doubleSided,alphaMode,alphaCutoff,baseColorFactor,metallicFactor,roughnessFactor,
    normalScale,occlusionStrength,emissiveFactor,emissiveStrength,maps,
    sample:{baseColor:base.map(round),discard:alphaMode==='MASK'&&base[3]<alphaCutoff,lit}};
}

export async function surfaces(bytes,doc,views){
  const declared=doc.materials??[];
  check(Array.isArray(declared)&&declared.length<=1024);
  for(const s of doc.samplers??[]){check(record(s));sampler(s);}
  const images=await decodeImages(bytes,doc,views);
  const materials=declared.map((m,i)=>material(doc,images,m,i));
  if(doc.meshes.some(m=>m.primitives?.some(p=>p.material===undefined)))materials.push(material(doc,images,{},null));
  return {images:images.map(({rgba,...info})=>info),materials};
}
