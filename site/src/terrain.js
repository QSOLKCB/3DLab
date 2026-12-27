// Horizontal coordinates are east (x) and forward (s). Rendered Z is -s.
// All samples, including the halo used by normals, use the global lattice.
export const cells=24,spacing=8,width=cells*spacing,radius=3;
export const defaultSeed=1983;
export const validSeed=n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff;

export function randomAt(seed,i,j){
  let h=seed^Math.imul(i,0x1f1f1f1f)^Math.imul(j,0x45d9f3b);
  h=Math.imul(h^(h>>>16),0x7feb352d);
  h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967296;
}
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
function noise(seed,x,s,scale){
  x/=scale;s/=scale;
  const i=Math.floor(x),j=Math.floor(s),u=smooth(x-i),v=smooth(s-j);
  return mix(mix(randomAt(seed,i,j),randomAt(seed,i+1,j),u),
    mix(randomAt(seed,i,j+1),randomAt(seed,i+1,j+1),u),v);
}

// A winding inlet between ridges. Preserve depth for the water colour.
export function elevation(seed,x,s){
  const bend=92*(noise(seed^117,0,s,230)-.5)+36*(noise(seed^37,0,s,104)-.5);
  const bank=Math.abs(x-bend)-30-23*noise(seed^9,x,s,119);
  const ridge=1-Math.abs(2*noise(seed^73,x,s,165)-1);
  const rock=noise(seed^15,x,s,62)-.5;
  const scree=noise(seed^54,x,s,24)-.5;
  const high=Math.max(0,Math.min(1,(bank-12)/203));
  const foothill=Math.min(38,bank*.36);
  return foothill+smooth(high)*(6+111*ridge*ridge+44*rock+18*scree)+
    15*rock+6*scree+2*(noise(seed^123,x,s,11)-.5);
}

// Reconstruct the very same two triangles used in each ground cell.
export function ground(seed,x,s){
  const i=Math.floor(x/spacing)*spacing,j=Math.floor(s/spacing)*spacing;
  const u=(x-i)/spacing,v=(s-j)/spacing,h=(a,b)=>Math.max(0,elevation(seed,a,b));
  const a=h(i,j),b=h(i+spacing,j+spacing);
  return u>v?a*(1-u)+b*v+h(i+spacing,j)*(u-v):a*(1-v)+b*u+h(i,j+spacing)*(v-u);
}

function tint(depth,ny,variation){
  if(depth<0){
    const shoal=Math.exp(depth*.24);
    return [.012+.068*shoal,.16+.46*shoal,.245+.29*shoal];
  }
  if(depth<1.6)return [.67,.63,.44];
  if(depth>104+variation*17&&ny>.55)return [.86,.92,.98];
  if(ny<.73||depth>74+variation*16)return [.235,.247,.255];
  if(depth>45+variation*18)return [.208,.29,.164];
  return [.082,.244,.119];
}

export function tile(seed,x,s){
  const stride=cells+1,halo=stride+2,heights=new Float64Array(halo*halo);
  for(let j=-1;j<=stride;j++)for(let i=-1;i<=stride;i++){
    heights[(j+1)*halo+i+1]=elevation(seed,(x*cells+i)*spacing,(s*cells+j)*spacing);
  }
  const position=new Float32Array(stride*stride*3);
  const normal=new Float32Array(position.length),color=new Float32Array(position.length);
  const index=new Uint16Array(cells*cells*6);
  for(let j=0;j<stride;j++)for(let i=0;i<stride;i++){
    const n=j*stride+i,k=3*n,p=(j+1)*halo+i+1,raw=heights[p];
    const dx=Math.max(0,heights[p-1])-Math.max(0,heights[p+1]);
    const dz=Math.max(0,heights[p+halo])-Math.max(0,heights[p-halo]);
    const len=Math.hypot(dx,2*spacing,dz),ny=2*spacing/len;
    position.set([i*spacing,Math.max(0,raw),-j*spacing],k);
    normal.set([dx/len,ny,dz/len],k);
    const v=randomAt(seed^341,x*cells+i,s*cells+j);
    const rgb=tint(raw,ny,v),shade=raw<0 ? .96+.08*v : .78+.41*v;
    for(let a=0;a<3;a++)color[k+a]=rgb[a]*shade;
    if(i<cells&&j<cells)index.set([n,n+1,n+stride+1,n,n+stride+1,n+stride],6*(j*cells+i));
  }
  return {x,s,position,normal,color,index};
}

// Compare independently generated buffers. Offsets put local vertices in the
// same frame. An edge includes both corners and each of the intervening samples.
export function border(a,b){
  const dx=b.x-a.x,ds=b.s-a.s;
  if(Math.abs(dx)+Math.abs(ds)!==1)throw Error('Terrain tiles must share a side.');
  const stride=cells+1;
  let gap=0,normal=0,color=0,first=null;
  for(let i=0;i<stride;i++){
    const u=3*(dx?i*stride+(dx>0?cells:0):i+(ds>0?cells*stride:0));
    const v=u-3*cells*(dx+stride*ds);
    const distance=Math.hypot(a.position[u]-b.position[v]-dx*width,
      a.position[u+1]-b.position[v+1],a.position[u+2]-b.position[v+2]+ds*width);
    gap=Math.max(gap,distance);
    for(let c=0;c<3;c++){
      normal=Math.max(normal,Math.abs(a.normal[u+c]-b.normal[v+c]));
      color=Math.max(color,Math.abs(a.color[u+c]-b.color[v+c]));
    }
    if(first===null&&(gap!==0||normal!==0||color!==0))first=i;
  }
  return {gap,normal,color,first};
}

export function stream(seed,add=()=>{},remove=()=>{}){
  if(!validSeed(seed))throw Error('Choose an unsigned 32-bit seed.');
  const tiles=new Map();
  const stats={generated:0,retired:0,edges:0,pairs:0,maxGap:0,maxNormal:0,maxColor:0,
    mismatches:0,firstFault:null};
  const key=(i,j)=>i+','+j;
  let cx,cs;
  function discard(t){
    remove(t);tiles.delete(key(t.x,t.s));stats.retired++;
  }
  function move(x,s){
    const tx=Math.floor(x/width),ts=Math.floor(s/width);
    if(cx===tx&&cs===ts)return false;
    cx=tx;cs=ts;
    for(const t of tiles.values()){
      if(Math.abs(t.x-cx)>radius||Math.abs(t.s-cs)>radius)discard(t);
    }
    for(let j=cs-radius;j<=cs+radius;j++)for(let i=cx-radius;i<=cx+radius;i++){
      if(tiles.has(key(i,j)))continue;
      const t=tile(seed,i,j);
      tiles.set(key(i,j),t);add(t);stats.generated++;
      for(const [di,dj] of [[0,-1],[-1,0],[0,1],[1,0]]){
        const other=tiles.get(key(i+di,j+dj));
        if(!other)continue;
        const diff=border(t,other);
        stats.edges++;stats.pairs+=cells+1;
        stats.maxGap=Math.max(stats.maxGap,diff.gap);
        stats.maxNormal=Math.max(stats.maxNormal,diff.normal);
        stats.maxColor=Math.max(stats.maxColor,diff.color);
        if(diff.first!==null){
          stats.mismatches++;
          stats.firstFault??={metres:s,tile:[i,j],neighbour:[other.x,other.s],...diff};
        }
      }
    }
    return true;
  }
  return {tiles,stats,move,clear(){for(const t of tiles.values())discard(t);cx=cs=undefined;}};
}

// Shared by the renderer and the headless survey cost model.
export function forest(t,seed){
  const trees=[];
  for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){
    const k=(j*(cells+1)+i)*3,h=t.position[k+1];
    if(h<3||h>61||t.normal[k+1]<.8)continue;
    const x=t.x*cells+i,s=t.s*cells+j,r=randomAt(seed^71,x,s);
    const cover=randomAt(seed^95,Math.floor(x/6),Math.floor(s/6));
    if(r>cover*.72)continue;
    const size=5+randomAt(seed^52,x,s)*10;
    trees.push([i*spacing+3*Math.sin(r*71),h,j*spacing+3*Math.cos(r*81),size,r]);
  }
  return trees;
}
export function inHorizon(dx,ds){
  const nearest=Math.max(0,Math.abs(dx+width/2)-width/2-spacing)**2+
    Math.max(0,Math.abs(ds+width/2)-width/2-spacing)**2;
  return nearest<(radius*width-32)**2;
}
