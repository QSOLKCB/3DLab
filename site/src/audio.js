// One local Demolab engine drives both the live effects and exported WAVs.
import {payload} from '../vendor/demolab.js';
import {soundEngine} from '../vendor/engine.js';

export const effects={
  drive:['Engine','engine',1000],air:['Slipstream','wind',1500],shot:['Shot','blaster',174],
  rack:['Reload','machinery',310],ping:['Checkpoint','impact',110],bump:['Barrier','impact',362]
};
const loops=new Set(['engine','machinery','wind','rain']);
const patches=['impact','blaster','footstep','thunder',...loops];
export const minimum=patch=>loops.has(patch)?250:20;
export function initialSound(name){
  const [,patch,duration]=effects[name];
  return {patch,duration,seed:1983,variation:0,throttle:60,tone:name==='ping',hz:930,end:1440};
}
export const bank=Object.fromEntries(Object.keys(effects).map(k=>[k,initialSound(k)]));
export function validateSound(input){
  const out={};
  if(!input||!patches.includes(input.patch)||typeof input.tone!=='boolean')throw Error('Invalid effect');
  for(const [key,lo,hi] of [['duration',minimum(input.patch),3000],['seed',1,9999],['variation',0,31],
    ['throttle',0,100],['hz',80,3200],['end',80,3200]]){
    if(!Number.isInteger(input[key])||input[key]<lo||input[key]>hi)throw Error('Invalid sound '+key);
    out[key]=input[key];
  }
  return {...out,patch:input.patch,tone:input.tone};
}
export function recipeFor(name,settings){
  const s=validateSound(settings);
  const sound={kind:'noise',patch:s.patch,duration_ms:s.duration,variation:s.variation,layers:[]};
  if(s.patch==='engine')sound.throttle=s.throttle;
  if(s.tone)sound.layers=[{id:'pulse',source:'tone',hz:s.hz,end_hz:s.end,level:46,attack_pct:4,release_pct:96}];
  return {format:'demolab.v1',name,seed:s.seed,cues:[{id:name,sound}]};
}

let ctx,master,ready,loop,preview,playing=false,session=0;
const buffers=new Map();
async function initialise(){
  const bytes=Uint8Array.from(atob(payload),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return soundEngine(await new Response(stream).arrayBuffer());
}
export async function synthesise(name,data){
  const recipe=recipeFor(name,data);
  const render=await (ready??=initialise());
  const {json,wav}=render({op:'render',recipe});
  if(!json.ok)throw Error(json.error.message);
  return {recipe,wav,stats:json.result};
}
export function unlock(enabled){
  if(!enabled||!window.AudioContext)return;
  if(!ctx){
    ctx=new AudioContext();master=ctx.createGain();master.gain.value=.29;master.connect(ctx.destination);
  }
  ctx.resume().catch(()=>{});
}
function bufferFor(name){
  const settings=bank[name];
  const saved=buffers.get(name);
  if(saved?.settings===settings)return saved.promise;
  const promise=synthesise(name,settings).then(({wav})=>ctx.decodeAudioData(wav.buffer));
  buffers.set(name,{settings,promise});
  return promise;
}
export function replaceSound(name,settings){
  bank[name]=validateSound(settings);
  buffers.delete(name);
}
export async function cue(name){
  if(!ctx||!playing)return;
  const ticket=session;
  try{
    const buffer=await bufferFor(name);
    if(ticket!==session||!playing)return;
    const src=ctx.createBufferSource();src.buffer=buffer;src.connect(master);
    if(name==='drive'||name==='air'){src.loop=true;loop=src;}
    src.start();
  }catch(e){console.warn('Demolab effects unavailable',e);}
}
export function mix(enabled,id){
  playing=enabled;session++;
  if(loop){loop.stop();loop=null;}
  if(!ctx)return;
  master.gain.setTargetAtTime(enabled?.29:0,ctx.currentTime,.01);
  if(enabled&&(id==='road'||id==='sky'))cue(id==='road'?'drive':'air');
}
export function engine(speed){if(loop)loop.playbackRate.value=.66+speed*.027;}
let previewId=0;
export function stopPreview(){
  previewId++;
  if(preview){preview.stop();preview=null;}
}
export async function audition(wav){
  unlock(true);
  if(!ctx)throw Error('Audio playback is unavailable in this browser');
  stopPreview();
  const ticket=previewId;
  const buffer=await ctx.decodeAudioData(wav.slice().buffer);
  if(ticket!==previewId)return;
  const gain=ctx.createGain();gain.gain.value=.29;gain.connect(ctx.destination);
  preview=ctx.createBufferSource();preview.buffer=buffer;preview.connect(gain);preview.start();
}

// Low-level stereo test through the same AudioContext and destination as the
// game. Finishing playback is a graph event. It cannot establish audibility.
export async function stereoCheck(){
  unlock(true);
  if(!ctx)throw Error('Web Audio unavailable');
  stopPreview();
  const ticket=previewId;
  await ctx.resume();
  if(ticket!==previewId)return null;
  const rate=ctx.sampleRate,buffer=ctx.createBuffer(2,Math.round(rate*1.6),rate);
  for(let channel=0;channel<2;channel++){
    const data=buffer.getChannelData(channel),start=Math.round((.15+channel*.76)*rate);
    const n=Math.round(.4*rate),hz=channel?760:510;
    for(let i=0;i<n;i++){
      const envelope=Math.min(1,i/(rate*.02),(n-i)/(rate*.05));
      data[start+i]=.08*envelope*Math.sin(2*Math.PI*hz*i/rate);
    }
  }
  const node=ctx.createBufferSource();
  preview=node;node.buffer=buffer;node.connect(ctx.destination);
  return new Promise(resolve=>{
    node.onended=()=>{
      node.disconnect();
      if(preview===node)preview=null;
      resolve(ticket===previewId?{sampleRate:rate,channels:ctx.destination.channelCount,completed:true}:null);
    };
    node.start();
  });
}
