// Directional CPU shadow map. Project all light-visible casters, including
// objects outside the camera frustum. Coordinates are in texels and light depth.
import * as T from 'three';
import {Spans} from './spans.js';
import {pack} from './texels.js';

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

export class Shadows {
  constructor(){
    this.enabled=false;
    this.spans=new Spans();
    this.projected=new Float32Array(0);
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
    const n=this.n,depth=this.depth,idx=mesh.geometry.index?.array;
    const m=new T.Matrix4().multiplyMatrices(this.transform,mesh.matrixWorld).elements;
    if(this.projected.length<p.length)this.projected=new Float32Array(p.length);
    const v=this.projected;
    for(let i=0;i<p.length;i+=3){
      const x=p[i],y=p[i+1],z=p[i+2];
      v[i]=m[0]*x+m[4]*y+m[8]*z+m[12]-.5;
      v[i+1]=m[1]*x+m[5]*y+m[9]*z+m[13]-.5;
      v[i+2]=m[2]*x+m[6]*y+m[10]*z+m[14];
    }
    const count=idx?idx.length:p.length/3;
    for(let k=0;k<count;k+=3){
      const i=idx?idx[k]*3:k*3,j=idx?idx[k+1]*3:i+3,q=idx?idx[k+2]*3:i+6;
      const ax=v[i],bx=v[j],cx=v[q],ay=v[i+1],by=v[j+1],cy=v[q+1];
      const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),right=Math.min(n-1,Math.floor(Math.max(ax,bx,cx)));
      if(left>right)continue;
      const top=Math.max(0,Math.ceil(Math.min(ay,by,cy))),bottom=Math.min(n-1,Math.floor(Math.max(ay,by,cy)));
      if(top>bottom)continue;
      const area=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
      if(Math.abs(area)<1e-7)continue;
      const da=(by-cy)/area,db=(cy-ay)/area,ea=(cx-bx)/area,eb=(ax-cx)/area;
      const az=v[i+2],bz=v[j+2],cz=v[q+2];
      const step=da*(az-cz)+db*(bz-cz),slope=ea*(az-cz)+eb*(bz-cz);
      const spans=this.spans;
      spans.set(ax,ay,bx,by,cx,cy);
      for(let y=top;y<=bottom;y++){
        spans.row(y,n);
        let z=cz+step*(spans.left-cx)+slope*(y-cy);
        const end=y*n+spans.right;
        for(let s=y*n+spans.left;s<=end;s++,z+=step)if(z>=0&&z<depth[s])depth[s]=z;
      }
    }
  }
  // Reconstruct each visible receiver from reciprocal depth only once. The
  // upper byte is the slope bias, the lower byte is the direct light share.
  apply({w,h,f,pixels,depth,receivers},mask=null,near=0,far=Infinity){
    const m=this.fromCamera.elements,n=this.n,map=this.depth,bias=this.bias/32;
    for(let y=0;y<h;y++){
      const py=(h*.5-y-.5)/f;
      const a=m[4]*py-m[8],b=m[5]*py-m[9],c=m[6]*py-m[10];
      for(let x=0,i=y*w;x<w;x++,i++){
        const r=receivers[i];
        if(!r)continue;
        const px=(x+.5-w*.5)/f,d=1/depth[i];
        if(mask&&(d<near||d>=far))continue;
        const u=(m[0]*px+a)*d+m[12]-.5,v=(m[1]*px+b)*d+m[13]-.5;
        if(u<0||v<0||u>=n-1||v>=n-1)continue;
        const z=(m[2]*px+c)*d+m[14]-(r>>8)*bias;
        if(z<0||z>1)continue;
        const ix=u|0,iy=v|0,o=iy*n+ix,fx=u-ix,fy=v-iy;
        const t=((z>map[o]?1-fx:0)+(z>map[o+1]?fx:0))*(1-fy)
          +((z>map[o+n]?1-fx:0)+(z>map[o+n+1]?fx:0))*fy;
        if(!t)continue;
        if(mask){mask[i]=Math.round(255*t);continue;}
        const gain=Math.sqrt(1-t*(r&255)/255),col=pixels[i];
        pixels[i]=pack((col&255)*gain,(col>>8&255)*gain,(col>>16&255)*gain);
      }
    }
  }
}
