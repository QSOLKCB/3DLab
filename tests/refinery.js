// Evaluated in the offline module graph by refinery.py.
async ({cpu,detail,resolution,metres,stress})=>{
  const {createView,renderer}=await import('lab/src/view.js');
  const {fresh}=await import('lab/src/sim.js'),{opts}=await import('lab/src/project.js');
  const {flyTo}=await import('lab/src/survey.js');
  const canvas=document.createElement('canvas');
  canvas.style='width:512px;height:288px;position:absolute;top:0;left:0';
  document.body.append(canvas);
  const gl=renderer(canvas,cpu),seed=1983,now=()=>performance.now();
  if(canvas.dataset.renderer!==(cpu?'software':'webgl2'))throw Error('Wrong backend');
  const state=fresh('sky',undefined,{terrain:true});
  const o={...opts('sky'),terrain:true,seed,detail,resolution,shadow:false};
  const view=await createView(gl,'sky',state,o);
  const update=view.terrain.update,draw=gl.render.bind(gl),frames=[];
  let updateMs,camera,root;
  view.terrain.update=a=>{
    const start=now(),p=update(a);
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
  view.dispose();canvas.remove();gl.dispose?.();
  return result;
}
