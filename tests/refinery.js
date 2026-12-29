// Evaluated in the offline module graph by refinery.py.
async ({cpu,detail,resolution,metres,stress,rust=false,expectedRenderer})=>{
  const {createView,renderer}=await import('lab/src/view.js');
  const {fresh}=await import('lab/src/sim.js'),{opts}=await import('lab/src/project.js');
  const {flyTo}=await import('lab/src/survey.js');
  const canvas=document.createElement('canvas');
  canvas.style='width:512px;height:288px;position:absolute;top:0;left:0';
  document.body.append(canvas);
  const gl=renderer(canvas,cpu),seed=1983,now=()=>performance.now();
  if(canvas.dataset.renderer!==(cpu?'software':'webgl2'))throw Error('Wrong backend');
  if(!cpu&&expectedRenderer){
    const ctx=gl.getContext(),ext=ctx.getExtension('WEBGL_debug_renderer_info');
    if(!ext||ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL)!==expectedRenderer)
      throw Error('Benchmark renderer changed');
  }
  const state=fresh('sky',undefined,{terrain:true});
  const o={...opts('sky'),terrain:true,seed,detail,resolution,shadow:false};
  const view=await createView(gl,'sky',state,o);
  const init=now();
  if(rust)view.terrain.selectGenerator(true);
  const initMs=now()-init;
  const update=view.terrain.update,draw=gl.render.bind(gl),frames=[];
  let updateMs,camera,root,offset=0;
  view.terrain.update=a=>{
    // Move the window independently and compensate the local pose exactly.
    const start=now(),[x,y,z]=a.plane.position;
    a.plane.position=[x-offset,y,z+offset];
    const p=update(a);
    a.plane.position=[x,y,z];
    p[0]+=offset;p[2]-=offset;
    updateMs=now()-start;
    return p;
  };
  gl.render=(scene,cam)=>{
    camera=cam;root=scene;
    draw(scene,cam);
  };
  let count=0;
  function frame(simMs){
    const start=now();
    view.render(state,true);
    if(!cpu)gl.getContext().readPixels(0,0,1,1,6408,5121,pixel);
    const ms=now()-start,{generated,retired,pairs,maxGap,maxNormal,maxColor}=view.terrain.stats;
    const {calls,triangles}=gl.info.render;
    const ids=[];
    let bytes=0;
    root.traverse(n=>{
      if(!n.name.startsWith('Tile '))return;
      ids.push(n.name.slice(5));
      const g=n.geometry;
      for(const a of [...Object.values(g.attributes),g.index])bytes+=a.array.byteLength;
    });
    if(!calls||ids.length!==49||maxGap||maxNormal||maxColor)throw Error('Bad frame');
    const row={tick:state.tick,xyz:state.plane.position,camera:camera.position.toArray(),
      orientation:camera.quaternion.toArray(),generated,retired,pairs,maxGap,maxNormal,maxColor,
      calls,triangles,bytes,simMs,updateMs,ms,crossing:generated!==count,
      heap:performance.memory?.usedJSHeapSize,textures:gl.info.memory?.textures,...view.terrain.metrics};
    if(stress)row.ids=ids;
    count=generated;
    frames.push(row);
    return row;
  }
  const pixel=new Uint8Array(4);
  for(let station=0;station<=metres;station+=40){
    const start=now();
    flyTo(state,seed,station);
    const row=frame(now()-start);
    row.station=station;
    row.xyz=row.xyz.slice();
  }
  const result={seed,detail,resolution,renderer:canvas.dataset.renderer,
    viewport:[innerWidth,innerHeight],buffer:[canvas.width,canvas.height],frames};
  if(stress){
    const {ground}=await import('lab/src/terrain.js');
    const strip=document.createElement('canvas');
    strip.width=1024;strip.height=288;
    const ctx=strip.getContext('2d',{willReadFrequently:true});
    result.transitions=[];
    // Staged poses at one frozen tick, including a complete eviction and return.
    for(const shadow of [false,true]){
      o.shadow=shadow;view.effects();
      for(const [label,x,s,clearance,bank,yaw,tilt] of [
        ['inlet',1,192,22,0,0,0],['corner',192,384,32,17,-95,50],
        ['ridge',-384,960,24,-18,180,95],['high',0,9984,240,0,240,200],
        ['far',0,99840,48,14,0,0],['reverse',-192,-384,40,-16,523,90],
        ['return',1,192,22,0,0,0]]){
        view.resetCamera();view.drag(yaw,tilt);
        state.plane.velocity=[bank,0,-45];
        state.plane.position=[x,Math.min(240,ground(seed,x,s)+clearance),-s];
        offset=1/1024;
        const before=frame(0);
        ctx.drawImage(canvas,0,0);
        offset=0;
        const after=frame(0);
        ctx.drawImage(canvas,512,0);
        if(!after.crossing)throw Error('Missing window swap');
        const a=ctx.getImageData(0,0,512,288).data,b=ctx.getImageData(512,0,512,288).data;
        if(new Set(a).size<64)throw Error('Blank crossing');
        let max=0,changed=0;
        for(let i=0;i<a.length;i+=4){
          const d=Math.max(...[0,1,2].map(c=>Math.abs(a[i+c]-b[i+c])));
          if(d>8)changed++;
          max=Math.max(max,d);
        }
        result.transitions.push({label,shadow,x,s,bank,yaw,tilt,max,changed,
          before:frames.length-2,after:frames.length-1,png:strip.toDataURL().split(',')[1]});
      }
    }
  }
  if(rust){
    result.initMs=initMs;
    result.grids=view.terrain.grids;
    if(result.grids.failed||result.grids.js||result.grids.wasm!==count)throw Error("Wasm fallback during benchmark");
  }
  view.dispose();canvas.remove();gl.dispose?.();
  return result;
}
