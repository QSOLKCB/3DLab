// Base-colour maps are filtered in linear light. Tables avoid a power function
// for each channel of every covered pixel.
const srgb=Float32Array.from({length:256},(_,i)=>{
  const x=i/255;
  return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
});
const linear=Float32Array.from({length:256},(_,i)=>i/255);
const display=Uint8Array.from({length:8193},(_,i)=>{
  const x=i/8192;
  return Math.round(255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055));
});
export const byte=x=>display[Math.max(0,Math.min(8192,Math.round(8192*x)))];
export const pack=(r,g,b)=>r|(g<<8)|(b<<16)|0xff000000;

const cache=new WeakMap();
export function textureData(map){
  const known=cache.get(map);
  if(known&&known.version===map.version)return known.data;
  const {width:w,height:h,data}=map.image;
  if(!w||!h)return null;
  let pixels=data;
  if(!pixels){
    // Only already decoded, embedded images and locally drawn canvases enter
    // this path. Read back once, without creating URLs or fetching resources.
    const c=document.createElement('canvas');
    const scale=Math.min(1,4096/w,4096/h,Math.sqrt(4194304/(w*h)));
    c.width=Math.max(1,Math.floor(w*scale));c.height=Math.max(1,Math.floor(h*scale));
    const ctx=c.getContext('2d');
    ctx.drawImage(map.image,0,0,c.width,c.height);
    pixels=ctx.getImageData(0,0,c.width,c.height);
  }
  const result=data?{width:w,height:h,data}:pixels;
  cache.set(map,{version:map.version,data:result});
  return result;
}

// Coordinates are in texels. Wrap both neighbours independently across seams.
export function address(i,n,mode){
  if(i>=0&&i<n)return i;
  if(mode==='repeat')return i-Math.floor(i/n)*n;
  if(mode==='mirror'){
    const k=i-Math.floor(i/(2*n))*2*n;
    return k<n?k:2*n-1-k;
  }
  return i<0?0:n-1;
}
export function sample(t,u,v,out,image=t.image){
  const {width:w,height:h,data:p}=image;
  const lut=t.srgb?srgb:linear;
  const shift=t.smooth?.5:0,x=u*w-shift,y=v*h-shift;
  const i=Math.floor(x),j=Math.floor(y);
  const x0=address(i,w,t.s),row=address(j,h,t.t);
  const y0=(t.flip?h-1-row:row)*w;
  const a=(x0+y0)*4;
  if(!t.smooth){
    out[0]=lut[p[a]];out[1]=lut[p[a+1]];out[2]=lut[p[a+2]];out[3]=p[a+3]/255;
    return;
  }
  const x1=address(i+1,w,t.s),next=address(j+1,h,t.t);
  const y1=(t.flip?h-1-next:next)*w;
  const b=(x1+y0)*4,c=(x0+y1)*4,d=(x1+y1)*4;
  const fx=x-i,fy=y-j;
  const wa=(1-fx)*(1-fy),wb=fx*(1-fy),wc=(1-fx)*fy,wd=fx*fy;
  for(let k=0;k<3;k++)out[k]=lut[p[a+k]]*wa+lut[p[b+k]]*wb+lut[p[c+k]]*wc+lut[p[d+k]]*wd;
  out[3]=(p[a+3]*wa+p[b+3]*wb+p[c+3]*wc+p[d+3]*wd)/255;
}

export function blend(front,back,a){
  const b=1-a;
  return pack(Math.round((front&255)*a+(back&255)*b),
    Math.round((front>>8&255)*a+(back>>8&255)*b),
    Math.round((front>>16&255)*a+(back>>16&255)*b));
}

// Cache by decoded image, not by material. A texture version change replaces
// the image. Cap extra storage and synchronous construction on large imports.
const pyramids=[new WeakMap(),new WeakMap()];
export function mipmaps(image,srgbSpace){
  if(image.width*image.height>1048576)return null;
  const cache=pyramids[Number(srgbSpace)];
  if(cache.has(image))return cache.get(image);
  const levels=[image],lut=srgbSpace?srgb:linear;
  let {width:w,height:h,data:src}=image;
  while(w>1||h>1){
    const width=Math.max(1,w>>1),height=Math.max(1,h>>1);
    const data=new Uint8Array(4*width*height);
    // Area weights include the last row and column for odd extents.
    for(let y=0;y<height;y++){
      const top=y*h/height,bottom=(y+1)*h/height;
      for(let x=0;x<width;x++){
        const left=x*w/width,right=(x+1)*w/width;
        let r=0,g=0,b=0,a=0;
        for(let j=Math.floor(top);j<bottom;j++){
          const dy=Math.min(j+1,bottom)-Math.max(j,top);
          for(let i=Math.floor(left);i<right;i++){
            const weight=dy*(Math.min(i+1,right)-Math.max(i,left));
            const k=4*(j*w+i);
            r+=weight*lut[src[k]];g+=weight*lut[src[k+1]];
            b+=weight*lut[src[k+2]];a+=weight*src[k+3];
          }
        }
        const scale=1/((right-left)*(bottom-top)),k=4*(y*width+x);
        data[k]=srgbSpace?byte(r*scale):Math.round(255*r*scale);
        data[k+1]=srgbSpace?byte(g*scale):Math.round(255*g*scale);
        data[k+2]=srgbSpace?byte(b*scale):Math.round(255*b*scale);
        data[k+3]=Math.round(a*scale);
      }
    }
    levels.push({width,height,data});
    w=width;h=height;src=data;
  }
  cache.set(image,levels);
  return levels;
}

// Nearest mip level from the longer screen-space derivative in texels.
export function mipLevel(levels,ux,vx,uy,vy){
  const size=Math.max(ux*ux+vx*vx,uy*uy+vy*vy);
  return size<2?0:Math.min(levels.length-1,Math.round(.5*Math.log2(size)));
}
