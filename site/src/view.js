import {editClip} from './clip-export.js';
import {foundry} from './foundry.js';
import * as T from 'three';
import {studioModel} from './model.js';
import {motionFor,freezePose} from './motion.js';
import {Software} from './software.js';
import {GLTFExporter} from '../vendor/three/exporters/GLTFExporter.js';
import {car,asset,dispose,solid,group,vec} from './art.js';
import {terrainView} from './terrain-view.js';
import {landscape,illuminate,poseRoad} from './landscape.js';
import {flagArena,range} from './arena.js';
import {course,slope} from './sim.js';

export function renderer(canvas,software=false){
  if(software)return new Software(canvas);
  const options={antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'};
  const context=canvas.getContext('webgl2',options);
  if(!context)return new Software(canvas);
  const gl=new T.WebGLRenderer({canvas,context,...options});
  canvas.dataset.renderer='webgl2';
  gl.shadowMap.type=T.PCFSoftShadowMap;
  gl.setPixelRatio(Math.min(devicePixelRatio,1.6));return gl;
}
export async function createView(gl,id,a,o,world){
  const scene=new T.Scene(),root=group(scene,'3DLab'),cam=new T.PerspectiveCamera(54,1,.025,1800);
  scene.add(cam);
  const studio=id==='studio',fp=id==='range'||id==='flag';
  const light=illuminate(scene,o,id==='range'||studio,studio);
  let model,vehicle,update,markers,terrain,zoom=1,angle=0,elevation=0,mode=0;
  let dimensions,wideModel,motion,pin,original,studioAngle;
  if(studio){
    const data=await studioModel(o);
    model=data.model;original=data.bytes;
    const bounds=new T.Box3().setFromObject(model,true),size=bounds.getSize(vec());
    wideModel=size.x>size.z&&size.y<.4*size.x;
    studioAngle=wideModel?.62:size.z<.5*size.x?-.48:1.08;
    dimensions=size.toArray().map(n=>Number(n.toPrecision(4))).join(' × ')+' m';
    // Normalisation belongs to the turntable, never to the exported model.
    const stage=group(root,'Display only');
    const fit=Math.min(.68/size.length(),.50/size.y);
    stage.scale.setScalar(fit);
    stage.position.copy(bounds.getCenter(vec())).multiplyScalar(-fit);
    stage.add(model);
    if(data.info){
      motion=motionFor(model,data.animations,data.info,data.entry);
      if(motion.bones.length){
        pin=solid(scene,new T.SphereGeometry(.016,16,8),0x31ffbe,0,0,0,false);
        pin.visible=pin.castShadow=pin.receiveShadow=false;
        pin.material.depthTest=false;pin.renderOrder=10;
      }
      motion.exportClip=(from,to)=>editClip(data.entry,motion,from,to);
    }
    const base=solid(scene,new T.CylinderGeometry(1.5,1.55,.1,64),0x273042,0,-.36,0);
    base.castShadow=false;
    const grid=new T.GridHelper(10,100,0x526379,0x374458);grid.position.y=-.305;scene.add(grid);
    scene.background=new T.Color(0x202637);
    scene.children.find(n=>n.material?.isShaderMaterial).visible=false;
  }else if(id==='road'){
    markers=landscape(root,false);vehicle=car(root,o);
  }else if(id==='sky'){
    if(o.terrain){terrain=terrainView(root,o,scene);cam.near=.4;}
    else markers=landscape(root,true);
    model=await asset('kite.glb');root.add(model);
  }else update=id==='range'?await range(root,cam,o):flagArena(root,a.world,o,world);
  function effects(){
    const shadowChanged=gl.shadowMap.enabled!==o.shadow;
    gl.shadowMap.enabled=o.shadow;light.apply();
    // Fade to the sky before the outer edge of the resident window.
    if(terrain)scene.fog.density=.00305+o.haze*.00001;
    if(gl.software)gl.scale=o.resolution/100;
    else {
      const ratio=Math.min(devicePixelRatio,1.6)*o.resolution/100;
      if(gl.getPixelRatio()!==ratio)gl.setPixelRatio(ratio);
    }
    scene.traverse(n=>{
      if(n.isMesh&&!n.material.isShaderMaterial){
        if(shadowChanged&&!gl.software)n.material.needsUpdate=true;
        if(n.material.wireframe!==o.wire){n.material.wireframe=o.wire;n.material.needsUpdate=true;}
      }
    });
  }
  effects();
  function orbit(target,d,h,rot,pitch=0){
    const phi=rot+angle,tilt=elevation+pitch;
    const off=vec(d*Math.sin(phi)*Math.cos(tilt),Math.max(.31,h+d*Math.sin(tilt)),d*Math.cos(phi)*Math.cos(tilt));
    cam.position.copy(target).addScaledVector(off,zoom);
  }
  function render(state,playing){
    const w=gl.domElement.clientWidth,h=gl.domElement.clientHeight;
    if(!w||!h)return;
    if(gl.software)gl.playing=playing;
    if(gl.software||w!==Math.round(gl.domElement.width/gl.getPixelRatio())||h!==Math.round(gl.domElement.height/gl.getPixelRatio()))gl.setSize(w,h,false);
    cam.aspect=w/h;
    cam.fov=fp?(state.ads?46:74):studio?33:52;
    const narrow=Math.max(1,1.36/cam.aspect);
    let focus=vec();
    if(id==='road'){
      const {s,offset,x,yaw}=poseRoad(markers,vehicle,state);
      focus.set(x,.78,-s);
      if(!playing&&!state.tick&&mode===0){
        orbit(focus,7.35*narrow,1.47,yaw-.63);
        cam.lookAt(x+.29,1.48,-s-1.8);
      }else if(mode===1){
        cam.position.set(x,1.82,-s-.53);
        cam.lookAt(x+slope(s)*7,1.31,-s-7);
      }else{
        orbit(focus,mode===2?11:7.2,mode===2?8.7:2.36,yaw);
        cam.lookAt(course(s+9)+offset*.78,.64,-s-9);
      }
    }else if(id==='sky'){
      const [x,y,z]=terrain?terrain.update(state):state.plane.position;
      focus.set(x,y,z);model.position.copy(focus);
      model.rotation.set(state.plane.velocity[1]*.018,0,-state.plane.velocity[0]*.039);
      if(terrain){
        orbit(focus,(mode?22:13)*narrow,mode?15:5,!playing&&!state.tick?-.46:0);
        cam.lookAt(x,y+1,z-5);
      }else{
        orbit(focus,(mode?19:12)*narrow,mode?8:3,!playing&&!state.tick?-.37:0);
        cam.lookAt(x,y+1,z-4);
      }
    }else if(studio){
      if(pin){
        pin.visible=!!motion.pin;
        motion.pin?.getWorldPosition(pin.position);
      }
      const distance=(wideModel?.91:1.19)*narrow;
      orbit(focus,distance,wideModel?.46:.17,mode===1?0:mode===2?Math.PI/2:studioAngle);
      cam.lookAt(focus);
    }else{
      cam.position.set(state.x,state.y+1.7,state.z);
      cam.rotation.set(state.pitch,state.yaw,0,'YXZ');
      update(state);
      focus.copy(cam.position);
    }
    if(markers)markers.forEach((m,i)=>m.visible=i>=state.passed);
    light.follow(cam,focus.x,focus.y,focus.z);
    cam.updateProjectionMatrix();
    terrain?.prepare(cam);
    gl.render(scene,cam);
  }
  const materials=studio?foundry(model,scene):null;
  return {render,effects,dimensions,motion,terrain,materials,
    resetCamera(){mode=0;angle=0;elevation=0;zoom=1;},
    dispose(){materials?.dispose();motion?.dispose();terrain?.dispose();dispose(scene);},
    cycle(){mode=(mode+1)%(id==='sky'?2:3);angle=0;elevation=0;zoom=1;},
    drag(x,y){angle-=x*.006;elevation=T.MathUtils.clamp(elevation+y*.006,-.16,1.14);},
    zoom(delta){zoom=T.MathUtils.clamp(zoom+delta*.001,.65,1.65);},
    async export(pose=false){
      if(original&&!pose)return original;
      const snapshot=pose?freezePose(model):null;
      try{
        terrain?.prepare(); // Include the horizon in every direction.
        return await new GLTFExporter().parseAsync(snapshot||(studio?model:root),{binary:true,onlyVisible:true,trs:false});
      }finally{
        snapshot?.traverse(n=>n.geometry?.dispose());
      }
    }
  };
}
