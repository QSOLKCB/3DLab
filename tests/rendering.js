async ({frames,baseline})=>{
  const T=await import('three');
  const {renderer,createView}=await import('./src/view.js');
  const {fresh,advance}=await import('./src/sim.js');
  const {opts}=await import('./src/project.js');
  const w=620,h=348,images={},comparison={},ms={};
  function canvas(){
    const c=document.createElement('canvas');
    c.style.width=w+'px';c.style.height=h+'px';document.body.append(c);
    return c;
  }
  const cpu=renderer(canvas(),true),gpu=renderer(canvas());
  if(gpu.software)throw Error('WebGL 2 is required for reference images.');
  cpu.playing=true;
  cpu.setSize(w,h);gpu.setSize(w,h,false);
  const read=document.createElement('canvas');
  read.width=w;read.height=h;
  const ctx=read.getContext('2d',{willReadFrequently:true});
  function capture(r,name){
    if(r.domElement.width!==w||r.domElement.height!==h)throw Error('Unexpected frame size.');
    ctx.drawImage(r.domElement,0,0);
    if(name)images[name]=read.toDataURL();
    return ctx.getImageData(0,0,w,h).data;
  }
  function error(a,b){
    let sum=0;
    for(let i=0;i<a.length;i++)if(i%4!==3)sum+=Math.abs(a[i]-b[i]);
    return +(sum/(3*w*h)).toFixed(3);
  }
  function overlap(a,b){
    let union=0,both=0;
    for(let i=0;i<a.length;i++){
      if(a[i]||b[i])union++;
      if(a[i]&&b[i])both++;
    }
    if(union<300)throw Error('Missing reference shadow.');
    return +(both/union).toFixed(3);
  }

  // Asymmetric sRGB pattern makes swapped channels, flipped rows and affine
  // interpolation visible. A wide second view crosses the near plane.
  const tile=document.createElement('canvas');tile.width=tile.height=128;
  const brush=tile.getContext('2d');
  for(const [i,c] of ['#264567','#eb7136','#ffc64d','#16988f'].entries()){
    brush.fillStyle=c;brush.fillRect(i%2*64,Math.floor(i/2)*64,64,64);
  }
  brush.fillStyle='#ffefcb';brush.fillRect(9,9,12,47);brush.fillRect(9,9,39,12);
  const map=new T.CanvasTexture(tile);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=T.RepeatWrapping;map.wrapT=T.MirroredRepeatWrapping;
  map.repeat.set(3.3,2.8);map.offset.set(-.34,.23);map.rotation=.17;
  map.minFilter=map.magFilter=T.NearestFilter;map.generateMipmaps=false;
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(48,w/h,.035,80);
  scene.background=new T.Color(0x202637);scene.fog=new T.FogExp2(0,0);
  const light=new T.DirectionalLight(0xffffff,2.5);
  light.position.set(-3,5,2);light.castShadow=true;
  Object.assign(light.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.1,far:20});
  light.shadow.mapSize.set(1024,1024);light.shadow.bias=-.0004;
  scene.add(cam,light,light.target,new T.HemisphereLight(0xffffff,0xffffff,1.1));
  const plane=new T.Mesh(new T.PlaneGeometry(7,5),new T.MeshBasicMaterial({map}));
  plane.rotation.x=-Math.PI/2;
  scene.add(plane);
  function draw(r,name){
    r.render(scene,cam);
    return capture(r,name);
  }
  for(const id of ['uv','clip']){
    cam.position.set(1.6,id==='uv'?3.4:1.2,id==='uv'?6.4:1.3);
    cam.lookAt(0,0,-.5);
    const ref=draw(gpu,id+'-webgl'),test=draw(cpu,id+'-cpu');
    comparison[id]=error(ref,test);
    if(id==='uv'){
      cpu.textures=false;
      comparison.textureOff=error(test,draw(cpu));
      cpu.textures=true;
    }
  }
  plane.material=new T.MeshLambertMaterial({color:0xcad2df});
  plane.receiveShadow=true;
  cam.position.set(2.4,4.2,6.6);cam.lookAt(0,.4,0);
  const block=new T.Mesh(new T.BoxGeometry(1.15,1.65,1.15),new T.MeshLambertMaterial({color:0xff5c20}));
  block.castShadow=true;scene.add(block);
  function mask(r,id){
    r.shadowMap.enabled=false;plane.material.needsUpdate=true;
    const off=draw(r);
    r.shadowMap.enabled=true;plane.material.needsUpdate=true;
    const on=draw(r,id);
    return Uint8Array.from({length:w*h},(_,i)=>off[4*i]-on[4*i]>15);
  }
  for(const [id,x] of [['shadow',-.85],['moved',.75]]){
    block.position.set(x,.825,0);
    comparison[id]=overlap(mask(gpu,id+'-webgl'),mask(cpu,id+'-cpu'));
  }

  if(!baseline&&'cutouts' in cpu.shadowMap){
    // Independent controls. Time the fixed camera after 15 warm-up renders.
    function bench(name){
      const times=[];
      for(let i=0;i<frames+15;i++){
        const t=performance.now();
        cpu.render(scene,cam);
        if(i>=15)times.push(+(performance.now()-t).toFixed(3));
      }
      ms[name]=times;
    }
    scene.remove(block);
    brush.clearRect(12,15,38,88);brush.clearRect(64,15,48,37);
    brush.clearRect(64,68,48,35);map.needsUpdate=true;
    map.repeat.set(1,1);map.rotation=0;map.offset.set(.04,.03);
    const panel=new T.Mesh(new T.PlaneGeometry(2.5,2),
      new T.MeshLambertMaterial({side:T.DoubleSide,map,alphaTest:.5}));
    panel.rotation.x=-Math.PI/2;panel.position.set(-.65,1.65,0);
    panel.castShadow=true;scene.add(panel);
    const ref=mask(gpu,'cutout-webgl');
    cpu.shadowMap.cutouts=false;
    const solid=mask(cpu,'cutout-solid');
    bench('caster-solid');
    cpu.shadowMap.cutouts=true;
    const cut=mask(cpu,'cutout-cpu');
    bench('caster-mask');
    comparison.cutout=overlap(ref,cut);
    comparison.solid=overlap(ref,solid);
    comparison.holes=overlap(Uint8Array.from(solid,(v,i)=>v&&!ref[i]),Uint8Array.from(solid,(v,i)=>v&&!cut[i]));
    cpu.textures=false;
    comparison.flatCutout=overlap(cut,mask(cpu));
    cpu.textures=true;
    panel.material.opacity=.4;
    draw(cpu);
    if(cpu.shadowMap.depth.some(d=>d<1))throw Error('Uniform opacity was ignored');
    panel.material.opacity=1;
    panel.geometry.setDrawRange(3,3);
    comparison.partial=overlap(mask(gpu),mask(cpu));
    panel.geometry.setDrawRange(0,0);
    draw(cpu);
    if(cpu.shadowMap.depth.some(d=>d<1))throw Error('Empty range cast a shadow');
    scene.remove(panel);

    cpu.shadowMap.enabled=gpu.shadowMap.enabled=false;
    plane.material=new T.MeshBasicMaterial({map});
    cam.position.set(1.6,3.4,6.4);cam.lookAt(0,0,-.5);
    cam.far=7;cam.updateProjectionMatrix();
    comparison.far=error(draw(gpu,'far-webgl'),draw(cpu,'far-cpu'));
    cam.near=6.5;cam.far=8;cam.updateProjectionMatrix();
    comparison.slab=error(draw(gpu),draw(cpu));
    cam.near=.035;cam.far=80;cam.updateProjectionMatrix();
    brush.fillStyle='#000';brush.fillRect(0,0,128,128);
    brush.fillStyle='#fff';
    for(let y=0;y<128;y++)for(let x=y%2;x<128;x+=2)brush.fillRect(x,y,1,1);
    map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
    map.generateMipmaps=true;map.repeat.set(13,15);map.needsUpdate=true;
    const filtered=draw(gpu,'filter-webgl');
    comparison.bilinear=error(filtered,draw(cpu,'filter-base'));
    bench('filter-base');
    cpu.mipFilter=true;
    comparison.mip=error(filtered,draw(cpu,'filter-cpu'));
    bench('filter-mip');
    cpu.mipFilter=false;
  }

  for(const r of [gpu,cpu]){
    const state=fresh('road'),o=opts('road'),view=await createView(r,'road',state,o);
    // The actual play resolution is 620 × 348. Start from the chase camera.
    view.render(state,true);
    const on=capture(r,'road-'+(r===cpu?'cpu':'webgl'));
    if(r===cpu){
      r.textures=false;view.render(state,true);
      comparison.roadTexture=error(on,capture(r));r.textures=true;
      o.shadow=false;view.effects();view.render(state,true);
      comparison.roadShadow=error(on,capture(r));
    }else{
      o.shadow=false;view.effects();view.render(state,true);
      comparison.webglShadow=error(on,capture(r));
    }
    view.dispose();
  }
  gpu.dispose();
  // Replay identical two-tick inputs per frame. Time view.render only. Never
  // include downloads, shader compilation, screenshot encoding or RAF waits.
  for(const id of ['road','sky','range','flag','studio']){
    const o=opts(id);
    const input={forward:id==='sky'?0:1,side:0};
    const modes=id==='road'?['full','textures','flat']:['full','flat'];
    for(const mode of baseline?['before']:modes){
      o.shadow=mode==='full'||mode==='before';cpu.textures=mode!=='flat';
      const view=await createView(cpu,id,fresh(id),o);
      const a=fresh(id),times=[];
      for(let i=0;i<frames+15;i++){
        if(id==='studio')view.drag(-1,0);
        else for(let tick=0;tick<2;tick++)advance(a,input,o);
        const start=performance.now();
        view.render(a,true);
        const end=performance.now();
        if(i>=15)times.push(+(end-start).toFixed(3));
      }
      if(mode!=='flat'&&id!=='road')capture(cpu,id+'-cpu');
      ms[id+'-'+mode]=times;
      view.dispose();
    }
  }
  const scratch={};
  if(cpu.projected){
    // Count unique position arrays in one untimed frame. The original
    // renderer allocated one camera-space buffer per distinct geometry.
    const mesh=cpu.mesh;
    for(const id of ['road','sky','range','flag','studio']){
      const state=fresh(id),view=await createView(cpu,id,state,opts(id)),sizes=new Map();
      cpu.mesh=function(n,cam,p){
        sizes.set(n.geometry,p.length*4);
        return mesh.call(this,n,cam,p);
      };
      view.render(state,true);
      scratch[id]={geometries:sizes.size,sumBytes:[...sizes.values()].reduce((a,b)=>a+b,0),
        largestBytes:Math.max(...sizes.values()),retainedBytes:cpu.projected.byteLength};
      view.dispose();
    }
    cpu.mesh=mesh;
  }
  return {width:w,height:h,warmup:15,frames,ms,comparison,scratch,images};
}
