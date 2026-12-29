// Retain the source rig, geometry, compression and material payload. Replace
// the animation list with a sampled edit, without touching the display mixer.
import {clone} from '../vendor/three/utils/SkeletonUtils.js';
import {readGLB,maxBytes} from './glb.js';
import {motionFor} from './motion.js';

function check(ok){
  if(!ok)throw Error('Cannot sample this clip. Check the interval, targets and size.');
}

export function editClip(entry,edit,from,to){
  const {bytes,animations,scene,nodeIds}=entry;
  const duration=(to-from)/edit.rate;
  check(from>=0&&to<=edit.duration&&duration>0&&duration<=60);
  const {doc}=readGLB(bytes),targets=new Map();
  for(const index of [edit.clip,edit.blend?.clip]){
    if(index===undefined)continue;
    for(const {target} of doc.animations[index].channels)
      targets.set(target.node+'.'+target.path,target);
  }
  const intervals=Math.ceil(duration*30),count=intervals+1;
  check(intervals>0);
  check(count*targets.size<=200000);
  const model=clone(scene),nodes=[],weights=[],owners=new WeakMap();
  let cursor=0;
  model.traverse(node=>{
    const id=nodeIds[cursor++];
    if(id!==undefined)nodes[id]=node;
    // Follow loader-created groups but stop ownership at each glTF node.
    const owner=id??owners.get(node.parent);
    owners.set(node,owner);
    if(node.morphTargetInfluences)weights[owner]??=node.morphTargetInfluences;
  });
  let components=0;
  const tracks=[...targets.values()].map(({node,path})=>{
    const object=nodes[node];
    check(object&&!doc.nodes[node].matrix);
    let values=object[{translation:'position',rotation:'quaternion',scale:'scale'}[path]];
    if(path==='weights'){
      values=weights[node];
      check(values?.length===doc.meshes[doc.nodes[node].mesh].primitives[0].targets.length);
    }
    const width=path==='weights'?values.length:path==='rotation'?4:3;
    components+=count*width;
    check(components<=1000000);
    return {node,path,values,width,data:new Float32Array(count*width)};
  });
  const time=new Float32Array(count),motion=motionFor(model,animations,entry.info,{nodeIds});
  try{
    motion.select(edit.clip,edit.blend);
    for(let i=0;i<count;i++){
      time[i]=duration*i/intervals;
      check(i===0||time[i]>time[i-1]);
      motion.seek(from+(to-from)*i/intervals);
      for(const {values,data,width,path} of tracks){
        if(path==='weights')data.set(values,i*width);
        else values.toArray(data,i*width);
      }
    }
  }finally{motion.dispose();}
  const offset=28+new DataView(bytes).getUint32(12,true);
  const payload=[new Uint8Array(bytes,offset)];
  let length=payload[0].length;
  function append(array,type,n,extra={}){
    check(array.every(Number.isFinite));
    const bufferView=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:array.byteLength})-1;
    payload.push(new Uint8Array(array.buffer));
    length+=array.byteLength;
    return doc.accessors.push({bufferView,componentType:5126,count:n,type,...extra})-1;
  }
  const input=append(time,'SCALAR',count,{min:[0],max:[time.at(-1)]});
  const clip={name:'Studio edit',channels:[],samplers:[]};
  for(const {node,path,width,data} of tracks){
    const output=path==='weights'?append(data,'SCALAR',data.length):append(data,'VEC'+width,count);
    const sampler=clip.samplers.push({input,output,interpolation:'LINEAR'})-1;
    clip.channels.push({target:{node,path},sampler});
  }
  doc.animations=[clip];
  doc.buffers[0].byteLength=length;
  const json=new TextEncoder().encode(JSON.stringify(doc)),size=Math.ceil(json.length/4)*4;
  check(28+size+length<=maxBytes);
  const file=new Uint8Array(28+size+length),view=new DataView(file.buffer);
  file.set(new Uint8Array(bytes,0,20));
  view.setUint32(8,file.length,true);
  view.setUint32(12,size,true);
  file.fill(32,20,20+size);
  file.set(json,20);
  view.setUint32(20+size,length,true);
  view.setUint32(24+size,0x004e4942,true);
  let start=28+size;
  for(const part of payload){file.set(part,start);start+=part.length;}
  readGLB(file.buffer);
  return file.buffer;
}
