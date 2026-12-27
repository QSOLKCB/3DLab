// Exercise the actual loader and independent SDK in a disposable offline tab.
async () => {
  const {unpackProject,hash}=await import('lab/src/portable.js');
  const {models,openModels}=await import('lab/src/model.js');
  const {validate}=await import('lab/agents/sdk.js');
  const file=document.querySelector('#testBinary').files[0];
  const sdk=await validate(file);
  const before=models();
  try{
    if(file.name.endsWith('.glb')){
      await openModels([file],0,false,()=>true);
      const [{bytes,info}]=models();
      return {sdk,opened:true,report:{format:'glb/2',size:bytes.byteLength,sha256:await hash(bytes),info}};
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
