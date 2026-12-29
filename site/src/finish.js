// Seamless 128² tiles in glTF image order. RGB colour is encoded sRGB.
// Normals and packed roughness (G) / metallic (B) are linear data.
export const size=128;
export const finishes=['Brushed','Hammered','Weave'];
const wrap=i=>i&(size-1);
const index=(x,y)=>wrap(y)*size+wrap(x);

export function tile(kind,seed){
  if(!finishes.includes(kind)||!Number.isInteger(seed)||seed<0||seed>65535)
    throw new RangeError('Invalid finish or seed.');
  let state=seed;
  function random(){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  }
  const count=size*size,height=new Float32Array(count);
  const grain=Float32Array.from({length:count},random);
  const tau=2*Math.PI;
  // Periodic noise with smooth interpolation across each cell boundary.
  function noise(x,y,w,h){
    const i=Math.floor(x/w),j=Math.floor(y/h);
    const smooth=t=>t*t*(3-2*t);
    const u=smooth(x/w-i),v=smooth(y/h-j);
    const row=b=>grain[index(i*w,b*h)]*(1-u)+grain[index((i+1)*w,b*h)]*u;
    return row(j)*(1-v)+row(j+1)*v;
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=index(x,y);
    if(kind==='Brushed')height[i]=.65*noise(x,y,32,1)+.18*grain[i]+.17*noise(x,y,64,4);
    if(kind==='Hammered')height[i]=.72*noise(x,y,8,8)+.23*noise(x,y,4,4)+.05*grain[i];
    if(kind==='Weave'){
      const axis=((x>>3)+(y>>3))%2?x:y;
      height[i]=.45-.36*Math.cos(tau*(axis+.5)/8)+.06*Math.sin(tau*axis/4)+.08*grain[i];
    }
  }
  const colour=new Uint8ClampedArray(count*4),normal=colour.slice(),packed=colour.slice();
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=index(x,y),j=i*4,z=height[i];
    const dx=height[index(x-1,y)]-height[index(x+1,y)];
    const dy=height[index(x,y-1)]-height[index(x,y+1)];
    const scale=127.5/Math.hypot(dx,dy,1);
    normal[j]=127.5+scale*dx;
    normal[j+1]=127.5+scale*dy;
    normal[j+2]=127.5+scale;
    colour[j]=colour[j+1]=colour[j+2]=(kind==='Weave'?90+160*z:168+85*z);
    packed[j]=packed[j+2]=255;
    packed[j+1]=255-85*z;
    colour[j+3]=normal[j+3]=packed[j+3]=255;
  }
  return {colour,normal,packed};
}
