import * as T from 'three';
import {GLTFLoader} from '../vendor/three/loaders/GLTFLoader.js';
import {DRACOLoader} from '../vendor/three/loaders/DRACOLoader.js';
import {MeshoptDecoder} from '../vendor/meshopt_decoder.module.js';
import {wrapper,wasm} from '../vendor/draco.js';

// Three r169 normally loads these by URL. Supply both before creating its
// blob worker, including in file:// builds and with the network disabled.
class LocalDraco extends DRACOLoader {
  async _loadLibrary(name){
    if(name==='draco_wasm_wrapper.js')return wrapper;
    if(name==='draco_decoder.wasm')return Uint8Array.from(atob(wasm),c=>c.charCodeAt(0)).buffer;
    throw Error('The local Draco decoder needs WebAssembly.');
  }
}
export async function decode(bytes,info){
  const manager=new T.LoadingManager();
  manager.setURLModifier(url=>{
    if(!url.startsWith('blob:'))throw Error('Model references external data.');
    return url;
  });
  let failedImage=false,timer;
  manager.onError=()=>{failedImage=true;};
  const loader=new GLTFLoader(manager);
  if(info.meshopt){
    if(!MeshoptDecoder.supported)throw Error('Meshopt needs WebAssembly.');
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  const draco=info.draco?new LocalDraco(manager).setWorkerLimit(2):null;
  if(draco)loader.setDRACOLoader(draco);
  try{
    const parsed=loader.parseAsync(bytes,'');
    const result=draco?await Promise.race([parsed,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('Draco decoding timed out.')),30000);
    })]):await parsed;
    if(failedImage)throw Error('An embedded image could not be decoded.');
    return result;
  }finally{
    clearTimeout(timer);
    draco?.dispose();
  }
}
