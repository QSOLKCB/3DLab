import {pan} from './lighting-pan.js';
import {applySlice,bands,correction} from './stability.js';
import * as T from 'three';
import {Batch,car,dispose,group,vec} from './art.js';
import {illuminate,landscape,poseRoad} from './landscape.js';
import {advance,course,defaults,dt,fresh} from './sim.js';
import {Software} from './software.js';
import {Shadows,positions} from './shadows.js';
import {groundMask,bakeSize,budget,combine,compareTo,contactMask,edgeThreshold,sizes,splits} from './lighting.js';

const width=960,height=540,tick=480;
const views={
  chase:[[-4.8,2.45,5.4],[.4,1,-2.2]],
  overhead:[[2,10,6],[-.3,0,-3]],
  kerb:[[-3.8,1.38,-4.6],[0,.85,0]]
};

// Fixed slats, diagonal braces and guard posts give a repeatable range of
// shadow widths on the road. They belong only to the study.
function gantry(root){
  const batch=new Batch(),steel=0x253748,amber=0xff8a29;
  for(const s of [60,66,72]){
    const x=course(s)-5;
    batch.box(x,1.9,-s,.24,3.8,.24,steel);
    batch.box(x,.38,-s,.55,.76,.55,amber);
    batch.box(x,.62,-s,.56,.17,.56,steel);
    batch.box(x+1.6,3.72,-s,4.2,.22,.22,steel);
    batch.beam([x,2.2,-s],[x+1.7,3.72,-s],.14,steel);
    if(s===72)break;
    for(const q of [0,3.4])batch.beam([x+q,3.83,-s],[course(s+6)-5+q,3.83,-s-6],.16,amber);
    for(let j=0;j<12;j++){
      const z=s+j*.5;
      batch.box(course(z)-3.3,3.96,-z,3.85,.105,j%3===0?.22:.08,steel);
    }
    for(const h of [.38,.86])batch.beam([x,h,-s],[course(s+6)-5,h,-s-6],.085,steel);
    for(let j=1;j<6;j++)batch.box(course(s+j)-5,.43,-s-j,.075,.86,.075,amber);
  }
  batch.build(root,'Service gantry');
}

function project(root,camera,centre,direction,radius,size){
  const source=new T.DirectionalLight(),map=new Shadows();
  source.target.position.copy(centre);
  source.position.copy(centre).addScaledVector(direction,180);
  source.updateMatrixWorld();
  source.target.updateMatrixWorld();
  const lens=source.shadow.camera;
  if(direction.y===1)lens.up.set(0,0,-1);
  Object.assign(lens,{left:-radius,right:radius,top:radius,bottom:-radius,near:.1,far:360});
  map.begin(source,camera,false,size);
  root.traverseVisible(mesh=>{
    if(mesh.isMesh&&mesh.castShadow&&map.frustum.intersectsObject(mesh))map.cast(mesh,positions(mesh));
  });
  source.shadow.dispose();
  return map;
}

function cascades(root,camera,sun,cpu,size,study){
  const mask=new Uint8Array(width*height);
  // A sphere around each view slice covers all eight corners. Extend the
  // light frustum towards the sun to include off-camera casters.
  const diagonal=Math.hypot(1,camera.aspect)*Math.tan(camera.fov*Math.PI/360);
  for(let i=1;i<splits.length;i++){
    const near=splits[i-1],far=splits[i];
    const centre=vec(0,0,-(near+far)/2).applyMatrix4(camera.matrixWorld);
    const radius=1.02*Math.hypot(diagonal*far,(far-near)/2);
    if(!study){
      project(root,camera,centre,sun,radius,size).apply(cpu,mask,near,far);
      continue;
    }
    const {snap,blend,fixed,shift,probes,scratch,timing}=study;
    const start=performance.now();
    if(snap){
      // Match the directional camera's right/up basis. Leave depth alone.
      const right=vec(0,1,0).cross(sun).normalize(),up=sun.clone().cross(right);
      const step=2*radius/size;
      centre.addScaledVector(right,correction(centre.dot(right),step));
      centre.addScaledVector(up,correction(centre.dot(up),step));
    }
    const map=project(root,camera,centre,sun,radius,size);
    const built=performance.now(),band=blend?bands[i-1]:0;
    applySlice(map,cpu,mask,near,far,band,scratch);
    timing.mapMs+=built-start;
    timing.resolveMs+=performance.now()-built;
    // Resolve the same shadow map at fixed world positions for the temporal
    // score. Transform the split planes too, so crossing a split still counts.
    map.fromCamera.multiplyMatrices(map.transform,fixed.world);
    applySlice(map,fixed,probes,near+shift,far+shift,band,scratch);
  }
  return mask;
}

function bake(statics,camera,centre,cpu){
  // Only static geometry enters this top-down map. Invert its orthographic
  // depth to obtain height above the y=0 road plane.
  const n=bakeSize,radius=18;
  const map=project(statics,camera,centre,vec(0,1,0),radius,n);
  const m=map.transform.elements;
  return groundMask(cpu,camera.matrixWorld.elements,map.fromCamera.elements,map.depth,[m[6],m[14]]);
}

export async function capture(view,progress){
  const scene=new T.Scene(),statics=group(scene,'Static'),state=fresh('road');
  const options={...defaults,sun:155,fill:65,haze:40};
  for(let i=0;i<tick;i++)advance(state,{forward:1,side:0,brake:false},options);
  const camera=new T.PerspectiveCamera(52,width/height,.08,1800);
  scene.add(camera);
  try{
    const light=illuminate(scene,options),markers=landscape(statics,false),vehicle=car(scene,options);
    gantry(statics);
    vehicle.rig.traverse(n=>{if(n.contactShade)n.visible=false;});
    const {x,s}=poseRoad(markers,vehicle,state);
    const moving=view.startsWith('pan-'),preset=moving?view.slice(4):view;
    const centre=vec(x,0,-s),[eye,aim]=views[preset];
    camera.position.copy(centre).add(vec(...eye));
    camera.lookAt(centre.clone().add(vec(...aim)));
    light.follow(camera,x,.78,-s);
    const cpu=new Software(document.createElement('canvas'));
    cpu.setBufferSize(width,height);
    cpu.render(scene,camera,true);
    const sun=cpu.sun.position.clone().sub(cpu.sun.target.position).normalize();
    if(moving)return await pan(scene,camera,sun,cpu,cascades,progress,
      {preset,tick:state.tick,hz:1/dt,metres:s});
    if(!await progress('Baking static ground occlusion…'))return;
    const baked=bake(statics,camera,centre,cpu);
    if(!await progress('Tracing screen-space contacts…'))return;
    const contact=contactMask(cpu);
    const maps=new Map();
    for(const size of sizes){
      if(!await progress('Capturing three '+size+'² shadow maps…'))return;
      maps.set(size,cascades(scene,camera,sun,cpu,size));
    }
    const receivers=cpu.receivers;
    const mask=(size,ao,ray)=>combine(receivers,maps.get(size),ao?baked:null,ray?contact.mask:null);
    const reference=mask(sizes[0],true,true);
    const score=compareTo(reference,width);
    const info={format:'3dl-lighting/1',renderer:'software',width,height,view,
      scene:'Copper Run · service gantry',tick:state.tick,hz:1/dt,metres:s,
      camera:{world:camera.matrixWorld.toArray(),projection:camera.projectionMatrix.toArray()},
      light:{time:options.time,sun:options.sun,fill:options.fill,haze:options.haze,direction:sun.toArray()},
      splits,edgeThreshold,edgeTolerancePx:1,referenceSize:sizes[0],contactSamples:contact.samples};
    return {info,pixels:cpu.pixels,reference,mask,
      measure(size,ao,ray){return {...budget(size,ao,ray),...score(mask(size,ao,ray))};}};
  }finally{dispose(scene);}
}
