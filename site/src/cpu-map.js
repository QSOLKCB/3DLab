// Both passes share UV channels, texture transforms and alpha conventions.
import * as T from 'three';
import {sample,textureData,mipmaps} from './texels.js';

const wrap=m=>m===T.RepeatWrapping?'repeat':m===T.MirroredRepeatWrapping?'mirror':'clamp';
export function sampler(g,map,filter=false){
  const uv=g.attributes[map.channel?'uv'+map.channel:'uv'];
  if(!uv||!map.image)return null;
  const image=textureData(map);
  if(!image)return null;
  if(map.matrixAutoUpdate)map.updateMatrix();
  const srgb=map.colorSpace===T.SRGBColorSpace;
  const smooth=map.magFilter===T.LinearFilter&&map.minFilter!==T.NearestFilter;
  return {image,uv,matrix:map.matrix.elements,srgb,smooth,
    s:wrap(map.wrapS),t:wrap(map.wrapT),flip:map.flipY,
    levels:filter&&smooth?mipmaps(image,srgb):null};
}

// Orthographic light space has constant w. UVs are affine across each span.
export class Cutout {
  constructor(tex,opacity,threshold){
    this.tex=tex;this.opacity=opacity;this.threshold=threshold;
    this.rgba=new Float32Array(4);
  }
  triangle(i,j,k,da,db,ea,eb){
    const {uv,matrix:m}=this.tex;
    const u=uv.getX(k),v=uv.getY(k);
    const a=uv.getX(i)-u,b=uv.getX(j)-u,c=uv.getY(i)-v,d=uv.getY(j)-v;
    const ux=da*a+db*b,uy=ea*a+eb*b,vx=da*c+db*d,vy=ea*c+eb*d;
    this.u=m[0]*u+m[3]*v+m[6];this.v=m[1]*u+m[4]*v+m[7];
    this.du=m[0]*ux+m[3]*vx;this.dv=m[1]*ux+m[4]*vx;
    this.eu=m[0]*uy+m[3]*vy;this.ev=m[1]*uy+m[4]*vy;
  }
  span(depth,start,end,z,step,x,y){
    let u=this.u+x*this.du+y*this.eu,v=this.v+x*this.dv+y*this.ev;
    for(let s=start;s<=end;s++,z+=step,u+=this.du,v+=this.dv){
      if(z<0||z>=depth[s])continue;
      sample(this.tex,u,v,this.rgba);
      if(this.opacity*this.rgba[3]>=this.threshold)depth[s]=z;
    }
  }
}
