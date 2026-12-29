// Split transitions end at the nominal split, where the finer map stops.
// The wider map covers this extra strip without enlarging its far corners.
export const bands=[0,2,4];
export const offsets=[-1.2,-.9,-.6,-.3,0,.3,.6,.9,1.2];
export const variants=[
  {id:'free',label:'Original',snap:false,blend:false},
  {id:'snap',label:'Snap',snap:true,blend:false},
  {id:'blend',label:'Blend',snap:false,blend:true},
  {id:'both',label:'Both',snap:true,blend:true}
];

export function correction(coordinate,step){
  return Math.round(coordinate/step)*step-coordinate;
}

// A valid lit sample from the coarser map has value zero. It must still
// participate in the blend. Clear the scratch buffer before each lookup.
export function applySlice(map,view,mask,near,far,band,scratch){
  map.apply(view,mask,near,far);
  if(!band)return;
  scratch.fill(0);
  map.apply(view,scratch,near-band,near);
  for(let i=0;i<mask.length;i++){
    if(!view.receivers[i])continue;
    const d=1/view.depth[i];
    if(d<near-band||d>=near)continue;
    const t=(d-near+band)/band;
    mask[i]=Math.round(mask[i]+(scratch[i]-mask[i])*t*t*(3-2*t));
  }
}

// Use fixed centre-view receiver IDs. A translated camera with identical
// orientation changes the view depth of every point by the same amount.
export function transition(a,b,receivers,width,height){
  const cols=10,rows=6,w=width/cols,h=height/rows;
  const sums=new Uint32Array(cols*rows);
  let total=0,points=0,changed=0,peak=0;
  for(let i=0;i<receivers.length;i++){
    if(!receivers[i])continue;
    const d=Math.abs(a[i]-b[i]);
    points++;
    if(!d)continue;
    total+=d;
    if(d>8)changed++;
    peak=Math.max(peak,d);
    sums[Math.floor(i/(width*h))*cols+Math.floor(i%width/w)]+=d;
  }
  if(!points)throw Error('No fixed shadow receivers');
  const energy=Math.max(...sums),index=sums.indexOf(energy);
  return {points,changed,peak,mean:total/points,
    crop:{x:index%cols*w,y:Math.floor(index/cols)*h,w,h,energy}};
}
