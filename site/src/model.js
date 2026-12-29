import {previewMaterial} from './foundry.js';
import * as T from 'three';
import {clone} from '../vendor/three/utils/SkeletonUtils.js';
import {boundsReport,surfaces} from './surface.js';
import {readGLB} from './glb.js';
import {checkSizes,validatedPose} from './portable.js';
import {decode} from './decode.js';
import {asset,weapon,vec,dispose,source} from './art.js';

let library=[],imported;
export const models=()=>library;
export const selectedModel=()=>library.indexOf(imported);
export function selectModel(index){
  if(!library[index])throw Error('Missing model.');
  imported=library[index];
}
export function removeModel(){
  const index=selectedModel();
  if(index<0)return;
  dispose(imported.scene);
  library.splice(index,1);
  imported=library[Math.min(index,library.length-1)];
}
export const hasModel=()=>!!imported;
export const modelName=o=>o.asset==='Imported GLB'?imported?.name:o.asset==='Kite'?'Kite':o.gun;
export const examples={
  iris:'Iris · Cutout',
  lift:'Lift · Rig + morph','lift-packed':'Lift · Meshopt',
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
function checkPose(pose,animations,scene){
  if(pose==null)return null;
  let count=0;
  scene.traverse(n=>{count+=n.morphTargetInfluences?.length||0;});
  return validatedPose(pose,animations.map(c=>c.duration),count);
}

// Validate and decode the entire selection before committing any changes.
// A later import or a scene switch can cancel work in progress.
export async function openModels(inputs,selected,append,isCurrent){
  const previous=append?library:[];
  checkSizes([...previous.map(m=>m.bytes.byteLength),...inputs.map(m=>m.size??m.bytes.byteLength)]);
  const pending=[];
  let triangles=previous.reduce((n,m)=>n+m.info.triangles,0);
  try{
    for(const input of inputs){
      if(!isCurrent())return false;
      const file=input instanceof File;
      const bytes=file?await input.arrayBuffer():input.bytes;
      const name=file?input.name.replace(/\.glb$/i,'').replace(/[\\/\x00-\x1f\x7f]/g,'_').trim().slice(0,128)||'Model':input.name;
      const {info,doc}=readGLB(bytes);
      triangles+=info.triangles;
      if(triangles>1500000)throw Error('Combined models exceed 1,500,000 triangles.');
      Object.assign(info,await surfaces(bytes,doc));
      const {scene,animations,parser}=await decode(bytes,info);
      // Instances can share the loader's mesh association. Resolve only
      // reachable nodes by identity, before cloning loses object references.
      const ids=new Map(),nodeIds=[];
      async function identify(i){
        ids.set(await parser.getDependency('node',i),i);
        await Promise.all((doc.nodes[i].children??[]).map(identify));
      }
      await Promise.all(doc.scenes[0].nodes.map(identify));
      scene.traverse(node=>nodeIds.push(ids.get(node)));
      const item={name,bytes,scene,animations,info,nodeIds};
      pending.push(item);
      checkModel(scene,animations,info);
      item.pose=checkPose(file?null:input.pose,animations,scene);
      const box=new T.Box3().setFromObject(scene,true);
      item.dimensions=box.getSize(vec()).toArray();
      info.bounds=boundsReport(box.min.toArray(),box.max.toArray(),item.dimensions);
    }
    if(!isCurrent())return false;
    if(!append)for(const old of library)dispose(old.scene);
    library=[...previous,...pending];
    imported=pending[selected];
    pending.length=0;
    return true;
  }finally{
    for(const item of pending)dispose(item.scene);
  }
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
    n.material=previewMaterial(n.material);
    for(const [key,value] of Object.entries(n.material))if(value?.isTexture)n.material[key]=value.clone();
  });
  model.updateMatrixWorld(true);
  return {model,info,animations,bytes,entry:imported};
}
