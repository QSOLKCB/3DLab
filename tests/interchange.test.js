import {test,expect} from 'bun:test';
import {regionGLB,unpackMeshopt} from '../site/src/interchange.js';
import {readGLB} from '../site/src/glb.js';
import {viewOf} from '../site/src/surface.js';
import {cells,ground,spacing,tile,width} from '../site/src/terrain.js';

const bytes=name=>Bun.file('site/media/'+name+'.glb').arrayBuffer();
test('Meshopt expansion retains every decoded view, rig, clip and material',async()=>{
  for(const name of ['meshopt','lift-packed']){
    const source=await bytes(name),initial=source.slice(0);
    const expanded=await unpackMeshopt(source);
    const {doc:a}=readGLB(source),{doc:b,info}=readGLB(expanded);
    expect(info.meshopt).toBe(false);
    expect(source).toEqual(initial);
    expect(await unpackMeshopt(source)).toEqual(expanded);
    for(const field of ['animations','nodes','meshes','accessors','skins','materials','images'])
      expect(b[field]).toEqual(a[field]);
    for(let i=0;i<a.bufferViews.length;i++){
      const v=await viewOf(source,a,i),w=await viewOf(expanded,b,i);
      const raw=d=>new Uint8Array(d.buffer,d.byteOffset,d.byteLength);
      expect(raw(w)).toEqual(raw(v));
    }
  }
  for(const name of ['draco','lift'])await expect(unpackMeshopt(await bytes(name))).rejects.toThrow();
});

test('welded region matches the terrain lattice, collision diagonals, normals and linear colours',async()=>{
  for(const [seed,e,s,size,living] of [[0,-1,2,1,false],[1983,0,0,3,true],[4294967295,-522,523,5,true]]){
    const data=regionGLB(seed,e,s,size,living),{doc,info}=readGLB(data);
    expect(regionGLB(seed,e,s,size,living)).toEqual(data);
    const n=cells*size+1;
    expect(info.vertices).toBe(n*n);
    expect(info.triangles).toBe(2*(n-1)**2);
    const [x0,,z0]=doc.nodes[0].extras.origin;
    const attrs=await Promise.all(doc.bufferViews.map((_,i)=>viewOf(data,doc,i)));
    const [pos,nor,col,idx]=attrs.map((v,i)=>i===3?new Uint16Array(data,v.byteOffset,v.byteLength/2):
      new Float32Array(data,v.byteOffset,v.byteLength/4));
    let error=0,k=0;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const t=tile(seed,x0/width+x,-z0/width+y,living);
      const local=i=>(y*cells+Math.floor(i/(cells+1)))*n+x*cells+i%(cells+1);
      for(let i=0;i<t.position.length/3;i++){
        const j=local(i);
        for(let a=0;a<3;a++){
          error=Math.max(error,Math.abs(t.normal[i*3+a]-nor[j*3+a]),Math.abs(Math.min(1,t.color[i*3+a])-col[j*3+a]));
        }
      }
      for(const i of t.index)expect(idx[k++]).toBe(local(i));
    }
    expect(error).toBe(0);
    expect(col.every(c=>c>=0&&c<=1)).toBe(true);
    let maxGap=0;
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3;
      const x=(pos[a]+pos[b]+pos[c])/3,z=(pos[a+2]+pos[b+2]+pos[c+2])/3;
      const h=(pos[a+1]+pos[b+1]+pos[c+1])/3;
      maxGap=Math.max(maxGap,Math.abs(ground(seed,x0+x,-z0-z)-h));
    }
    expect(maxGap).toBeLessThan(.00001);
    expect(doc.nodes[0].extras.spacing).toBe(spacing);
  }
});

test('region limits reject bad coordinates, unsupported sizes and malformed flags',()=>{
  for(const args of [[-1,0,0,1,true],[0,1.5,0,1,false],[0,0,Infinity,1,false],
    [0,0,0,7,false],[0,0,0,1,0],[0,1000001,0,3,true]])
    expect(()=>regionGLB(...args)).toThrow();
});
