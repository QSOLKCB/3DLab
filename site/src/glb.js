// The browser accepts static, self-contained glTF 2.0 binary models.
// Inspect the manifest before passing any local data to GLTFLoader.
export const maxBytes=32*1024*1024;
function check(ok,reason){if(!ok)throw Error(reason);}
export function inspectGLB(bytes){
  check(bytes instanceof ArrayBuffer&&bytes.byteLength>=28&&bytes.byteLength<=maxBytes,'Choose a GLB up to 32 MiB.');
  const v=new DataView(bytes),u32=i=>v.getUint32(i,true);
  check(u32(0)===0x46546c67&&u32(4)===2&&u32(8)===bytes.byteLength,'Expected a complete GLB 2.0 file.');
  const end=u32(12)+20;
  check(u32(16)===0x4e4f534a&&end<=bytes.byteLength-8&&end%4===0&&end<=4194304,'Invalid or oversized GLB manifest.');
  check(u32(end+4)===0x004e4942&&end+8+u32(end)===bytes.byteLength,'Expected one embedded binary chunk.');
  const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(bytes,20,end-20)),(k,val)=>{
    check(k!=='uri'&&k!=='url','Only embedded GLB data is allowed. Pack textures into the file.');
    check(!['__proto__','constructor','prototype'].includes(k),'Invalid metadata key.');
    return val;
  });
  const length=doc.buffers?.[0]?.byteLength;
  check(doc.asset?.version==='2.0'&&doc.buffers?.length===1&&Number.isInteger(length)&&
    length>0&&length<=u32(end)&&length>=u32(end)-3,'Invalid GLB buffer.');
  check(Array.isArray(doc.bufferViews)&&doc.bufferViews.length<=16384,'Invalid GLB buffer views.');
  for(const part of doc.bufferViews){
    const start=part.byteOffset??0;
    check(part.buffer===0&&Number.isInteger(start)&&start>=0&&Number.isInteger(part.byteLength)&&
      part.byteLength>0&&start+part.byteLength<=length,'Invalid GLB buffer range.');
  }
  check(!doc.animations?.length&&!doc.skins?.length,'Use a static mesh without animation or skinning.');
  const allowed=['KHR_materials_unlit','KHR_materials_emissive_strength','KHR_texture_transform'];
  check([...(doc.extensionsRequired||[]),...(doc.extensionsUsed||[])].every(e=>allowed.includes(e)),'Export uncompressed GLB with standard materials.');
  check(doc.nodes?.length<=4096&&doc.meshes?.length<=4096&&doc.accessors?.length<=16384,'Invalid or oversized mesh list.');
  let total=0;
  for(const a of doc.accessors){
    check(!a.sparse&&Number.isSafeInteger(a.count)&&a.count>0&&a.count<=3000000,'Invalid or unsupported accessor.');
    check(Number.isInteger(a.bufferView)&&doc.bufferViews?.[a.bufferView],'Missing embedded geometry.');
    total+=a.count;
    check(total<=7500000,'Too many geometry attributes.');
  }
  let triangles=0,vertices=0;
  const seen=new Set();
  function visit(i,depth){
    check(Number.isInteger(i)&&doc.nodes[i]&&!seen.has(i)&&depth<80,'Invalid or deeply nested scene.');
    seen.add(i);
    const n=doc.nodes[i];
    check(n.camera===undefined&&n.skin===undefined,'Export the mesh without cameras or rigs.');
    if(n.mesh!==undefined)for(const p of doc.meshes[n.mesh].primitives){
      check((p.mode??4)===4&&!p.targets,'Use static triangle meshes.');
      const pos=doc.accessors[p.attributes.POSITION];
      check(pos?.type==='VEC3'&&pos.componentType===5126,'Expected floating-point vertex positions.');
      const index=doc.accessors[p.indices];
      check(p.indices===undefined||(index?.type==='SCALAR'&&[5121,5123,5125].includes(index.componentType)),'Invalid triangle indices.');
      const count=p.indices===undefined?pos.count:index.count;
      vertices+=pos.count;
      check(vertices<=3000000,'Too many model vertices.');
      check(count%3===0,'Incomplete triangle.');
      triangles+=count/3;
      check(triangles<=750000,'Choose a model up to 750,000 triangles.');
    }
    for(const c of n.children||[])visit(c,depth+1);
  }
  check(doc.scenes?.length===1&&(doc.scene??0)===0,'Export a single GLB scene.');
  for(const i of doc.scenes[0].nodes||[])visit(i,0);
  check(triangles>0,'The file contains no triangles.');
  for(const image of doc.images||[]){
    check(Number.isInteger(image.bufferView)&&doc.bufferViews[image.bufferView]&&['image/png','image/jpeg'].includes(image.mimeType),'Use embedded PNG or JPEG images.');
  }
  return {triangles};
}
