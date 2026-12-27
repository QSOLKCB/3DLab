// Regenerate the five original studio samples with Bun and two local, build-only encoders.
// See docs/SOURCES.md for the pinned input archives.
import * as T from '../site/vendor/three/three.module.min.js';
import {resolve,dirname} from 'node:path';
if(Bun.argv.length!==4)throw Error('Pass paths to draco_encoder.js and meshopt_encoder.module.js');
const draco=(await import(resolve(Bun.argv[2]))).default();
const decoder=await (await import(resolve(dirname(Bun.argv[2]),'draco_decoder.js'))).default();
const {MeshoptEncoder}=await import(resolve(Bun.argv[3]));
await MeshoptEncoder.ready;
const DRACO='KHR_draco_mesh_compression',MESHOPT='EXT_meshopt_compression';
const orange=0xff541b,pearl=0xebe5d4,steel=0x687f9b,carbon=0x202b3c,cyan=0x54f6fe;
function geometry(){
  const p=[],c=[],idx=[];
  function part(shape,tint,x=0,y=0,z=0,roll=0){
    const start=p.length/3;
    shape.translate(x,y,z).rotateZ(roll);
    const color=new T.Color(tint);
    const v=shape.attributes.position;
    for(let i=0;i<v.count;i++){
      p.push(v.getX(i),v.getY(i),v.getZ(i));c.push(...color.toArray());
    }
    for(const i of shape.index.array)idx.push(start+i);
  }
  function finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setIndex(idx);g.computeVertexNormals();
    return {POSITION:g.attributes.position.array,NORMAL:g.attributes.normal.array,
      COLOR_0:new Float32Array(c),indices:new Uint16Array(idx)};
  }
  return {part,finish};
}
function rotor(){
  const {part,finish}=geometry();
  const cylinder=(r,d)=>new T.CylinderGeometry(r,r,d,32).rotateX(Math.PI/2);
  part(cylinder(.46,.55),carbon);
  part(cylinder(.35,.61),orange);
  part(cylinder(.24,.64),pearl);
  part(cylinder(.19,.68),carbon);
  part(cylinder(.095,.71),cyan);
  for(let i=0;i<9;i++){
    const a=i*2*Math.PI/9;
    part(new T.BoxGeometry(.32,1.03,.13).rotateY(.42).rotateZ(.26),i===0?orange:pearl,0,.85,0,a);
    part(new T.BoxGeometry(.32,.13,.15).rotateY(.42).rotateZ(.26),i===0?pearl:orange,-.104,1.26,0,a);
    part(cylinder(.042,.64),steel,0,.29,0,a);
  }
  part(new T.TorusGeometry(1.42,.068,8,48),steel);
  return finish();
}
function bellows(){
  const {part,finish}=geometry();
  for(let i=-8;i<=8;i++){
    part(new T.CylinderGeometry(.32,.32,.143,16),carbon,0,i*.14);
    part(new T.TorusGeometry(.337,.046,6,24).rotateX(Math.PI/2),i%4===0?orange:steel,0,i*.14);
  }
  for(const s of [-1,1]){
    part(new T.CylinderGeometry(.47,.47,.16,12),pearl,0,1.24*s);
    part(new T.CylinderGeometry(.41,.41,.06,12),orange,0,1.35*s);
    part(new T.CylinderGeometry(.27,.27,.08,16),carbon,0,1.4*s);
    part(new T.CylinderGeometry(.17,.17,.08,16),cyan,0,1.42*s);
  }
  return finish();
}
function compress(data){
  const m=new draco.Mesh(),enc=new draco.Encoder(),b=new draco.MeshBuilder(),out=new draco.DracoInt8Array();
  const attrs={};
  for(const [key,semantic] of [['POSITION',draco.POSITION],['NORMAL',draco.NORMAL],['COLOR_0',draco.COLOR]]){
    attrs[key]=b.AddFloatAttributeToMesh(m,semantic,data[key].length/3,3,data[key]);
  }
  b.AddFacesToMesh(m,data.indices.length/3,data.indices);
  // The encoder may merge vertices. Record the actual decoded count below.
  enc.SetEncodingMethod(draco.MESH_SEQUENTIAL_ENCODING);
  enc.SetSpeedOptions(5,5);
  enc.SetAttributeQuantization(draco.POSITION,14);
  enc.SetAttributeQuantization(draco.NORMAL,10);
  enc.SetAttributeQuantization(draco.COLOR,10);
  const n=enc.EncodeMeshToDracoBuffer(m,out);
  if(n<=0)throw Error('Draco encoding failed');
  const bytes=Uint8Array.from({length:n},(_,i)=>out.GetValue(i));
  for(const object of [m,enc,b,out])draco.destroy(object);
  const dec=new decoder.Decoder(),mesh=new decoder.Mesh();
  const status=dec.DecodeArrayToMesh(new Int8Array(bytes.buffer),bytes.length,mesh);
  if(!status.ok()||mesh.num_faces()*3!==data.indices.length)throw Error('Invalid Draco output');
  const points=mesh.num_points();
  decoder.destroy(mesh);decoder.destroy(dec);
  return {attrs,bytes,points};
}
function fixture(kind){
  const data=['skin','morph'].includes(kind)?bellows():rotor();
  const prim={attributes:{},material:0},node={name:'Assembly',mesh:0},mesh={primitives:[prim]};
  const doc={asset:{version:'2.0',generator:'3D Lab'},scene:0,scenes:[{nodes:[0]}],
    nodes:[node],meshes:[mesh],materials:[{pbrMetallicRoughness:{metallicFactor:.12,roughnessFactor:.5}}],
    accessors:[],bufferViews:[],buffers:[{byteLength:0}]};
  const chunks=[];
  let encodedCount;
  function write(bytes){
    const byteOffset=doc.buffers[0].byteLength;
    const chunk=Buffer.alloc(Math.ceil(bytes.byteLength/4)*4);
    chunk.set(bytes);chunks.push(chunk);doc.buffers[0].byteLength+=chunk.length;
    return {buffer:0,byteOffset,byteLength:bytes.byteLength};
  }
  function accessor(array,type,bounds=false){
    const size={SCALAR:1,VEC3:3,VEC4:4,MAT4:16}[type],count=array.length/size;
    const a={componentType:array instanceof Uint16Array?5123:5126,type,count};
    if(bounds){
      a.min=Array(size).fill(Infinity);a.max=Array(size).fill(-Infinity);
      array.forEach((v,i)=>{const k=i%size;a.min[k]=Math.min(a.min[k],v);a.max[k]=Math.max(a.max[k],v);});
    }
    if(kind==='draco'&&type==='VEC3')a.count=encodedCount;
    if(kind!=='draco'){
      const raw=new Uint8Array(array.buffer);
      let view;
      if(kind==='meshopt'){
        const byteStride=raw.length/count,mode=size===1?'TRIANGLES':'ATTRIBUTES';
        const packed=MeshoptEncoder.encodeGltfBuffer(raw,count,byteStride,mode);
        view={buffer:1,byteOffset:doc.buffers[1].byteLength,byteLength:raw.length,
          extensions:{[MESHOPT]:{...write(packed),count,byteStride,mode}}};
        doc.buffers[1].byteLength+=raw.length;
      }else view=write(raw);
      a.bufferView=doc.bufferViews.push(view)-1;
    }
    return doc.accessors.push(a)-1;
  }
  if(kind==='draco'){
    const {attrs,bytes,points}=compress(data);
    encodedCount=points;
    prim.extensions={[DRACO]:{attributes:attrs,bufferView:doc.bufferViews.push(write(bytes))-1}};
    doc.extensionsUsed=doc.extensionsRequired=[DRACO];
  }else if(kind==='meshopt'){
    doc.extensionsUsed=doc.extensionsRequired=[MESHOPT];
    doc.buffers.push({byteLength:0,extensions:{[MESHOPT]:{fallback:true}}});
  }
  for(const key of ['POSITION','NORMAL','COLOR_0'])prim.attributes[key]=accessor(data[key],'VEC3',key==='POSITION');
  prim.indices=accessor(data.indices,'SCALAR');
  const times=new Float32Array([0,.5,1,1.5,2]);
  function clip(name,id,path,values,interpolation='LINEAR'){
    doc.animations??=[];
    const output=accessor(new Float32Array(values),path==='rotation'?'VEC4':'SCALAR');
    doc.animations.push({name,samplers:[{input:accessor(times,'SCALAR',true),output,interpolation}],
      channels:[{sampler:0,target:{node:id,path}}]});
  }
  const rotations=angles=>angles.flatMap(a=>[0,0,Math.sin(a/2),Math.cos(a/2)]);
  if(kind==='animation'){
    clip('Revolution',0,'rotation',rotations([0,Math.PI/2,Math.PI,1.5*Math.PI,2*Math.PI]));
    clip('Index stop',0,'rotation',rotations([0,1,2,1,0]),'STEP');
  }
  if(kind==='skin'){
    const count=data.POSITION.length/3,joints=new Uint16Array(count*4),weights=new Float32Array(count*4);
    for(let i=0;i<count;i++){
      weights[4*i+1]=T.MathUtils.clamp(.5+data.POSITION[3*i+1],0,1);
      if(weights[4*i+1]>0)joints[4*i+1]=1;
      weights[4*i]=1-weights[4*i+1];
    }
    prim.attributes.JOINTS_0=accessor(joints,'VEC4');
    prim.attributes.WEIGHTS_0=accessor(weights,'VEC4');
    doc.nodes.push({name:'Anchor',children:[2]},{name:'Coupling'});
    doc.scenes[0].nodes.push(1);node.skin=0;
    const identity=new T.Matrix4().toArray();
    doc.skins=[{joints:[1,2],skeleton:1,inverseBindMatrices:accessor(new Float32Array([...identity,...identity]),'MAT4')}];
    clip('Flex',2,'rotation',rotations([0,1,0,-1,0]));
  }
  if(kind==='morph'){
    const delta=data.POSITION.map((v,i)=>i%3===1?-.54*v:Math.abs(data.POSITION[i-i%3+1])<1.16?.38*v:0);
    mesh.weights=[0];mesh.extras={targetNames:['Compression']};
    prim.targets=[{POSITION:accessor(delta,'VEC3',true)}];
    clip('Hydraulics',0,'weights',[0,.25,1,.25,0]);
  }
  const json=Buffer.from(JSON.stringify(doc)),padded=Buffer.alloc(Math.ceil(json.length/4)*4,32);
  padded.set(json);
  const bin=Buffer.concat(chunks),word=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;};
  return Buffer.concat([Buffer.from('glTF'),word(2),word(28+padded.length+bin.length),
    word(padded.length),Buffer.from('JSON'),padded,word(bin.length),word(0x004e4942),bin]);
}
for(const kind of ['animation','skin','morph','draco','meshopt']){
  const bytes=fixture(kind);
  await Bun.write('site/media/'+kind+'.glb',bytes);console.log(kind,bytes.length);
}
