import * as T from 'three';
import {Batch,asset,solid,weapon,group,dispose} from './art.js';
import {hiddenRig} from '../vendor/occlusion.js';
import {drone,dt} from './sim.js';

const metal=0x344155, edge=0x1c2634, gold=0xff8c24, aqua=0x46f6ff;
function panels(b,l,x,z,wide,high,depth,accent){
  b.box(x,high/2,z,wide,high,depth,metal);
  for(const s of [-1,1]){
    for(const t of [-1,1])b.box(x+s*(wide/2-.105),high/2,z+t*(depth/2-.105),.27,high,.27,edge);
    b.box(x+s*(wide/2-.05),.51,z,.16,1,depth-.12,0x212838);
    b.box(x,.51,z+s*(depth/2-.05),wide-.12,1,.16,0x212838);
  }
  b.box(x,high-.28,z,wide+.13,.56,depth+.13,edge);
  l.box(x,high-.64,z,wide+.08,.09,depth+.08,accent);
  b.box(x,1.18,z,wide+.086,.18,depth+.086,accent===gold?0xfc7f18:0x4c7088);
}
export async function range(root,cam,o){
  const b=new Batch(),l=new Batch();
  b.box(0,-.18,-4,28,.35,37,0x263344);
  for(let i=-6;i<=6;i++)for(let j=-10;j<7;j++){
    b.box(i*2,-.036,j*2,1.953,.07,1.953,(i+j)%2?0x435064:0x39495c);
  }
  for(let i=-3;i<=3;i++){
    panels(b,l,i*4,-22,3.98,9,1,aqua);
    panels(b,l,i*4,14,3.98,9,1,gold);
  }
  for(const sign of [-1,1]){
    for(let j=-5;j<=3;j++){
      panels(b,l,sign*13.3,j*4,1.8,9,3.97,gold);
      b.box(sign*12,4,j*4,1,8,.46,edge);
      l.box(sign*11.44,4,j*4,.14,4,.2,aqua);
      b.beam([sign*11.7,5,j*4],[sign*8.4,9,j*4],.52,metal);
      b.box(0,9,j*4,25,.72,.64,edge);
      l.box(sign*4,8.56,j*4,5,.09,.32,0xe2f7ff);
      for(let i=0;i<3;i++)b.box(sign*(11.62-.52*i),7.64,-4,.3,.28,35,0x9c5227);
    }
    for(const x of [2.9,9.5]){
      b.box(sign*x,.008,-4,.137,.01,33,0xf8a824);
      for(let j=-10;j<6;j++)l.box(sign*(x-.23),.009,j*2,.064,.012,.77,aqua);
    }
  }
  b.box(0,10,-4,30,.75,40,metal);
  b.build(root,'Hangar');l.build(root,'Guide lights',false);
  const foundry=await asset('foundry.glb'),model=foundry.getObjectByName('Tender');
  const drones=Array.from({length:6},()=>{
    const g=group(root,'Sentry');g.add(model.clone());
    solid(g,new T.TorusGeometry(1.13,.046,6,36),0xff4526,0,0,0,false);
    solid(g,new T.SphereGeometry(.17),0xff5930,0,0,.68,false);return g;
  });
  // The copies share geometry. Only drop unused source meshes.
  foundry.remove(model);dispose(foundry);
  const gun=await weapon(o);
  cam.add(gun);
  return function(a){
    drones.forEach((g,i)=>{
      g.visible=a.targets[i];g.position.set(...drone(i,a.tick*dt,o));
      g.lookAt(cam.position);
    });
    gun.position.set(a.ads?.001:.207,-(a.ads?.157:.204)-Math.sin(a.reload/120*Math.PI)*.27,-.34+a.cool*.002);
    gun.rotation.set(a.cool*.003,0,-.68*Math.sin(a.reload/120*Math.PI));
    gun.visible=true;
  };
}
export function flagArena(root,g,o){
  const b=new Batch(),l=new Batch(),gates=[],walls=[],objectives=[];
  const w=g.w*4,h=g.h*4;
  b.box(w/2-2,-.6,h/2-2,w,1,h,edge);
  for(let i=0;i<g.cells.length;i++){
    const x=i%g.w*4,z=Math.floor(i/g.w)*4,t=g.cells[i];
    if(t==='#'){
      if([i-1,i+1,i-g.w,i+g.w].every(j=>!g.cells[j]||g.cells[j]==='#'))continue;
      panels(b,l,x,z,3.97,5.9,3.97,aqua);
      walls.push({center:[x,0,z],min:[x-2,0,z-2],max:[x+2,6,z+2]});
      continue;
    }
    b.box(x,-.08,z,3.94,.16,3.94,t==='~'?0xce4921:0x7889a0);
    if(t==='~'){
      for(let j=0;j<8;j++)l.box(x-1.75+j*.5,.03,z,.24,.06,3.86,gold);
    }
    if(t==='A'||t==='B'){
      const gate=solid(root,new T.BoxGeometry(4,4.5,4),t==='A'?0xff9430:0xc06aff,x,2.25,z);
      gates.push({gate,bit:t==='A'?1:2});
    }
    if('abES'.includes(t)){
      const col=({a:gold,b:0xd479ff,E:0xff4242,S:0x3bf4cb})[t];
      const item=group(root,t);item.position.set(x,0,z);
      solid(item,new T.CylinderGeometry(.53,.57,.12,12),edge,0,.06,0);
      solid(item,new T.TorusGeometry(.54,.057,6,40),col,0,.14,0,false).rotation.x=Math.PI/2;
      if('SE'.includes(t)){
        solid(item,new T.CylinderGeometry(.04,.045,3),0xdee1ef,0,1.5,0);
        solid(item,new T.BoxGeometry(.92,.69,.06),col,.48,2.57,0,false);
      }else{
        solid(item,new T.OctahedronGeometry(.55),col,0,1.54,0,false);
        solid(item,new T.TorusGeometry(.58,.04,6,32),col,0,1.54,0,false);
      }
      objectives.push({item,t,x,z});
    }
  }
  for(let i=0;i<60;i++){
    const a=i*2.4,k=44+(i%11)*2.8+Math.max(w,h)/2;
    const x=Math.cos(a)*k+w/2,z=Math.sin(a)*k+h/2,H=12+i*31%39;
    b.box(x,H/2,z,10,H,11,metal);
    for(let j=0;j<H-2;j+=3)l.box(x,j,z,10.1,.26,11.1,i%2?aqua:gold);
  }
  b.build(root,'Signal complex');l.build(root,'Relays',false);
  return a=>{
    for(const {gate,bit} of gates)gate.visible=!(a.mask&bit);
    for(const {item,t,x,z} of objectives){
      item.rotation.y=a.tick*.014;
      const taken=t==='E'?a.taken:t==='S'?!a.taken:(a.mask&(t==='a'?1:2));
      // The conservative BlackSector radius only encloses the relay rig.
      item.visible=!taken&&(!o.cull||'SE'.includes(t)||!hiddenRig(walls,[a.x,0,a.z],[x,0,z]));
    }
  };
}
