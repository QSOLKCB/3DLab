import * as T from 'three';
import {clone} from '../vendor/three/utils/SkeletonUtils.js';
import {inspectGLB,maxBytes} from './glb.js';
import {decode} from './decode.js';
import {asset,weapon,vec,dispose,source} from './art.js';

let imported;
export const hasModel=()=>!!imported;
export const modelName=o=>o.asset==='Imported GLB'?imported?.name:o.asset==='Kite'?'Kite':o.gun;
export const examples={
  animation:'Rotor · Animation',skin:'Coupling · Skin',morph:'Bellows · Morph',
  draco:'Rotor · Draco',meshopt:'Rotor · Meshopt'
};
export async function exampleFile(key){
  if(!Object.hasOwn(examples,key))throw Error('Unknown example.');
  const response=await fetch(source(key+'.glb'));
  if(!response.ok)throw Error('Example unavailable.');
  return new File([await response.arrayBuffer()],examples[key]+'.glb');
}
function checkModel(scene,clips,info){
  if(clips.length!==info.clips)throw Error('Incomplete animation data.');
  for(const clip of clips){
    if(!clip.tracks.length||!Number.isFinite(clip.duration))throw Error('Invalid animation clip.');
    for(const track of clip.tracks){
      if(!track.times.every((t,i)=>Number.isFinite(t)&&t>=0&&(!i||t>track.times[i-1]))||
        !track.values.every(Number.isFinite))throw Error('Invalid animation keys.');
    }
  }
  const seen=new Set();
  let vertices=0,triangles=0;
  scene.traverse(n=>{
    if(n.isLight||n.isCamera||n.isInstancedMesh)throw Error('Choose meshes without lights, cameras or instances.');
    // GLTFLoader targets unnamed animated nodes by UUID. Give the clone
    // a matching binding name even though it will receive a new UUID.
    if(!n.name)n.name=n.uuid;
    if(!n.isMesh)return;
    n.castShadow=n.receiveShadow=true;
    const g=n.geometry,p=g.attributes.position;
    vertices+=p.count;triangles+=(g.index?.count??p.count)/3;
    if(vertices>info.vertices||triangles>info.triangles)throw Error('Decoded geometry exceeds its declared size.');
    if(n.isSkinnedMesh){
      const skin=g.attributes.skinIndex,weights=g.attributes.skinWeight,bones=n.skeleton.bones;
      if(!bones.length||bones.some(bone=>!bone))throw Error('Incomplete skeleton.');
      for(let i=0;i<p.count;i++)for(let j=0;j<4;j++){
        const joint=skin.getComponent(i,j),w=weights.getComponent(i,j);
        if(!Number.isInteger(joint)||joint<0||joint>=bones.length||!Number.isFinite(w)||w<0)throw Error('Invalid skin weights or joints.');
      }
    }
    if(n.isSkinnedMesh||n.morphTargetInfluences)n.frustumCulled=false;
    if(seen.has(g))return;
    seen.add(g);
    // Pack strided or quantized positions for both renderers.
    const xyz=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++){
      xyz[i*3]=p.getX(i);xyz[i*3+1]=p.getY(i);xyz[i*3+2]=p.getZ(i);
    }
    if(!xyz.every(Number.isFinite)||g.index?.array.some(i=>i>=p.count))throw Error('Invalid GLB geometry.');
    g.setAttribute('position',new T.BufferAttribute(xyz,3));
    g.computeBoundingBox();g.computeBoundingSphere();
    if(!g.attributes.normal)g.computeVertexNormals();
  });
  if(vertices!==info.vertices||triangles!==info.triangles)throw Error('Decoded mesh counts differ from the manifest.');
  scene.updateMatrixWorld(true);
  const dim=new T.Box3().setFromObject(scene,true).getSize(vec()).length();
  if(!Number.isFinite(dim)||dim<1e-7)throw Error('Empty or unbounded mesh.');
}
export async function openModel(file,isCurrent){
  if(file.size>maxBytes)throw Error('Maximum GLB size is 32 MiB.');
  const bytes=await file.arrayBuffer(),info=inspectGLB(bytes);
  const {scene,animations}=await decode(bytes,info);
  if(!isCurrent()){dispose(scene);return false;}
  try{checkModel(scene,animations,info);}
  catch(e){dispose(scene);throw e;}
  if(imported)dispose(imported.scene);
  imported={scene,animations,info,bytes,name:file.name.replace(/\.glb$/i,'').slice(0,48)};
  return true;
}
export async function studioModel(o){
  if(o.asset==='Kite')return {model:await asset('kite.glb')};
  if(o.asset!=='Imported GLB')return {model:await weapon(o)};
  if(!imported)throw Error('Open a model first.');
  const {scene,info,animations,bytes}=imported;
  const model=clone(scene),geometries=new Map();
  model.traverse(n=>{
    if(!n.isMesh)return;
    if(!geometries.has(n.geometry))geometries.set(n.geometry,n.geometry.clone());
    n.geometry=geometries.get(n.geometry);
    n.material=n.material.clone();
    for(const [key,value] of Object.entries(n.material))if(value?.isTexture)n.material[key]=value.clone();
  });
  model.updateMatrixWorld(true);
  return {model,info,animations,bytes};
}
