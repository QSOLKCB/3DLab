// A depth-buffered fallback for the same Three.js meshes, camera and simulation.
// Flat colour and one directional light. No shader, texture or GPU dependency.
import * as T from 'three';

const byte=x=>Math.min(255,Math.round(255*Math.sqrt(Math.max(0,x))));
const pack=(r,g,b)=>r|(g<<8)|(b<<16)|0xff000000;
const near=.035;
const dims=new WeakMap();
function projectedBuffer(geometry){
  if(!dims.has(geometry))dims.set(geometry,new Float32Array(geometry.attributes.position.count*3));
  return dims.get(geometry);
}

// Split a near-plane crossing face into one or two triangles. Clipping takes
// place in camera space, before perspective division.
function clip(a,b,c){
  const out=[];
  for(const [p,q] of [[a,b],[b,c],[c,a]]){
    if(p[2]>=near)out.push(p);
    if((p[2]>=near)!==(q[2]>=near)){
      const t=(near-p[2])/(q[2]-p[2]);
      out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,near]);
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
    this.info={render:{triangles:0,calls:0}};
    this.shadowMap={enabled:false};
    this.ratio=1;
    canvas.dataset.renderer='software';
  }
  getPixelRatio(){return this.ratio;}
  setSize(w,h){
    const ratio=(this.playing?Math.min(1,620/w,390/h):Math.min(1.35,1240/w,800/h))*(this.scale??1);
    const width=Math.max(1,Math.round(w*ratio)),height=Math.max(1,Math.round(h*ratio));
    this.ratio=ratio;
    if(this.w===width&&this.h===height)return;
    this.w=this.domElement.width=width;
    this.h=this.domElement.height=height;
    this.depth=new Float32Array(width*height);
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
  render(scene,camera){
    scene.updateMatrixWorld(true);
    this.f=this.h*camera.projectionMatrix.elements[5]*.5;
    this.depth.fill(0);
    this.sky(scene,camera);
    const image=this.ctx.getImageData(0,0,this.w,this.h);
    this.pixels=new Uint32Array(image.data.buffer);
    this.info.render.triangles=this.info.render.calls=0;
    this.fog=scene.fog;
    const sun=scene.children.find(n=>n.isDirectionalLight);
    this.light=sun.position.clone().sub(sun.target.position).normalize();
    this.power=sun.intensity*.25;
    this.ambient=scene.children.find(n=>n.isHemisphereLight).intensity*.265;
    const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    scene.traverseVisible(n=>{
      if(!n.isMesh||n.material.isShaderMaterial||(n.frustumCulled&&!frustum.intersectsObject(n)))return;
      this.mesh(n,camera);
    });
    this.ctx.putImageData(image,0,0);
  }
  mesh(mesh,camera){
    const g=mesh.geometry,m=mesh.material,idx=g.index?.array;
    const p=g.attributes.position.array,colors=g.attributes.color;
    const mv=new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld).elements;
    const count=idx?idx.length:p.length/3;
    const v=projectedBuffer(g),w=this.w,h=this.h,f=this.f;
    const clipX=w/(2*f),clipY=h/(2*f);
    const sun=this.light.clone().transformDirection(camera.matrixWorldInverse);
    const fog=this.fog.color,density=this.fog.density;
    this.info.render.calls++;
    const deformed=mesh.isSkinnedMesh||mesh.morphTargetInfluences?new T.Vector3():null;
    for(let i=0;i<p.length;i+=3){
      if(deformed)mesh.getVertexPosition(i/3,deformed);
      const x=deformed?deformed.x:p[i],y=deformed?deformed.y:p[i+1],z=deformed?deformed.z:p[i+2];
      v[i]=mv[0]*x+mv[4]*y+mv[8]*z+mv[12];
      v[i+1]=mv[1]*x+mv[5]*y+mv[9]*z+mv[13];
      v[i+2]=-(mv[2]*x+mv[6]*y+mv[10]*z+mv[14]);
    }
    this.info.render.triangles+=count/3;
    for(let k=0;k<count;k+=3){
      const i=idx?idx[k]*3:k*3,j=idx?idx[k+1]*3:i+3,q=idx?idx[k+2]*3:i+6;
      const az=v[i+2],bz=v[j+2],cz=v[q+2];
      if(az<near&&bz<near&&cz<near)continue;
      const ax=v[i],bx=v[j],cx=v[q],ay=v[i+1],by=v[j+1],cy=v[q+1];
      if((ax>az*clipX&&bx>bz*clipX&&cx>cz*clipX)||(ax<-az*clipX&&bx<-bz*clipX&&cx<-cz*clipX)||
        (ay>az*clipY&&by>bz*clipY&&cy>cz*clipY)||(ay<-az*clipY&&by<-bz*clipY&&cy<-cz*clipY))continue;
      const nx=(bz-az)*(cy-ay)-(by-ay)*(cz-az),ny=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
      const nz=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax),dot=nx*ax+ny*ay-nz*az;
      const len=Math.sqrt(nx*nx+ny*ny+nz*nz);
      if(!len)continue;
      const lit=Math.max(0,(nx*sun.x+ny*sun.y+nz*sun.z)*(dot>0?-1:1)/len);
      const mist=1-Math.exp(-Math.pow(Math.max(0,(az+bz+cz)/3)*density,2));
      const factor=(m.isMeshBasicMaterial?1:this.ambient+lit*this.power)*(1-mist);
      const tint=pack(byte((colors?colors.getX(i/3):m.color.r)*factor+mist*fog.r),
        byte((colors?colors.getY(i/3):m.color.g)*factor+mist*fog.g),
        byte((colors?colors.getZ(i/3):m.color.b)*factor+mist*fog.b));
      if(az>=near&&bz>=near&&cz>=near){
        this.face(ax,ay,az,bx,by,bz,cx,cy,cz,tint,m.wireframe);
      }else{
        const points=clip([ax,ay,az],[bx,by,bz],[cx,cy,cz]);
        for(let t=2;t<points.length;t++)this.face(...points[0],...points[t-1],...points[t],tint,m.wireframe);
      }
    }
  }
  face(ax,ay,az,bx,by,bz,cx,cy,cz,col,wire){
    const w=this.w,h=this.h,f=this.f;
    const za=1/az,zb=1/bz,zc=1/cz;
    const x0=w*.5+ax*f*za,x1=w*.5+bx*f*zb,x2=w*.5+cx*f*zc;
    const y0=h*.5-ay*f*za,y1=h*.5-by*f*zb,y2=h*.5-cy*f*zc;
    const l=Math.max(0,Math.ceil(Math.min(x0,x1,x2))),r=Math.min(w-1,Math.floor(Math.max(x0,x1,x2)));
    const top=Math.max(0,Math.ceil(Math.min(y0,y1,y2))),bottom=Math.min(h-1,Math.floor(Math.max(y0,y1,y2)));
    if(l>r||top>bottom)return;
    const area=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2);
    if(Math.abs(area)<.012)return;
    const dx0=(y1-y2)/area,dy0=(x2-x1)/area,dx1=(y2-y0)/area,dy1=(x0-x2)/area;
    const edgeA=Math.abs(dx0)+Math.abs(dy0),edgeB=Math.abs(dx1)+Math.abs(dy1);
    const edgeC=Math.abs(dx0+dx1)+Math.abs(dy0+dy1);
    for(let y=top;y<=bottom;y++){
      let a=dx0*(l-x2)+dy0*(y-y2),b=dx1*(l-x2)+dy1*(y-y2);
      for(let x=l,index=y*w+l;x<=r;x++,index++,a+=dx0,b+=dx1){
        const c=1-a-b;
        if(a<-.000001||b<-.000001||c<-.000001)continue;
        if(wire&&a>edgeA&&b>edgeB&&c>edgeC)continue;
        const z=za*a+zb*b+zc*c;
        if(z>this.depth[index]){this.pixels[index]=col;this.depth[index]=z;}
      }
    }
  }
}
