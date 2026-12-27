import * as T from 'three';
import {Batch,car,dispose,group,vec} from './art.js';
import {illuminate,landscape,poseRoad} from './landscape.js';
import {advance,course,defaults,dt,fresh} from './sim.js';
import {Software} from './software.js';
import {Shadows,positions} from './shadows.js';
import {bakeGround,bakeSize,budget,combine,compareTo,contactMask,edgeThreshold,sizes,splits} from './lighting.js';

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

function cascades(root,camera,sun,cpu,size){
  const mask=new Uint8Array(width*height);
  // A sphere around each view slice covers all eight corners. Extend the
  // light frustum towards the sun to include off-camera casters.
  const diagonal=Math.hypot(1,camera.aspect)*Math.tan(camera.fov*Math.PI/360);
  for(let i=1;i<splits.length;i++){
    const near=splits[i-1],far=splits[i];
    const centre=vec(0,0,-(near+far)/2).applyMatrix4(camera.matrixWorld);
    const radius=1.02*Math.hypot(diagonal*far,(far-near)/2);
    project(root,camera,centre,sun,radius,size).apply(cpu,mask,near,far);
  }
  return mask;
}

function bake(statics,camera,centre,cpu){
  // Only static geometry enters this top-down map. Invert its orthographic
  // depth to obtain height above the y=0 road plane.
  const n=bakeSize,radius=18;
  const map=project(statics,camera,centre,vec(0,1,0),radius,n);
  const m=map.transform.elements;
  const heights=map.depth.map(z=>Math.max(0,(z-m[14])/m[6]));
  const texture=bakeGround(heights,n,2*radius/n);
  const result=new Uint8Array(width*height);
  const world=camera.matrixWorld.elements,uv=map.fromCamera.elements;
  for(let y=0;y<height;y++)for(let x=0,i=y*width;x<width;x++,i++){
    if(!cpu.receivers[i])continue;
    const d=1/cpu.depth[i],px=(x+.5-width/2)*d/cpu.f,py=(height/2-y-.5)*d/cpu.f;
    const h=world[1]*px+world[5]*py-world[9]*d+world[13];
    if(h<-.07||h>.015)continue;
    const u=uv[0]*px+uv[4]*py-uv[8]*d+uv[12]-.5,v=uv[1]*px+uv[5]*py-uv[9]*d+uv[13]-.5;
    if(u<0||v<0||u>=n-1||v>=n-1)continue;
    const a=u|0,b=v|0,j=b*n+a,fx=u-a,fy=v-b;
    result[i]=Math.round((texture[j]*(1-fx)+texture[j+1]*fx)*(1-fy)
      +(texture[j+n]*(1-fx)+texture[j+n+1]*fx)*fy);
  }
  return result;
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
    const centre=vec(x,0,-s),[eye,aim]=views[view];
    camera.position.copy(centre).add(vec(...eye));
    camera.lookAt(centre.clone().add(vec(...aim)));
    light.follow(camera,x,.78,-s);
    const cpu=new Software(document.createElement('canvas'));
    cpu.setBufferSize(width,height);
    cpu.render(scene,camera,true);
    const sun=cpu.sun.position.clone().sub(cpu.sun.target.position).normalize();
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
