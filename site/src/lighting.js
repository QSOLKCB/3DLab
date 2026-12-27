// All masks use one byte per pixel, zero for no light removed.
export const sizes=[1024,512,256,128];
export const splits=[0,12,32,90];
export const edgeThreshold=51; // 20% of the unshadowed light
export const contactSteps=16;
export const bakeSize=384;

// The contact ray and directional map test the same light. Don't count a
// blocker twice. The static bake removes only the ambient contribution.
export function combine(receivers,cascades,baked,contacts){
  const mask=new Uint8Array(receivers.length);
  for(let i=0;i<mask.length;i++){
    if(!receivers[i])continue;
    const direct=(receivers[i]&255)/255;
    mask[i]=Math.round(direct*Math.max(cascades?.[i]??0,contacts?.[i]??0)+(1-direct)*(baked?.[i]??0));
  }
  return mask;
}

// Inner 4-connected boundary. Mark its 3x3 neighbourhood for a one-pixel
// matching tolerance. Mask edges never wrap to the next row.
function contour(mask,w){
  const edges=[],near=new Uint8Array(mask.length);
  for(let i=0;i<mask.length;i++){
    if(mask[i]<edgeThreshold)continue;
    const x=i%w;
    if(!(x>0&&mask[i-1]<edgeThreshold||x<w-1&&mask[i+1]<edgeThreshold||
      mask[i-w]<edgeThreshold||mask[i+w]<edgeThreshold))continue;
    edges.push(i);
    for(let k=i-w;k<=i+w;k+=w){
      if(k<0||k>=mask.length)continue;
      near[k]=1;
      if(x>0)near[k-1]=1;
      if(x<w-1)near[k+1]=1;
    }
  }
  return {edges,near};
}
export function compareTo(reference,width){
  const a=contour(reference,width);
  return mask=>{
    if(mask.length!==reference.length)throw Error('Shadow frames have different sizes.');
    const b=contour(mask,width);
    let intersection=0,union=0,kept=0,matched=0;
    for(let i=0;i<mask.length;i++){
      intersection+=Math.min(mask[i],reference[i]);
      union+=Math.max(mask[i],reference[i]);
    }
    for(const i of a.edges)kept+=b.near[i];
    for(const i of b.edges)matched+=a.near[i];
    const recall=a.edges.length?kept/a.edges.length:1;
    const precision=b.edges.length?matched/b.edges.length:1;
    return {overlap:union?intersection/union:1,edgePixels:b.edges.length,recall,precision,
      edgeF1:precision+recall?2*precision*recall/(precision+recall):0};
  };
}

export function budget(size,bake,contact){
  return {size,depthTexels:size*size*(splits.length-1),depthBytes:4*size*size*(splits.length-1),
    bakeBytes:bake?bakeSize*bakeSize:0,contactSteps:contact?contactSteps:0};
}

// Sample the visible depth along a short ray to the sun in view space.
// Missing screen data is never considered a blocker.
export function contactMask({w,h,f,depth,receivers,light}){
  const result=new Uint8Array(w*h);
  let samples=0;
  for(let y=0;y<h;y++)for(let x=0,i=y*w;x<w;x++,i++){
    if(!receivers[i])continue;
    const d=1/depth[i];
    if(d>32)continue;
    const px=(x+.5-w*.5)*d,py=(y+.5-h*.5)*d;
    for(let step=1;step<=contactSteps;step++){
      const t=step*.055,ray=d-light.z*t;
      if(ray<=0)break;
      const u=Math.floor(w*.5+(px+f*light.x*t)/ray),v=Math.floor(h*.5+(py-f*light.y*t)/ray);
      if(u<0||v<0||u>=w||v>=h)break;
      samples++;
      const gap=ray-1/depth[v*w+u];
      if(gap>.012+1.5*d/f&&gap<.24){
        result[i]=Math.round(255*(1-step/(contactSteps+1)));
        break;
      }
    }
  }
  return {mask:result,samples};
}

// Integrate the horizon of a static height field in eight azimuths.
// A finite radius keeps large, distant cliffs out of the local occlusion.
export function bakeGround(heights,n,cell){
  const texture=new Uint8Array(n*n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    let sum=0;
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
      if(!dx&&!dy)continue;
      let peak=0;
      for(const r of [1,2,4,8,16,32]){
        const u=x+r*dx,v=y+r*dy;
        if(u<0||v<0||u>=n||v>=n)break;
        const h=heights[v*n+u];
        if(h<=0)continue;
        const d2=r*r*cell*cell*(dx*dx+dy*dy);
        peak=Math.max(peak,h*h/(h*h+d2)/(1+d2));
      }
      sum+=peak;
    }
    texture[y*n+x]=Math.round(255*sum/8);
  }
  // Soften height-field aliasing under the thin slats before reprojection.
  const smooth=texture.slice();
  for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){
    const i=y*n+x;
    let value=0;
    for(let j=i-n;j<=i+n;j+=n)value+=texture[j-1]+texture[j]+texture[j+1];
    smooth[i]=Math.round(value/9);
  }
  return smooth;
}

export function groundMask(cpu,world,uv,depth,vertical){
  const {w:width,h:height}=cpu;
  const n=bakeSize,radius=18;
  const heights=depth.map(z=>Math.max(0,(z-vertical[1])/vertical[0]));
  const texture=bakeGround(heights,n,2*radius/n);
  const result=new Uint8Array(width*height);
  for(let y=0;y<height;y++)for(let x=0,i=y*width;x<width;x++,i++){
    if(!cpu.receivers[i])continue;
    const d=1/cpu.depth[i],px=(x+.5-width/2)*d/cpu.f,py=(height/2-y-.5)*d/cpu.f;
    const h=world[1]*px+world[5]*py-world[9]*d+world[13];
    if(h<-.07||h>.015)continue;
    const u=uv[0]*px+uv[4]*py-uv[8]*d+uv[12]-.5,v=uv[1]*px+uv[5]*py-uv[9]*d+uv[13]-.5;
    if(u<0||v<0||u>=n-1||v>=n-1)continue;
    const a=u|0,b=v|0,j=b*n+a,fx=u-a,fy=v-b;
    result[i]=Math.round((texture[j]*(1-fx)+texture[j+1]*fx)*(1-fy)
      +(texture[j+n]*(1-fx)+texture[j+n+1]*fx)*fy);
  }
  return result;
}
