// Lossless per-view encoding of the Blender fixture. Leave sparse and index
// streams intact to preserve vertex order and exact triangle comparisons.
import {resolve} from 'node:path';
import {MeshoptDecoder} from '../site/vendor/meshopt_decoder.module.js';
const {MeshoptEncoder}=await import(resolve(Bun.argv[2]));
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready]);
const file=Buffer.from(await Bun.file('site/media/lift.glb').arrayBuffer());
const end=20+file.readUInt32LE(12),doc=JSON.parse(file.subarray(20,end));
const ext='EXT_meshopt_compression',chunks=[];
let length=0,decoded=0;
function write(data){
  const byteOffset=length,padding=(-data.length)&3;
  chunks.push(data,Buffer.alloc(padding));
  length+=data.length+padding;
  return {buffer:0,byteOffset,byteLength:data.length};
}
for(const [i,view] of doc.bufferViews.entries()){
  const start=end+8+(view.byteOffset??0),raw=file.subarray(start,start+view.byteLength);
  const a=doc.accessors.find(a=>a.bufferView===i);
  const stride=raw.length/a?.count;
  if(!a||view.target===34963||!Number.isInteger(stride)||stride%4){
    Object.assign(view,write(raw));
    continue;
  }
  const mode='ATTRIBUTES',packed=MeshoptEncoder.encodeGltfBuffer(raw,a.count,stride,mode);
  const check=new Uint8Array(raw.length);
  MeshoptDecoder.decodeGltfBuffer(check,a.count,stride,packed,mode);
  if(!raw.equals(check))throw Error('Changed buffer view '+i);
  view.buffer=1;view.byteOffset=decoded;decoded+=raw.length;
  view.extensions={[ext]:{...write(packed),mode,count:a.count,byteStride:stride}};
}
doc.buffers=[{byteLength:length},{byteLength:decoded,extensions:{[ext]:{fallback:true}}}];
for(const key of ['extensionsUsed','extensionsRequired'])(doc[key]??=[]).push(ext);
const json=Buffer.from(JSON.stringify(doc)),pad=Buffer.alloc(-json.length&3,32);
const word=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;};
const size=json.length+pad.length;
const out=Buffer.concat([file.subarray(0,8),word(28+size+length),word(size),Buffer.from('JSON'),
  json,pad,word(length),word(0x004e4942),...chunks]);
await Bun.write('site/media/lift-packed.glb',out);
console.log(file.length,out.length);
