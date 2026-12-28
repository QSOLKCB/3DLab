// A depth-buffered fallback for the same Three.js meshes, camera and simulation.
// Perspective-correct base colour, one directional light and a CPU depth map.
import * as T from 'three';
import {Spans} from './spans.js';
import {byte,pack,sample,textureData,blend} from './texels.js';
import {Shadows,positions} from './shadows.js';

const wrap=m=>m===T.RepeatWrapping?'repeat':m===T.MirroredRepeatWrapping?'mirror':'clamp';
function sampler(g,map){
  const uv=g.attributes[map.channel?'uv'+map.channel:'uv'];
  if(!uv||!map.image)return null;
  const image=textureData(map);
  if(!image)return null;
  if(map.matrixAutoUpdate)map.updateMatrix();
  return {image,uv,matrix:map.matrix.elements,srgb:map.colorSpace===T.SRGBColorSpace,
    s:wrap(map.wrapS),t:wrap(map.wrapT),flip:map.flipY,
    smooth:map.magFilter===T.LinearFilter&&map.minFilter!==T.NearestFilter};
}
const dims=new WeakMap();
function projectedBuffer(geometry){
  if(!dims.has(geometry))dims.set(geometry,new Float32Array(geometry.attributes.position.count*3));
  return dims.get(geometry);
}

// Split a near-plane crossing face into one or two triangles. Clipping takes
// place in camera space, before perspective division.
function clip(a,b,c,near){
  const out=[];
  for(const [p,q] of [[a,b],[b,c],[c,a]]){
    if(p[2]>=near)out.push(p);
    if((p[2]>=near)!==(q[2]>=near)){
      const t=(near-p[2])/(q[2]-p[2]);
      out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,near,
        p[3]+(q[3]-p[3])*t,p[4]+(q[4]-p[4])*t]);
    }
  }
  return out;
}
export class Software {
  constructor(canvas){
    this.domElement=canvas;
    this.ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
    if(!this.ctx)throw Error('Canvas 2D unavailable.');
    this.software=true;
    this.info={render:{triangles:0,calls:0,ms:0}};
    this.shadowMap=new Shadows();
    this.textures=true;
    this.spans=new Spans();
    this.texel=new Float32Array(4);
    this.ratio=1;
    canvas.dataset.renderer='software';
  }
  getPixelRatio(){return this.ratio;}
  setSize(w,h){
    const ratio=(this.playing?Math.min(1,620/w,390/h):Math.min(1.35,1240/w,800/h))*(this.scale??1);
    this.setBufferSize(w,h,ratio);
  }
  setBufferSize(w,h,ratio=1){
    const width=Math.max(1,Math.round(w*ratio)),height=Math.max(1,Math.round(h*ratio));
    this.ratio=ratio;
    if(this.w===width&&this.h===height)return;
    this.w=this.domElement.width=width;
    this.h=this.domElement.height=height;
    this.depth=new Float32Array(width*height);
    this.receivers=new Uint16Array(width*height);
  }
  sky(scene,camera){
    const ctx=this.ctx,w=this.w,h=this.h;
    const u=scene.children.find(n=>n.material?.isShaderMaterial)?.material.uniforms;
    if(!u||scene.background){ctx.fillStyle='#202637';ctx.fillRect(0,0,w,h);return;}
    const horizon=h/2+Math.tan(camera.rotation.x)*this.f;
    const gradient=ctx.createLinearGradient(0,horizon-this.f*.64,0,horizon);
    gradient.addColorStop(0,u.top.value.getStyle());
    gradient.addColorStop(1,u.horiz.value.getStyle());
    ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
    const sun=u.sun.value.clone().transformDirection(camera.matrixWorldInverse);
    if(sun.z>-.1)return;
    const x=w/2-this.f*sun.x/sun.z,y=h/2+this.f*sun.y/sun.z,r=this.f*.054;
    const halo=ctx.createRadialGradient(x,y,r,x,y,5*r);
    halo.addColorStop(0,'#fff7c8');halo.addColorStop(.001,'#ffefadba');halo.addColorStop(1,'#ffe19100');
    ctx.fillStyle=halo;ctx.fillRect(0,0,w,h);
  }
  render(scene,camera,captureReceivers=false){
    const start=performance.now();
    scene.updateMatrixWorld(true);
    this.f=this.h*camera.projectionMatrix.elements[5]*.5;
    this.depth.fill(0);
    this.sky(scene,camera);
    const image=this.ctx.getImageData(0,0,this.w,this.h);
    this.pixels=new Uint32Array(image.data.buffer);
    this.info.render.triangles=this.info.render.calls=0;
    this.fog=scene.fog;
    const sun=scene.children.find(n=>n.isDirectionalLight);
    this.light=sun.position.clone().sub(sun.target.position).normalize().transformDirection(camera.matrixWorldInverse);
    this.up=new T.Vector3(0,1,0).transformDirection(camera.matrixWorldInverse);
    this.sun=sun;
    this.fill=scene.children.find(n=>n.isHemisphereLight);
    this.power=sun.intensity/Math.PI;
    this.ambient=this.fill.intensity/Math.PI;
    // The lighting study records the unshadowed frame and receiver weights once.
    const castShadows=!captureReceivers&&this.shadowMap.enabled&&sun.castShadow&&this.power>0;
    this.shadows=captureReceivers||castShadows;
    if(this.shadows){
      this.receivers.fill(0);
      if(castShadows)this.shadowMap.begin(sun,camera,this.playing);
    }
    const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const transparent=[];
    scene.traverseVisible(n=>{
      if(!n.isMesh||n.material.isShaderMaterial||!n.material.visible)return;
      const visible=!n.frustumCulled||frustum.intersectsObject(n);
      const cast=castShadows&&n.castShadow&&(!n.frustumCulled||this.shadowMap.frustum.intersectsObject(n));
      if(!visible&&!cast)return;
      const p=positions(n);
      if(cast)this.shadowMap.cast(n,p);
      if(!visible)return;
      if(n.material.transparent){
        const depth=new T.Vector3().setFromMatrixPosition(n.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z;
        transparent.push({n,p,depth});
      }else this.mesh(n,camera,p);
    });
    if(castShadows)this.shadowMap.apply(this);
    for(const {n,p} of transparent.sort((a,b)=>a.depth-b.depth))this.mesh(n,camera,p);
    this.ctx.putImageData(image,0,0);
    this.info.render.ms=performance.now()-start;
  }
  mesh(mesh,camera,p){
    const g=mesh.geometry,m=mesh.material,idx=g.index?.array;
    const colors=m.vertexColors&&g.attributes.color;
    const tex=this.textures&&m.map?sampler(g,m.map):null;
    if(!tex&&mesh.contactShade)return;
    const mv=new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld).elements;
    const start=g.drawRange.start;
    const end=Math.min(idx?idx.length:p.length/3,start+g.drawRange.count);
    const v=projectedBuffer(g),w=this.w,h=this.h,f=this.f;
    const near=camera.near;
    const clipX=w/(2*f),clipY=h/(2*f);
    const sun=this.light,up=this.up;
    const fog=this.fog.color,density=this.fog.density;
    const shadow=this.shadows&&mesh.receiveShadow&&!m.isMeshBasicMaterial&&!m.transparent;
    const reverse=mesh.matrixWorld.determinant()<0;
    const side=g.closedBatch&&!m.wireframe?T.FrontSide:m.side;
    const base=m.color,fill=this.fill.color,ground=this.fill.groundColor,key=this.sun.color;
    this.info.render.calls++;
    const face={tex,wire:m.wireframe,transparent:m.transparent,opacity:m.opacity,
      alphaTest:m.alphaTest,write:m.depthWrite,mask:0,col:0,r:0,g:0,b:0,fr:0,fg:0,fb:0};
    for(let i=0;i<p.length;i+=3){
      const x=p[i],y=p[i+1],z=p[i+2];
      v[i]=mv[0]*x+mv[4]*y+mv[8]*z+mv[12];
      v[i+1]=mv[1]*x+mv[5]*y+mv[9]*z+mv[13];
      v[i+2]=-(mv[2]*x+mv[6]*y+mv[10]*z+mv[14]);
    }
    this.info.render.triangles+=(end-start)/3;
    for(let k=start;k+2<end;k+=3){
      const i=idx?idx[k]*3:k*3,j=idx?idx[k+1]*3:i+3,q=idx?idx[k+2]*3:i+6;
      const az=v[i+2],bz=v[j+2],cz=v[q+2];
      if(az<near&&bz<near&&cz<near)continue;
      const ax=v[i],bx=v[j],cx=v[q],ay=v[i+1],by=v[j+1],cy=v[q+1];
      if((ax>az*clipX&&bx>bz*clipX&&cx>cz*clipX)||(ax<-az*clipX&&bx<-bz*clipX&&cx<-cz*clipX)||
        (ay>az*clipY&&by>bz*clipY&&cy>cz*clipY)||(ay<-az*clipY&&by<-bz*clipY&&cy<-cz*clipY))continue;
      // A distant prop often fits entirely between two pixel centres.
      // Reject it before evaluating the normal, material and fog.
      if(az>12&&bz>12&&cz>12){
        const x0=ax*f/az,x1=bx*f/bz,x2=cx*f/cz;
        if(Math.ceil(w*.5-.5+Math.min(x0,x1,x2))>w*.5-.5+Math.max(x0,x1,x2))continue;
        const y0=ay*f/az,y1=by*f/bz,y2=cy*f/cz;
        if(Math.ceil(h*.5-.5+Math.min(y0,y1,y2))>h*.5-.5+Math.max(y0,y1,y2))continue;
      }
      const nx=(bz-az)*(cy-ay)-(by-ay)*(cz-az),ny=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
      const nz=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax),dot=nx*ax+ny*ay-nz*az;
      const back=(dot>0)!==reverse;
      if(side===T.FrontSide&&back||side===T.BackSide&&!back)continue;
      const len=Math.sqrt(nx*nx+ny*ny+nz*nz);
      if(!len)continue;
      const orient=(dot>0?-1:1)/len;
      const lit=Math.max(0,(nx*sun.x+ny*sun.y+nz*sun.z)*orient);
      const sky=.5+.5*(nx*up.x+ny*up.y+nz*up.z)*orient;
      const distance=Math.max(0,(az+bz+cz)/3)*density;
      const clear=Math.exp(-distance*distance);
      const direct=lit*this.power,ambient=this.ambient;
      const r=base.r*(colors?colors.getX(i/3):1),g0=base.g*(colors?colors.getY(i/3):1),b=base.b*(colors?colors.getZ(i/3):1);
      face.r=r*clear*(m.isMeshBasicMaterial?1:ambient*(ground.r+(fill.r-ground.r)*sky)+direct*key.r);
      face.g=g0*clear*(m.isMeshBasicMaterial?1:ambient*(ground.g+(fill.g-ground.g)*sky)+direct*key.g);
      face.b=b*clear*(m.isMeshBasicMaterial?1:ambient*(ground.b+(fill.b-ground.b)*sky)+direct*key.b);
      face.fr=(1-clear)*fog.r;face.fg=(1-clear)*fog.g;face.fb=(1-clear)*fog.b;
      if(!tex)face.col=pack(byte(face.r+face.fr),byte(face.g+face.fg),byte(face.b+face.fb));
      if(shadow){
        const slope=Math.min(255,Math.round(40/Math.max(.15,lit)));
        face.mask=lit>0?(slope<<8)|Math.round(255*clear*direct/(ambient+direct)):0;
      }
      let ua=0,va=0,ub=0,vb=0,uc=0,vc=0;
      if(tex){
        const {uv,matrix:d}=tex;
        const u0=uv.getX(i/3),v0=uv.getY(i/3),u1=uv.getX(j/3),v1=uv.getY(j/3),u2=uv.getX(q/3),v2=uv.getY(q/3);
        ua=d[0]*u0+d[3]*v0+d[6];va=d[1]*u0+d[4]*v0+d[7];
        ub=d[0]*u1+d[3]*v1+d[6];vb=d[1]*u1+d[4]*v1+d[7];
        uc=d[0]*u2+d[3]*v2+d[6];vc=d[1]*u2+d[4]*v2+d[7];
      }
      if(az>=near&&bz>=near&&cz>=near){
        this.face(face,ax,ay,az,ua,va,bx,by,bz,ub,vb,cx,cy,cz,uc,vc);
      }else{
        const points=clip([ax,ay,az,ua,va],[bx,by,bz,ub,vb],[cx,cy,cz,uc,vc],near);
        for(let t=2;t<points.length;t++)this.face(face,...points[0],...points[t-1],...points[t]);
      }
    }
  }
  face(s,ax,ay,az,ua,va,bx,by,bz,ub,vb,cx,cy,cz,uc,vc){
    const w=this.w,h=this.h,f=this.f;
    const za=1/az,zb=1/bz,zc=1/cz;
    const x0=w*.5-.5+ax*f*za,x1=w*.5-.5+bx*f*zb,x2=w*.5-.5+cx*f*zc;
    const y0=h*.5-.5-ay*f*za,y1=h*.5-.5-by*f*zb,y2=h*.5-.5-cy*f*zc;
    const l=Math.max(0,Math.ceil(Math.min(x0,x1,x2))),r=Math.min(w-1,Math.floor(Math.max(x0,x1,x2)));
    const top=Math.max(0,Math.ceil(Math.min(y0,y1,y2))),bottom=Math.min(h-1,Math.floor(Math.max(y0,y1,y2)));
    if(l>r||top>bottom)return;
    const area=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2);
    if(Math.abs(area)<.012)return;
    const dx0=(y1-y2)/area,dy0=(x2-x1)/area,dx1=(y2-y0)/area,dy1=(x0-x2)/area;
    const edgeA=Math.abs(dx0)+Math.abs(dy0),edgeB=Math.abs(dx1)+Math.abs(dy1);
    const edgeC=Math.abs(dx0+dx1)+Math.abs(dy0+dy1);
    const pixels=this.pixels,depth=this.depth,mask=this.receivers,rgba=this.texel,shadows=this.shadows;
    const tex=s.tex;
    // Interpolate u/z, v/z and 1/z in screen space, then divide at the pixel.
    ua*=za;va*=za;ub*=zb;vb*=zb;uc*=zc;vc*=zc;
    const spans=this.spans;
    spans.set(x0,y0,x1,y1,x2,y2);
    if(!tex&&!s.wire&&!s.transparent&&s.write){
      const step=dx0*(za-zc)+dx1*(zb-zc),slope=dy0*(za-zc)+dy1*(zb-zc);
      const tint=s.col,receiver=s.mask;
      for(let y=top;y<=bottom;y++){
        spans.row(y,w);
        let z=zc+step*(spans.left-x2)+slope*(y-y2);
        const end=y*w+spans.right;
        for(let i=y*w+spans.left;i<=end;i++,z+=step){
          if(z<=depth[i])continue;
          pixels[i]=tint;depth[i]=z;
          if(shadows)mask[i]=receiver;
        }
      }
      return;
    }
    for(let y=top;y<=bottom;y++){
      spans.row(y,w);
      let a=dx0*(spans.left-x2)+dy0*(y-y2),b=dx1*(spans.left-x2)+dy1*(y-y2);
      const end=y*w+spans.right;
      for(let index=y*w+spans.left;index<=end;index++,a+=dx0,b+=dx1){
        const c=1-a-b;
        if(s.wire&&a>edgeA&&b>edgeB&&c>edgeC)continue;
        const z=za*a+zb*b+zc*c;
        if(z<=depth[index])continue;
        let col=s.col,alpha=s.opacity;
        if(tex){
          sample(tex,(a*ua+b*ub+c*uc)/z,(a*va+b*vb+c*vc)/z,rgba);
          alpha*=rgba[3];
          if(alpha<s.alphaTest)continue;
          col=pack(byte(s.r*rgba[0]+s.fr),byte(s.g*rgba[1]+s.fg),byte(s.b*rgba[2]+s.fb));
        }
        pixels[index]=s.transparent?blend(col,pixels[index],alpha):col;
        if(s.write)depth[index]=z;
        if(shadows)mask[index]=s.mask;
      }
    }
  }
}
