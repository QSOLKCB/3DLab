// Run by lighting-inputs.py in an offline, disposable page. Record the inputs
// to the existing shadow rasterizer before it draws any shadow depth samples.
async () => {
  const {capture}=await import('lab/src/lighting-render.js');
  const {Shadows}=await import('lab/src/shadows.js');
  const {Software}=await import('lab/src/software.js');
  const {Matrix4}=await import('three');
  const files={},meshes=[],projections=[];
  const encode=data=>{
    const bytes=new Uint8Array(data.buffer);
    let text='';
    for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(text);
  };
  const render=Software.prototype.render,begin=Shadows.prototype.begin,cast=Shadows.prototype.cast;
  let cpu,ids,maps;
  Software.prototype.render=function(...args){
    cpu=this;ids=new Map();
    args[0].traverseVisible(n=>{
      if(n.isMesh&&n.castShadow)ids.set(n,ids.size);
    });
    return render.apply(this,args);
  };
  Shadows.prototype.begin=function(...args){
    begin.apply(this,args);
    if(this.n===1024||this.n===384){
      this.input={matrix:this.fromCamera.toArray(),bias:this.bias,meshes:[]};
      maps.push(this.input);
      if(this.n===384)this.input.vertical=[this.transform.elements[6],this.transform.elements[14]];
    }
  };
  Shadows.prototype.cast=function(mesh,p){
    if(this.input){
      const id=ids.get(mesh),idx=mesh.geometry.index?.array;
      const m=new Matrix4().multiplyMatrices(this.transform,mesh.matrixWorld).toArray();
      this.input.meshes.push([id,m]);
      meshes[id]??=idx?Float32Array.from({length:idx.length*3},(_,i)=>p[3*idx[Math.floor(i/3)]+i%3]):p;
      (projections[id]??=[]).push([m,this.n]);
    }
    return cast.call(this,mesh,p);
  };
  for(const view of ['chase','overhead','kerb']){
    maps=[];
    const {info}=await capture(view,()=>true);
    const {contactSamples,...pose}=info;
    // A second difference on the raw float bits is lossless on long planar spans.
    const depth=new Uint32Array(cpu.depth.slice().buffer);
    for(let i=depth.length-1;i>0;i--)depth[i]-=depth[i-1];
    for(let i=depth.length-1;i>0;i--)depth[i]-=depth[i-1];
    files[view]={header:{pose,f:cpu.f,light:cpu.light.toArray(),maps},
      buffers:[encode(depth),encode(cpu.receivers)]};
  }
  // Discard faces that cannot overlap any recorded map, retaining off-screen
  // casters. Preserve the original mesh-local float32 coordinates and order.
  const lengths=[],buffers=[];
  for(let id=0;id<meshes.length;id++){
    const src=meshes[id],out=[];
    if(src)for(let i=0;i<src.length;i+=9){
      const visible=projections[id].some(([m,n])=>{
        let left=true,right=true,above=true,below=true;
        for(let v=i;v<i+9;v+=3){
          const x=src[v],y=src[v+1],z=src[v+2];
          const u=m[0]*x+m[4]*y+m[8]*z+m[12],w=m[1]*x+m[5]*y+m[9]*z+m[13];
          left&&=u<0;right&&=u>n;above&&=w<0;below&&=w>n;
        }
        return !left&&!right&&!above&&!below;
      });
      if(visible)out.push(...src.subarray(i,i+9));
    }
    buffers.push(encode(Float32Array.from(out)));lengths.push(out.length);
  }
  files.casters={header:lengths,buffers};
  return files;
}
