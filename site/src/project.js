import {readWorld} from './world.js';
import {defaultSeed,validSeed} from './terrain.js';
import {defaults,scenes,validate,handlingLimits} from './sim.js';
import {effects,bank,validateSound} from './audio.js';

export const limits={
  model:[0,2],paint:[0,4],coat:[0,4],...handlingLimits,
  speed:[60,175],response:[40,160],thrust:[40,180],jump:[50,160],
  sun:[0,200],fill:[0,200],haze:[0,100],resolution:[50,125],
  sens:[25,200],walk:[60,160],strafe:[0,180]
};
const options={
  time:['Daylight','Sunset','Twilight'],gun:['Swift S6','F-03 Driver'],sight:['Blade','Arch'],
  stock:['Loop','Fin'],asset:['Loadout','Kite']
};
const ids=[...Object.keys(scenes),'studio','editor'];
export const opts=id=>({...defaults,...(id==='sky'?{terrain:false,seed:defaultSeed}:{}),time:id==='sky'?'Daylight':id==='flag'?'Twilight':'Sunset'});
const format='3dlab.project/1';
function settings(input){
  const out={};
  for(const [key,base] of Object.entries(defaults)){
    const v=input?.[key];
    if(typeof base==='number'){
      const [lo,hi]=limits[key];
      if(!Number.isInteger(v)||v<lo||v>hi)throw Error('Invalid setting · '+key);
    }else if(typeof base==='boolean'?typeof v!=='boolean':!options[key].includes(v)){
      throw Error('Invalid option · '+key);
    }
    out[key]=v;
  }
  return out;
}
export function readProject(doc){
  if(doc?.format!==format||!ids.includes(doc.scene))throw Error('Choose a 3D Lab project JSON.');
  const map=validate(doc.map);
  const config=Object.fromEntries(ids.map(id=>[id,settings(doc.config?.[id])]));
  const {seed=defaultSeed,terrain=false}=doc.config.sky;
  if(!validSeed(seed)||typeof terrain!=='boolean')throw Error('Invalid terrain settings');
  Object.assign(config.sky,{seed,terrain});
  const {detail}=doc.config.sky;
  if(detail!==undefined){
    if(!['reference','low','medium','high'].includes(detail))throw Error('Invalid terrain detail');
    config.sky.detail=detail;
  }
  const sounds=Object.fromEntries(Object.keys(effects).map(k=>[k,validateSound(doc.sounds?.[k])]));
  const result={format,scene:doc.scene,map,config,sounds};
  if(doc.world!==undefined)result.world=readWorld(map.rows,doc.world);
  return result;
}
export function project(scene,map,current,world=[]){
  const config=Object.fromEntries(ids.map(id=>[id,{...(current[id]||opts(id))}]));
  // A local file is never serialised as a path or silently reopened.
  if(config.studio.asset==='Imported GLB')config.studio.asset='Loadout';
  return readProject({format,scene,map,config,sounds:bank,world:world.length?world:undefined});
}
