import * as T from 'three';

// One mixer per display copy. The original model and clips stay untouched.
export function motionFor(model,clips,info,entry){
  const mixer=new T.AnimationMixer(model),shapes=[];
  // Three splits multi-material nodes into primitives. Keep the portable
  // weights per primitive, but drive one slider per glTF node and target.
  const groups=new Map(),owners=new WeakMap();
  let cursor=0;
  model.traverse(mesh=>{
    const id=entry.nodeIds?.[cursor++];
    owners.set(mesh,id??owners.get(mesh.parent));
    if(!mesh.morphTargetInfluences)return;
    const names=Object.entries(mesh.morphTargetDictionary||{});
    mesh.morphTargetInfluences.forEach((value,i)=>{
      const name=names.find(([,index])=>index===i)?.[0];
      const key=(owners.get(mesh)??mesh.uuid)+':'+i;
      const s={mesh,i,label:name||'Target '+(i+1),initial:value};
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(s);
      shapes.push(s);
    });
  });
  const bones=[];
  model.traverse(node=>{if(node.isBone)bones.push(node);});
  let action,second;
  function start(index){
    const a=mixer.clipAction(clips[index]);
    a.reset().setLoop(T.LoopOnce,1).setEffectiveWeight(1).play();
    a.clampWhenFinished=true;
    return a;
  }
  const motion={info,clips,shapes,targets:[...groups.values()],bones,clip:-1,rate:1,time:0,duration:0,blend:null,
    get active(){return !!action;},
    clearReach(){motion.adjustment?.restore();motion.adjustment=null;},
    select(index,blend=null){
      motion.clearReach();
      mixer.stopAllAction();
      for(const s of shapes)s.mesh.morphTargetInfluences[s.i]=s.initial;
      action=second=undefined;
      motion.clip=index;motion.blend=blend;
      motion.time=motion.duration=0;
      if(!clips[index])return;
      action=start(index);
      motion.duration=clips[index].duration;
      if(blend)second=start(blend.clip);
      motion.seek(0);
    },
    mix(index,weight){
      const time=motion.time;
      if(index!==motion.blend?.clip)motion.select(motion.clip,index<0?null:{clip:index,weight});
      else motion.blend.weight=weight;
      motion.seek(time);
    },
    seek(seconds){
      motion.clearReach();
      if(!action)return;
      motion.time=Math.max(0,Math.min(motion.duration,seconds));
      const w=motion.blend?.weight??0;
      action.paused=false;action.time=motion.time;action.setEffectiveWeight(1-w);
      if(second){
        const phase=motion.duration?motion.time/motion.duration:0;
        second.paused=false;
        second.time=phase*clips[motion.blend.clip].duration;
        second.setEffectiveWeight(w);
      }
      mixer.update(0);
    },
    tick(dt){
      if(motion.duration)motion.seek((motion.time+dt*motion.rate)%motion.duration);
    },
    sample(){
      model.parent.updateMatrixWorld(true);
      const inverse=model.parent.matrixWorld.clone().invert(),bounds=new T.Box3(),v=new T.Vector3();
      model.traverseVisible(mesh=>{
        if(!mesh.isMesh)return;
        const world=inverse.clone().multiply(mesh.matrixWorld);
        for(let i=0;i<mesh.geometry.attributes.position.count;i++)
          bounds.expandByPoint(mesh.getVertexPosition(i,v).applyMatrix4(world));
      });
      return {format:'3dlab.sample/1',clip:motion.clip,time:motion.time,blend:motion.blend,
        bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()},
        joints:bones.map(b=>({name:b.name,matrix:inverse.clone().multiply(b.matrixWorld).toArray()})),
        weights:shapes.map(s=>s.mesh.morphTargetInfluences[s.i])};
    },
    remember(){
      if(!clips.length&&!shapes.length)return;
      entry.pose={clip:motion.clip,time:motion.time,rate:motion.rate,
        weights:shapes.map(s=>s.mesh.morphTargetInfluences[s.i])};
      if(motion.blend)entry.pose.blend={...motion.blend};
    },
    dispose(){motion.remember();mixer.stopAllAction();mixer.uncacheRoot(model);}
  };
  const pose=entry.pose;
  if(pose){
    motion.select(pose.clip,pose.blend);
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
