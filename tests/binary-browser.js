// Exercise the actual loader and independent SDK in a disposable offline tab.
async () => {
  const {unpackProject,hash}=await import('lab/src/portable.js');
  const {models,openModels}=await import('lab/src/model.js');
  const {validate}=await import('lab/agents/sdk.js');
  const file=document.querySelector('#testBinary').files[0];
  const sdk=await validate(file);
  // Compare the common decoder with the real ImageBitmap from GLTFLoader,
  // then check Three's material inputs independently of the report builder.
  async function probe({bytes,scene,info}){
    const {readGLB}=await import('lab/src/glb.js');
    const {decodeImages}=await import('lab/src/surface.js');
    const [{width,height,rgba}]=await decodeImages(bytes,readGLB(bytes).doc);
    let m;
    scene.traverse(o=>{if(o.isMesh)m=o.material;});
    const image=m.map.image;
    if(image.width!==width||image.height!==height)throw Error('Image dimensions');
    const ctx=new OffscreenCanvas(width,height).getContext('2d');
    ctx.drawImage(image,0,0);
    const data=ctx.getImageData(0,0,width,height).data;
    const error=Math.max(...data.map((x,i)=>Math.abs(x-rgba[i])));
    const [surface]=info.materials;
    const {offset,scale}=surface.maps.baseColorTexture;
    const pairs=[[m.name,surface.name],[m.opacity,surface.baseColorFactor[3]],[m.alphaTest,surface.alphaCutoff],
      [m.map.offset.toArray(),offset],[m.map.repeat.toArray(),scale],[m.color.toArray(),surface.baseColorFactor.slice(0,3)],
      [!!m.isMeshBasicMaterial,surface.unlit]];
    if(!surface.unlit)pairs.push([m.metalness,surface.metallicFactor],[m.roughness,surface.roughnessFactor],
      [m.aoMapIntensity,surface.occlusionStrength],[m.emissiveIntensity,surface.emissiveStrength]);
    if(!pairs.every(([a,b])=>JSON.stringify(a)===JSON.stringify(b)))throw Error('Loaded material differs');
    return error;
  }
  const before=models();
  try{
    if(file.name.endsWith('.glb')){
      await openModels([file],0,false,()=>true);
      const [{bytes,info}]=models();
      const delta=['chart.glb','jpeg.glb','unlit.glb'].includes(file.name)?await probe(models()[0]):null;
      return {sdk,opened:true,delta,report:{format:'glb/2',size:bytes.byteLength,sha256:await hash(bytes),info}};
    }
    const bundle=await unpackProject(file);
    await openModels(bundle.models,bundle.selected,false,()=>true);
    const raw=await file.arrayBuffer(),v=new DataView(raw);
    // Hash the exact exported project.json, including whitespace.
    const start=30+v.getUint16(26,true)+v.getUint32(18,true);
    const settings=raw.slice(start+30+v.getUint16(start+26,true),
      start+30+v.getUint16(start+26,true)+v.getUint32(start+18,true));
    const report={format:'3dlab.portable/1',scene:bundle.project.scene,selected:bundle.selected,
      showModel:bundle.project.config.studio.asset==='Imported GLB',projectSHA256:await hash(settings),
      models:[],triangles:0,vertices:0,modelBytes:0};
    for(const [i,{name,pose,info,bytes}] of models().entries()){
      report.models.push({path:'models/0'+(i+1)+'.glb',name,pose,info,size:bytes.byteLength,sha256:await hash(bytes)});
      report.modelBytes+=bytes.byteLength;report.triangles+=info.triangles;report.vertices+=info.vertices;
    }
    return {sdk,opened:true,report};
  }catch(error){
    if(models()!==before)throw Error('Partial import');
    return {sdk,opened:false,reason:error.message};
  }
}
