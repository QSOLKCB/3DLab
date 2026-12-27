import * as T from 'three';
import {GLTFLoader} from '../vendor/three/loaders/GLTFLoader.js';
import {inspectGLB,maxBytes} from './glb.js';
import {asset,weapon,vec,dispose} from './art.js';

let imported;
export const hasModel=()=>!!imported;
export const modelName=o=>o.asset==='Imported GLB'?imported?.name:o.asset==='Kite'?'Kite':o.gun;
export async function openModel(file,isCurrent){
  if(file.size>maxBytes)throw Error('Maximum GLB size is 32 MiB.');
  const bytes=await file.arrayBuffer();
  inspectGLB(bytes);
  const manager=new T.LoadingManager();
  manager.setURLModifier(url=>{
    if(!url.startsWith('blob:'))throw Error('Model references external data.');
    return url;
  });
  let failedImage=false;
  manager.onError=()=>{failedImage=true;};
  const {scene}=await new GLTFLoader(manager).parseAsync(bytes,'');
  if(failedImage){dispose(scene);throw Error('An embedded image could not be decoded.');}
  if(!isCurrent()){dispose(scene);return false;}
  // The software renderer reads packed float triplets. Copy strided positions
  // once, leaving UVs, colours and alpha available for export.
  const seen=new Set();
  scene.traverse(n=>{
    if(n.isLight||n.isCamera||n.isInstancedMesh)throw Error('Choose a file containing only static geometry.');
    if(!n.isMesh)return;
    n.castShadow=n.receiveShadow=true;
    const g=n.geometry,p=g.attributes.position;
    if(seen.has(g))return;
    seen.add(g);
    const xyz=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++){
      xyz[i*3]=p.getX(i);xyz[i*3+1]=p.getY(i);xyz[i*3+2]=p.getZ(i);
    }
    if(!xyz.every(Number.isFinite)||g.index?.array.some(i=>i>=p.count))throw Error('Invalid GLB geometry.');
    g.setAttribute('position',new T.BufferAttribute(xyz,3));
    g.computeBoundingBox();g.computeBoundingSphere();
    if(!g.attributes.normal)g.computeVertexNormals();
  });
  const dim=new T.Box3().setFromObject(scene,true).getSize(vec()).length();
  if(!Number.isFinite(dim)||dim<1e-7)throw Error('Empty or unbounded mesh.');
  if(imported)dispose(imported.scene);
  imported={scene,name:file.name.replace(/\.glb$/i,'').slice(0,48)};
  return true;
}
export async function studioModel(o){
  if(o.asset==='Kite')return asset('kite.glb');
  if(o.asset!=='Imported GLB')return weapon(o);
  if(!imported)throw Error('Open a model first.');
  const copy=imported.scene.clone(),geometries=new Map();
  copy.traverse(n=>{
    if(!n.isMesh)return;
    if(!geometries.has(n.geometry))geometries.set(n.geometry,n.geometry.clone());
    n.geometry=geometries.get(n.geometry);
    n.material=n.material.clone();
    for(const [key,value] of Object.entries(n.material))if(value?.isTexture)n.material[key]=value.clone();
  });
  return copy;
}
