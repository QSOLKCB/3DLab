import * as T from 'three';
import {seededRandom} from '../vendor/modules/math/index.js';
import {Batch,solid,vec,colour,group} from './art.js';
import {course,slope,finish,gates,rings} from './sim.js';

const presets={
  Sunset:[0x285b8f,0xff9954,0xffdfa4,0xffd19c,0xbec8e4,2.45,2.12],
  Daylight:[0x357fcc,0xe3f5ff,0xffffff,0xfff6e6,0xbfdeff,1.86,1.84],
  Twilight:[0x111b4a,0xd36470,0xffbf85,0xff9970,0x778edc,1.43,1.61]
};
export function illuminate(scene,o,inside=false,studio=false){
  const light=new T.DirectionalLight();
  light.castShadow=true;
  light.shadow.mapSize.set(1536,1536);
  const r=studio?1.25:inside?19:29;
  Object.assign(light.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:.5,far:150});
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.bias=-.00024;light.shadow.normalBias=studio?.001:.028;
  const fill=new T.HemisphereLight(0xccddff,0xb69c91,1.6);
  scene.add(light,light.target,fill);
  const uniforms={top:{value:colour(0)},horiz:{value:colour(0)},disc:{value:colour(0)},sun:{value:vec()}};
  const sky=new T.Mesh(new T.SphereGeometry(1200,40,20),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,fog:false,uniforms,
    vertexShader:`varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 v; uniform vec3 top,horiz,disc,sun;
    float hash(vec2 x){return fract(sin(dot(x,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 x){
      vec2 i=floor(x),u=fract(x);u=u*u*(3.-2.*u);
      return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
    }
    void main(){
      vec3 d=normalize(v);
      float h=max(d.y,0.);
      vec3 sky=mix(horiz,top,1.-exp(-h*5.4));
      vec2 p=d.xz/(h+.08)*vec2(1.9,5.5);
      float n=.6*noise(p)+.28*noise(p*2.35)+.12*noise(p*6.);
      sky=mix(sky,disc,.43*smoothstep(.55,.74,n)*smoothstep(.03,.24,h));
      float s=length(d-sun);
      sky+=disc*(.65*exp(-s*5.)+.41*exp(-s*17.));
      sky=mix(sky,disc*1.6,1.-smoothstep(.054,.056,s));
      gl_FragColor=vec4(sky,1.);
      #include <colorspace_fragment>
    }`
  }));
  sky.renderOrder=-2;scene.add(sky);
  function apply(){
    const [top,horiz,disc,key,ambient,power,base]=presets[o.time];
    uniforms.top.value.set(top);uniforms.horiz.value.set(horiz);uniforms.disc.value.set(disc);
    uniforms.sun.value.set(.552,o.time==='Daylight'?.53:.199,-1).normalize();
    scene.fog=new T.FogExp2(inside?0x364765:horiz,(inside?.014:.0032)*(.24+o.haze/45));
    light.color.set(key);light.intensity=power*o.sun/100;
    fill.color.set(inside?0xb2d3ef:ambient);fill.intensity=(inside?2.28:base)*o.fill/100;
  }
  apply();
  return {apply,follow(camera,x,y,z){
    sky.position.copy(camera.position);light.target.position.set(x,y,z);
    light.position.set(x-43,y+(o.time==='Daylight'||inside?65:26),z+19);
  }};
}
function mesa(b,r,x,y,z,w,h,tint){
  // Uneven concentric shelves share boundaries so the cliff faces meet at every seam.
  const sides=9+Math.floor(r()*5),edge=Array.from({length:sides},(_,i)=>{
    const a=(i+r()*.32)*Math.PI*2/sides,f=.86+r()*.26;
    return [Math.sin(a)*f,Math.cos(a)*f,r()*.055];
  });
  let prev;
  for(const [v,radius,shade] of [[0,1.35,1],[.28,.89,.67],[.36,.83,1.12],[.43,.7,.72],[.69,.65,.96],[.72,.69,.66],[.78,.66,1.25],[.8,.56,.81],[.97,.52,1],[1,.46,1.32]]){
    const ring=edge.map(([dx,dz,dy])=>[x+dx*w*radius,y+(v+dy)*h,z+dz*w*radius]);
    for(let i=0;i<sides;i++){
      const j=(i+1)%sides;
      if(prev)b.quad(prev[i],prev[j],ring[j],ring[i],colour(tint).multiplyScalar(shade*(.84+r()*.31)));
      if(v===1)b.triangle(ring[i],ring[j],[x,y+1.02*h,z],tint);
    }
    prev=ring;
  }
}
function ridge(b,r,sky){
  for(let side of [-1,1]){
    for(let i=-3;i<23;i++){
      const s=64*i,z=-s,x=sky?0:course(s);
      const dist=sky?85:64;
      mesa(b,r,x+side*(dist+r()*83),-12,z,25+r()*45,31+r()*72,sky?0x59757a:0xbf6451);
      for(let j=0;j<3;j++){
        const x2=x+side*((sky?62:33)+r()*25);
        mesa(b,r,x2,-9,z+j*21,10+r()*13,12+r()*(sky?45:29),sky?0x5d8886:0xd17643);
      }
    }
  }
  for(let i=0;i<14;i++)mesa(b,r,-300+i*51,-12,sky?-840:-1130,43+r()*70,45+r()*85,0x935d53);
}
function roadSurface(root,r){
  const road=new Batch(),ground=new Batch(),lines=new Batch(),lamps=new Batch();
  let props=new Batch();const sections=[];
  for(let s=-80;s<1100;s+=2){
    if(s%80===0&&s>-80){
      sections.push(props.build(root,'Roadside '+(s-80)));props=new Batch();
    }
    const x=course(s),next=course(s+2);
    function strip(b,q,w,h,c){
      b.quad([x+q,h,-s],[x+q+w,h,-s],[next+q+w,h,-s-2],[next+q,h,-s-2],c);
    }
    strip(road,-7.4,14.8,0,0x484751);
    for(const side of [-1,1]){
      strip(ground,side*7.4,side*72,-.06,colour(0xc58355).multiplyScalar(.92+r()*.12));
      strip(lines,side*6.65,.15,.011,0xffefce);
      strip(lines,side*.132,.091,.011,0xffb93f);
      if(s%8===0)strip(lines,side*3.35,.108,.011,0xebe3d1);
      if(s%4===0){
        const q=side*7.12;
        props.box(x+q,.43,-s,.13,.88,.17,0x46414a);
        props.beam([x+q,.58,-s],[course(s+4)+q,.58,-s-4],.21,0xa99b88);
        if(s%12===0)lamps.box(x+q,.89,-s,.16,.13,.16,0xffaf51);
      }
      for(let k=0;k<3;k++){
        const q=x+side*(8.2+r()*20),rad=.3+r()**3*2.4;
        props.shape('rock',q,rad*.29,-s+r()*2,rad,rad*.74,rad*.95,[0xad5136,0x9b5238,0xe28c4e][k],r()*6);
      }
      if(r()<.28){
        const q=x+side*(9+r()*17),f=1+r()*1.9;
        props.shape('post',q,f*.5,-s,.13*f,f,.13*f,0x466143);
        for(let j of [-1,1]){
          props.box(q+j*.13*f,f*.42,-s,.36*f,.13*f,.13*f,0x426048);
          props.shape('post',q+j*.27*f,f*.57,-s,.09*f,.41*f,.09*f,0x4b704d);
        }
      }
      for(let j=0;j<5;j++){
        const q=x+side*(7.6+r()*8),h=.2+r()*.5;
        for(let k=-1;k<=1;k++)props.shape('cone',q+.12*k,h*.38,-s,.18,h,.17,j%2?0xa69b49:0x8a7339,0,-k*.6);
      }
      if(s%32===0&&side===-1){
        const q=x-10.5;
        props.box(q,4.4,-s,.22,9,.22,0x563934);
        props.box(q,8,-s,3,.16,.24,0x473033);
        for(const u of [-1.28,0,1.28]){
          props.box(q+u,8.2,-s,.16,.38,.16,0x26232b);
          const wire=t=>[q+u+(course(s+32)-x)*t,8.33-Math.sin(t*Math.PI)*.91,-s-32*t];
          for(let i=0;i<8;i++)props.beam(wire(i/8),wire((i+1)/8),.043,0x392b32);
        }
      }
      if(s%40===0&&side===1){
        const q=x+8.5;
        props.box(q,1.25,-s,.11,2.5,.14,0x383947);
        props.box(q,2,-s,1.51,1.51,.12,0x2d2930,0,.785);
        props.box(q,2,-s+.07,1.37,1.37,.04,0xffb000,0,.785);
        const turn=Math.sign(slope(s+18)-slope(s));
        for(const j of [-1,1])props.box(q,2+j*.22,-s+.111,.68,.18,.03,0x302837,0,-j*.78*turn);
      }
    }
  }
  const asphalt=road.build(root,'Asphalt',true,false);
  const uv=[];
  for(let i=0;i<road.p.length;i+=3)uv.push(road.p[i]/8,road.p[i+2]/8);
  asphalt.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const px=new Uint8Array(256*256*4);
  for(let i=0;i<px.length;i+=4){
    const v=135+r()*120;px.set([v,v,v,255],i);
  }
  const grain=new T.DataTexture(px,256,256);
  grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.magFilter=T.LinearFilter;
  grain.needsUpdate=true;asphalt.material.map=grain;
  lines.build(root,'Paint',true,false);
  ground.build(root,'Sand',true,false);sections.push(props.build(root,'Roadside 1040'));lamps.build(root,'Reflectors',false);
  return sections;
}
export function landscape(root,sky){
  const r=seededRandom(1983),cliffs=new Batch();
  ridge(cliffs,r,sky);cliffs.build(root,'Strata',true,false);
  const markers=[];
  if(sky){
    const sea=solid(root,new T.PlaneGeometry(3000,3000),0x15879b,0,0,0);
    sea.rotation.x=-Math.PI/2;
    const foam=new Batch();
    for(let i=0;i<1700;i++)foam.box(r()*280-140,.1,120-r()*990,.4+r()*6,.04,.19,0x87ddd8);
    foam.build(root,'Surf',false);
    for(const g of rings){
      const hoop=group(root,'Ring');hoop.position.set(g.x,g.y,-g.s);
      solid(hoop,new T.TorusGeometry(8,.44,8,48),0xff6b1b,0,0,0,false);
      solid(hoop,new T.TorusGeometry(7.76,.14,6,48),0xfff2a1,0,0,.28,false);
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        solid(hoop,new T.BoxGeometry(1.12,1.94,1),0x253454,8*Math.cos(a),8*Math.sin(a),0).rotation.z=a;
      }
      markers.push(hoop);
    }
  }else{
    markers.sections=roadSurface(root,r);
    for(const [i,g] of [...gates,{s:finish,x:0}].entries()){
      const hoop=group(root,'Checkpoint '+(i+1)),w=i===10?6.6:2.8;
      hoop.position.set(course(g.s)+g.x,0,-g.s);
      for(const side of [-1,1]){
        solid(hoop,new T.BoxGeometry(.19,5,.2),0xffac17,side*w,2.5,0,false);
        for(let j=0;j<3;j++)solid(hoop,new T.BoxGeometry(.54,.56,.5),0x272434,side*w,.28+j*1.2,0);
      }
      solid(hoop,new T.BoxGeometry(w*2,.24,.19),0xffcc46,0,5,0,false);
      markers.push(hoop);
    }
  }
  return markers;
}

export function poseRoad(markers,vehicle,state){
  const {s,offset,vx,speed}=state,x=course(s)+offset,yaw=-Math.atan(slope(s));
  markers.sections.forEach((m,i)=>{m.visible=Math.abs(i*80-40-s)<220;});
  vehicle.rig.position.set(x,0,-s);
  vehicle.rig.rotation.y=yaw-Math.atan2(vx,12+speed);
  vehicle.shell.rotation.z=-vx*.011;
  vehicle.wheels.forEach(t=>t.rotation.x=-s/.425);
  return {s,offset,x,yaw};
}
