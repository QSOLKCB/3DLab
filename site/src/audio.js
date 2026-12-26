import {payload} from '../vendor/demolab.js';
import {soundEngine} from '../vendor/engine.js';

const effects={drive:['engine',1000],shot:['blaster',174],rack:['machinery',310],ping:['impact',110],bump:['impact',362],air:['wind',1500]};
let ctx,master,prepared,loop,playing;
const buffers={};
async function prepare(){
  const bytes=Uint8Array.from(atob(payload),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const render=await soundEngine(await new Response(stream).arrayBuffer());
  for(const [name,[patch,duration_ms]] of Object.entries(effects)){
    const sound={kind:'noise',patch,duration_ms,layers:[]};
    if(name==='drive')sound.throttle=60;
    if(name==='ping')sound.layers=[{id:'pulse',source:'tone',hz:930,end_hz:1440,level:46,attack_pct:4,release_pct:96}];
    const recipe={format:'demolab.v1',name,seed:1983,cues:[{id:name,sound}]};
    const {json,wav}=render({op:'render',recipe});
    if(!json.ok)throw Error(JSON.stringify(json.error));
    buffers[name]=await ctx.decodeAudioData(wav.buffer);
  }
}
export function unlock(enabled){
  if(!enabled||!window.AudioContext)return;
  if(!ctx){
    ctx=new AudioContext();master=ctx.createGain();master.gain.value=.29;master.connect(ctx.destination);
    prepared=prepare().catch(e=>console.warn('Demolab effects unavailable',e));
  }
  ctx.resume().catch(()=>{});
}
export function cue(name){
  if(!ctx||!playing||!buffers[name])return;
  const src=ctx.createBufferSource();src.buffer=buffers[name];src.connect(master);
  src.loop=['air','drive'].includes(name);src.start();return src;
}
export async function mix(enabled,id){
  playing=enabled;
  if(loop){loop.stop();loop=null;}
  if(!enabled||!ctx)return;
  await prepared;
  if(!loop&&playing&&(id==='road'||id==='sky'))loop=cue(id==='road'?'drive':'air');
}
export function engine(speed){if(loop)loop.playbackRate.value=.66+speed*.027;}
