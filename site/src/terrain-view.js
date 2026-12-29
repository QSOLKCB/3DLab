import {generator} from './accelerator.js';
import * as T from 'three';
import {width,radius,forest,inHorizon,stream} from './terrain.js';

// Conifers share the ground tile's indexed draw. Only the south-west corner
// of each cell owns a tree, so a shared vertex cannot sprout two copies.
function geometry(t,seed,living){
  const trees=forest(t,seed,living);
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
  if(living){
    g.computeBoundingBox();
    // Include all intermediate tree scales and the fully submerged horizon.
    g.boundingBox.min.y=-9;
    g.boundingBox.getBoundingSphere(g.boundingSphere);
  }
  t.normal=normal.subarray(0,t.normal.length);
  t.color=color.subarray(0,t.color.length);
  return g;
}

// Sink distant geometry below a fog-coloured plane before streaming it out.
// Weight by distance from the aircraft, independent of tile or generation order.
const inner=380**2,outer=(radius*width-32)**2;
// Scale each conifer about its own foot. Past the end of the band the
// entire suffix can be omitted from the indexed draw on both backends.
const ranges={low:180,medium:260,high:360};
function canopy(t,dx,ds,range){
  const g=t.mesh.geometry,src=t.original,p=g.attributes.position;
  const nearest=Math.hypot(Math.max(0,dx,-dx-width),Math.max(0,ds,-ds-width));
  g.setDrawRange(0,nearest>=range?t.index.length:g.index.count);
  if(nearest>=range&&t.bare)return;
  t.bare=nearest>=range;
  let changed=false;
  for(let k=t.position.length;k<src.length;k+=18){
    const x=src[k],y=src[k+4],z=src[k+2];
    const distance=Math.sqrt((dx+x)**2+(ds-z)**2);
    const u=Math.max(0,Math.min(1,(range-distance)/96)),scale=u*u*(3-2*u);
    const tip=Math.fround(y+(src[k+1]-y)*scale);
    // Derive width from the rounded tip, so history cannot affect the result.
    if(tip===p.array[k+1])continue;
    const fraction=(tip-y)/(src[k+1]-y);
    changed=true;
    p.array[k+1]=tip;
    for(let j=k+3;j<k+18;j+=3){
      p.array[j]=x+(src[j]-x)*fraction;
      p.array[j+2]=z+(src[j+2]-z)*fraction;
    }
  }
  if(changed)p.needsUpdate=true;
}

function horizon(t,x,s,range,frustum,box){
  const dx=t.x*width-x,ds=t.s*width-s;
  t.mesh.visible=inHorizon(dx,ds);
  if(t.mesh.visible&&range&&frustum){
    box.copy(t.mesh.geometry.boundingBox).translate(t.mesh.position);
    t.mesh.visible=frustum.intersectsBox(box);
  }
  if(!t.mesh.visible)return;
  if(range)canopy(t,dx,ds,range);
  // The ground is unchanged inside the near band after any old fade resets.
  const near=(Math.abs(dx+width/2)+width/2+8)**2+(Math.abs(ds+width/2)+width/2+8)**2<=inner;
  if(near&&t.near)return;
  t.near=near;
  const position=t.mesh.geometry.attributes.position,src=t.original;
  let changed=false;
  const limit=range?t.position.length:src.length;
  for(let i=0;i<limit;i+=3){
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
  const frustum=new T.Frustum(),projection=new T.Matrix4(),box=new T.Box3();
  const metrics={replacementMs:0,groundOnly:0,visibleTiles:0};
  let field,state,living,seed,east,forward;
  let engine=generator(false);
  function selectGenerator(useRust){
    engine=generator(useRust);
    state=null; // Replace the window on the next draw, keeping absolute flight state.
    return engine.stats;
  }
  function add(t){
    const mesh=t.mesh=new T.Mesh(geometry(t,seed,living),material);
    mesh.name='Tile '+t.x+' '+t.s;mesh.receiveShadow=true;
    root.add(mesh);
  }
  function remove(t){
    root.remove(t.mesh);t.mesh.geometry.dispose();
  }
  function update(a){
    const start=performance.now();
    if(a!==state||living!==!!ranges[o.detail]||seed!==o.seed){
      field?.clear();
      seed=o.seed;living=!!ranges[o.detail];
      engine.stats.js=engine.stats.wasm=0;
      field=stream(seed,add,remove,living,engine.grid);state=a;
      material.wireframe=o.wire;
    }
    const [x,y,z]=a.plane.position;
    east=Math.floor(x/width);forward=Math.floor(-z/width);
    metrics.replacementMs=0;
    if(field.move(x,-z)){
      // Translate everything by integer tile widths, including the camera.
      for(const t of field.tiles.values())t.mesh.position.set((t.x-east)*width,0,(forward-t.s)*width);
      metrics.replacementMs=performance.now()-start;
    }
    sea.material.color.copy(scene.fog.color);
    return [x-east*width,y,z+forward*width];
  }
  function prepare(camera){
    if(camera&&living){
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    const [x,,z]=state.plane.position;
    sea.position.set(x-east*width,-3,z+forward*width);
    metrics.visibleTiles=metrics.groundOnly=0;
    for(const t of field.tiles.values()){
      horizon(t,x,-z,ranges[o.detail],camera&&frustum,box);
      if(t.mesh.visible){
        metrics.visibleTiles++;
        if(t.bare)metrics.groundOnly++;
      }
    }
  }
  return {update,prepare,metrics,selectGenerator,get grids(){return engine.stats;},get stats(){return field.stats;},dispose(){field?.clear();material.dispose();}};
}
