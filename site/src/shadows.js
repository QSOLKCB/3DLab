// Directional CPU shadow map. Project all light-visible casters, including
// objects outside the camera frustum. Coordinates are in texels and light depth.
import * as T from 'three';
import {Cutout,sampler} from './cpu-map.js';
import {DepthMap} from './depth-map.js';

const buffers=new WeakMap();
export function positions(mesh){
  const g=mesh.geometry,p=g.attributes.position;
  if(!mesh.isSkinnedMesh&&!mesh.morphTargetInfluences)return p.array;
  // Share the current pose between passes, never between different instances.
  let xyz=buffers.get(mesh);
  if(!xyz||xyz.length!==p.count*3)buffers.set(mesh,xyz=new Float32Array(p.count*3));
  const v=new T.Vector3();
  for(let i=0;i<p.count;i++)mesh.getVertexPosition(i,v).toArray(xyz,3*i);
  return xyz;
}

export class Shadows extends DepthMap {
  constructor(){
    super();
    this.enabled=false;
    this.cutouts=true;
    this.local=new T.Matrix4();
    this.transform=new T.Matrix4();
    this.fromCamera=new T.Matrix4();
  }
  begin(sun,camera,playing,n=playing?384:640){
    if(n!==this.n){this.n=n;this.depth=new Float32Array(n*n);}
    this.depth.fill(1);
    const shadow=sun.shadow,cam=shadow.camera;
    cam.updateProjectionMatrix();
    shadow.updateMatrices(sun);
    this.frustum=shadow.getFrustum();
    this.transform.makeScale(n,n,1).multiply(shadow.matrix);
    this.fromCamera.multiplyMatrices(this.transform,camera.matrixWorld);
    this.bias=(cam.right-cam.left)/(n*(cam.far-cam.near));
  }
  cast(mesh,p){
    const {geometry:g,material}=mesh;
    const {start,count}=g.drawRange;
    if(!count)return;
    let cutout=null;
    if(this.cutouts&&material.alphaTest>0){
      if(material.opacity<material.alphaTest)return;
      const tex=material.map&&sampler(g,material.map);
      if(tex)cutout=new Cutout(tex,material.opacity,material.alphaTest);
    }
    const m=this.local.multiplyMatrices(this.transform,mesh.matrixWorld).elements;
    this.castTriangles(m,p,g.index?.array,start,count,cutout);
  }
}
