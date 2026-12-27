import * as T from 'three';
import {cells,width,spacing,radius,randomAt,stream} from './terrain.js';

// Conifers share the ground tile's indexed draw. Only the south-west corner
// of each cell owns a tree, so a shared vertex cannot sprout two copies.
function geometry(t,seed){
  const trees=[];
  for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){
    const k=(j*(cells+1)+i)*3,h=t.position[k+1];
    if(h<3||h>61||t.normal[k+1]<.8)continue;
    const x=t.x*cells+i,s=t.s*cells+j,r=randomAt(seed^71,x,s);
    const cover=randomAt(seed^95,Math.floor(x/6),Math.floor(s/6));
    if(r>cover*.72)continue;
    const size=5+randomAt(seed^52,x,s)*10;
    trees.push([i*spacing+3*Math.sin(r*71),h,j*spacing+3*Math.cos(r*81),size,r]);
  }
  const g=new T.BufferGeometry(),count=t.position.length+trees.length*18;
  const pos=new Float32Array(count),normal=new Float32Array(count),color=new Float32Array(count);
  const idx=new Uint16Array(t.index.length+trees.length*15);
  pos.set(t.position);normal.set(t.normal);color.set(t.color);idx.set(t.index);
  let n=t.position.length/3,k=t.index.length;
  for(const [x,y,s,h,r] of trees){
    pos.set([x,y+h,-s],3*n);normal.set([0,1,0],3*n);
    color.set([.092+r*.12,.29+r*.15,.099+r*.15],3*n);
    for(let a=0;a<5;a++){
      const angle=a*Math.PI*.4+r*14,u=Math.cos(angle),v=Math.sin(angle),p=n+a+1;
      pos.set([x+u*h*.247,y-1.9,-s+v*h*.247],3*p);
      normal.set([u*.96,.28,v*.96],3*p);
      color.set([.012,.072+.05*r,.048+.02*r],3*p);
      idx.set([n,n+1+(a+1)%5,p],k);k+=3;
    }
    n+=6;
  }
  for(const [name,values] of [['position',pos],['normal',normal],['color',color]]){
    g.setAttribute(name,new T.BufferAttribute(values,3));
  }
  g.setIndex(new T.BufferAttribute(idx,1));
  // Keep the generated coordinates for the audit and the moving horizon.
  t.original=pos.slice();
  t.position=t.original.subarray(0,t.position.length);
  g.boundingSphere=new T.Sphere(new T.Vector3(width/2,90,-width/2),185);
  t.normal=normal.subarray(0,t.normal.length);
  t.color=color.subarray(0,t.color.length);
  return g;
}

// Sink distant geometry below a fog-coloured plane before streaming it out.
// Weight by distance from the aircraft, independent of tile or generation order.
const inner=380**2,outer=(radius*width-32)**2;
function horizon(t,x,s){
  const dx=t.x*width-x,ds=t.s*width-s;
  const nearest=Math.max(0,Math.abs(dx+width/2)-width/2-spacing)**2+
    Math.max(0,Math.abs(ds+width/2)-width/2-spacing)**2;
  t.mesh.visible=nearest<outer;
  if(!t.mesh.visible)return;
  const position=t.mesh.geometry.attributes.position,src=t.original;
  let changed=false;
  for(let i=0;i<src.length;i+=3){
    const d=(src[i]+dx)**2+(ds-src[i+2])**2;
    const u=Math.max(0,Math.min(1,(d-inner)/(outer-inner)));
    const h=Math.fround(src[i+1]-(src[i+1]+9)*u*u*(3-2*u));
    if(position.array[i+1]!==h){position.array[i+1]=h;changed=true;}
  }
  if(changed)position.needsUpdate=true;
}

export function terrainView(root,o,scene){
  const material=new T.MeshLambertMaterial({vertexColors:true});
  const sea=new T.Mesh(new T.PlaneGeometry(3200,3200),new T.MeshBasicMaterial());
  sea.name='Horizon';sea.rotation.x=-Math.PI/2;root.add(sea);
  let field,state;
  function add(t){
    const mesh=t.mesh=new T.Mesh(geometry(t,o.seed),material);
    mesh.name='Tile '+t.x+' '+t.s;mesh.receiveShadow=true;
    root.add(mesh);
  }
  function remove(t){
    root.remove(t.mesh);t.mesh.geometry.dispose();
  }
  function update(a){
    if(a!==state){
      field?.clear();field=stream(o.seed,add,remove);state=a;
      material.wireframe=o.wire;
    }
    const [x,y,z]=a.plane.position;
    const east=Math.floor(x/width),forward=Math.floor(-z/width);
    if(field.move(x,-z)){
      // Translate everything by integer tile widths, including the camera.
      for(const t of field.tiles.values())t.mesh.position.set((t.x-east)*width,0,(forward-t.s)*width);
    }
    for(const t of field.tiles.values())horizon(t,x,-z);
    sea.position.set(x-east*width,-3,z+forward*width);
    sea.material.color.copy(scene.fog.color);
    return [x-east*width,y,z+forward*width];
  }
  return {update,get stats(){return field.stats;},dispose(){field?.clear();material.dispose();}};
}
