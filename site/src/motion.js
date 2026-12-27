import * as T from 'three';

// One mixer per display copy. The original model and clips stay untouched.
export function motionFor(model,clips,info,entry){
  const mixer=new T.AnimationMixer(model),shapes=[];
  model.traverse(mesh=>{
    if(!mesh.morphTargetInfluences)return;
    const names=Object.entries(mesh.morphTargetDictionary||{});
    mesh.morphTargetInfluences.forEach((value,i)=>{
      const name=names.find(([,index])=>index===i)?.[0];
      shapes.push({mesh,i,label:name||'Target '+(i+1),initial:value});
    });
  });
  let action;
  const motion={info,clips,shapes,clip:-1,rate:1,time:0,duration:0,
    get active(){return !!action;},
    select(index){
      motion.clip=index;
      mixer.stopAllAction();
      for(const s of shapes)s.mesh.morphTargetInfluences[s.i]=s.initial;
      action=undefined;motion.time=motion.duration=0;
      if(!clips[index])return;
      action=mixer.clipAction(clips[index]);
      action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;
      action.reset().play();
      motion.duration=clips[index].duration;
      motion.seek(0);
    },
    seek(seconds){
      if(!action)return;
      motion.time=Math.max(0,Math.min(motion.duration,seconds));
      action.paused=false;action.time=motion.time;mixer.update(0);
    },
    tick(dt){
      if(motion.duration)motion.seek((motion.time+dt*motion.rate)%motion.duration);
    },
    remember(){
      if(!clips.length&&!shapes.length)return;
      entry.pose={clip:motion.clip,time:motion.time,rate:motion.rate,
        weights:shapes.map(s=>s.mesh.morphTargetInfluences[s.i])};
    },
    dispose(){motion.remember();mixer.stopAllAction();mixer.uncacheRoot(model);}
  };
  const pose=entry.pose;
  if(pose){
    motion.select(pose.clip);
    motion.rate=pose.rate;
    motion.seek(pose.time);
    shapes.forEach((s,i)=>s.mesh.morphTargetInfluences[s.i]=pose.weights[i]);
  }else if(clips.length)motion.select(0);
  return motion;
}

// Bake deformations into local positions. Remove only the preview stage
// transform so exported units match the source even after orbiting or zooming.
export function freezePose(model){
  model.parent.updateMatrixWorld(true);
  const unstage=model.parent.matrixWorld.clone().invert(),root=new T.Group(),v=new T.Vector3();
  model.traverseVisible(n=>{
    if(!n.isMesh)return;
    const g=n.geometry.clone();
    if(n.isSkinnedMesh||n.morphTargetInfluences){
      const p=g.attributes.position;
      for(let i=0;i<p.count;i++){
        n.getVertexPosition(i,v);
        p.setXYZ(i,v.x,v.y,v.z);
      }
      g.morphAttributes={};
      for(const name of ['skinIndex','skinWeight','normal','tangent'])g.deleteAttribute(name);
      g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
    }
    const mesh=new T.Mesh(g,n.material);
    mesh.name=n.name;
    mesh.matrixAutoUpdate=false;
    mesh.matrix.multiplyMatrices(unstage,n.matrixWorld);
    root.add(mesh);
  });
  return root;
}
