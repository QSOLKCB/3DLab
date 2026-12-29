import {previewMaterial} from './foundry.js';
import * as T from 'three';
import {GLTFLoader} from '../vendor/three/loaders/GLTFLoader.js';
import {body,wheel} from '../vendor/car.js';

export const paints=['#ff570d','#16bfd3','#e7e5dc','#e33348','#7e71ec'];
export const coats=['#f09034','#38c4ba','#ece2c9','#d84949','#5f778d'];
export const vec=(x,y,z)=>new T.Vector3(x,y,z);
export const group=(root,name)=>{const g=new T.Group();root.add(g);g.name=name;return g;};
export const colour=c=>new T.Color(c);
export const source=name=>window.media?.[name]||'media/'+name;
const loader=new GLTFLoader(),assets=new Map();
export async function asset(file){
  if(!assets.has(file))assets.set(file,loader.loadAsync(source(file)));
  const g=(await assets.get(file)).scene.clone();
  g.traverse(n=>{
    if(n.isMesh){n.material=previewMaterial(n.material);n.geometry=n.geometry.clone();n.castShadow=n.receiveShadow=true;}
  });
  return g;
}
export function solid(root,geo,col,x,y,z,lit=true){
  const m=lit?new T.MeshStandardMaterial({color:col,roughness:.74}):new T.MeshBasicMaterial({color:col});
  const a=new T.Mesh(geo,m);a.position.set(x,y,z);root.add(a);a.castShadow=a.receiveShadow=lit;
  return a;
}
// Bake static props by material into one geometry rather than issuing a draw per part.
const shapes={box:new T.BoxGeometry(),rock:new T.DodecahedronGeometry(1,0),
  cone:new T.ConeGeometry(1,1,7).toNonIndexed(),post:new T.CylinderGeometry(1,1,1,8).toNonIndexed()};
shapes.box=shapes.box.toNonIndexed();
export class Batch {
  constructor(){this.p=[];this.c=[];this.solidVertices=0;}
  triangle(a,b,c,tint){
    this.p.push(...a,...b,...c);
    if(!tint.isColor)tint=colour(tint);
    for(let i=0;i<3;i++)this.c.push(tint.r,tint.g,tint.b);
  }
  quad(a,b,c,d,tint){this.triangle(a,b,c,tint);this.triangle(a,c,d,tint);}
  shape(key,x,y,z,w,h,d,tint,yaw=0,rz=0,rx=0){
    const arr=shapes[key].attributes.position;
    if(w*h*d>0)this.solidVertices+=arr.count;
    const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,yaw,rz,'YXZ')).scale(vec(w,h,d));
    const v=vec();if(!tint.isColor)tint=colour(tint);
    for(let i=0;i<arr.count;i++){
      v.fromBufferAttribute(arr,i).applyMatrix4(m);
      this.p.push(x+v.x,y+v.y,z+v.z);this.c.push(tint.r,tint.g,tint.b);
    }
  }
  box(...args){this.shape('box',...args);}
  beam(a,b,r,tint){
    const start=vec(...a),end=vec(...b),delta=end.clone().sub(start);
    const m=new T.Matrix4().lookAt(end,start,vec(0,1,0));
    const rot=new T.Euler().setFromRotationMatrix(m,'YXZ');
    this.box(...start.lerp(end,.5).toArray(),r,r,delta.length(),tint,rot.y,rot.z,rot.x);
  }
  build(root,name,lit=true,shadows=true){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));
    g.computeVertexNormals();
    // Only closed solids allow the CPU pass to skip back faces. Terrain,
    // road strips and custom bodywork keep their double-sided triangles.
    g.closedBatch=this.solidVertices===g.attributes.position.count;
    const mat={vertexColors:true,side:T.DoubleSide};
    const mesh=new T.Mesh(g,lit?new T.MeshLambertMaterial(mat):new T.MeshBasicMaterial(mat));
    mesh.castShadow=lit&&shadows;mesh.receiveShadow=lit;mesh.name=name;root.add(mesh);
    return mesh;
  }
}
function chassis(data){
  const p=[],c=[],lights=[],lightColour=[];
  for(let i=0;i<data.length;i+=10){
    const lamp=data[i+9]===3;
    (lamp?lights:p).push(data[i],data[i+1],data[i+2]);
    const col=new T.Color().setRGB(data[i+6],data[i+7],data[i+8],T.SRGBColorSpace);
    if(data[i+9]===2)col.set(0x264860);
    (lamp?lightColour:c).push(col.r,col.g,col.b);
  }
  const g=new T.Group();
  for(const [positions,colors,lit] of [[p,c,true],[lights,lightColour,false]]){
    if(!positions.length)continue;
    const b=new Batch();b.p=positions;b.c=colors;
    const m=b.build(g,lit?'Bodywork':'Lamps',lit);
    if(lit){
      m.material.dispose();
      m.material=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:42,specular:0x65514b});
    }
  }
  return g;
}
export function car(root,o){
  const rig=group(root,'Outruin'),wheels=[];
  const shell=chassis(body(o.model,Number('0x'+paints[o.paint].slice(1))));
  rig.add(shell);shell.rotation.y=Math.PI;
  const tyre=chassis(wheel());
  for(const sign of [-1,1])for(const z of [-1.46,1.46]){
    const w=tyre.clone();w.position.set(sign*1.012,.427,z);w.rotation.y=sign<0?Math.PI:0;
    rig.add(w);wheels.push(w);
  }
  const shade=solid(rig,new T.PlaneGeometry(3.6,6.2),0x0e0c12,0,.018,0,false);
  shade.contactShade=true;
  shade.rotation.x=-Math.PI/2;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d'),grad=ctx.createRadialGradient(64,64,16,64,64,64);
  grad.addColorStop(0,'#000e');grad.addColorStop(.55,'#000a');grad.addColorStop(1,'#0000');
  ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
  Object.assign(shade.material,{map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false});
  return {rig,wheels,shell};
}
export async function weapon(o){
  const swift=o.gun==='Swift S6',g=await asset(swift?'swift.glb':'foundry.glb');
  g.children.slice().forEach(n=>{
    if(!(swift?['Hull','Grip','Spine',o.sight,o.stock]:['Driver']).includes(n.name)){
      g.remove(n);dispose(n);
    }
  });
  g.traverse(n=>{
    if(n.isMesh){
      if(['coat','Bronze'].includes(n.material.name))n.material.color.set(coats[o.coat]);
      n.material.metalness*=.5;
    }
  });
  g.name=o.gun;
  return g;
}
export function dispose(root){
  root.traverse(n=>{
    if(n.geometry)n.geometry.dispose();
    if(n.material){
      for(const prop of Object.values(n.material))if(prop?.isTexture)prop.dispose();
      n.material.dispose();
    }
    n.skeleton?.dispose();
    n.shadow?.dispose();
  });
}
