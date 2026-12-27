import {course,finish,gates,gateRadius} from './sim.js';
import {HZ} from '../vendor/clock.js';

export const colours=['#ff9058','#59ded2','#c3a0ff'];
const ink='#10131a',muted='#a4adbe';

function plot(ctx,width,height,{runs,end},mode){
  const left=36,right=width-14,top=12,bottom=height-24;
  const ceiling=mode==='use'?100:Math.max(40,Math.ceil(Math.max(...runs.map(r=>r.stats.peakKmh))/40)*40);
  const x=t=>left+(right-left)*t/end,y=v=>bottom-(bottom-top)*v/ceiling;
  ctx.lineWidth=1;ctx.font='12px Space, sans-serif';ctx.fillStyle=muted;
  ctx.textAlign='right';ctx.strokeStyle='#2a313d';
  for(let i=0;i<=4;i++){
    const v=ceiling*i/4;
    ctx.fillText(v,left-8,y(v)+4);
    ctx.beginPath();ctx.moveTo(left,y(v));ctx.lineTo(right,y(v));ctx.stroke();
  }
  const count=Math.min(end,width<340?3:width<540?4:8);
  for(let i=0;i<=count;i++){
    const t=end*i/count;
    ctx.textAlign=i===0?'left':i===count?'right':'center';
    const label=end<HZ?Math.round(t)+' t':(t/HZ).toFixed(end<5*HZ?2:1)+' s';
    ctx.fillText(label,x(t),height-4);
  }
  runs.forEach(({frames},i)=>{
    ctx.beginPath();
    for(let t=0;t<frames.length;t++)ctx.lineTo(x(t),y(frames[t][mode]));
    ctx.strokeStyle=colours[i];ctx.lineWidth=2;ctx.lineJoin='round';ctx.stroke();
  });
  return (c,tick)=>{
    c.strokeStyle='#e2e6f090';c.lineWidth=1;c.setLineDash([4,4]);
    c.beginPath();c.moveTo(x(tick),top);c.lineTo(x(tick),bottom);c.stroke();c.setLineDash([]);
    runs.forEach(({frames},i)=>{
      const t=Math.min(tick,frames.length-1);
      c.beginPath();c.arc(x(t),y(frames[t][mode]),4.5,0,2*Math.PI);
      c.fillStyle=colours[i];c.fill();c.strokeStyle=ink;c.lineWidth=2;c.stroke();
    });
  };
}

// A plan view with the curves and lateral offsets exaggerated together.
function road(ctx,width,height,{runs}){
  const x=s=>17+s/finish*(width-34);
  const scale=(height-16)/66;
  const y=(s,offset=0)=>height/2+(course(s)+offset-19)*scale;
  const path=new Path2D();
  for(let s=0;s<=finish;s+=2)path.lineTo(x(s),y(s));
  ctx.lineCap='round';
  for(const [size,color] of [[23,'#292429'],[17,'#754532'],[15,'#191e29'],[12,'#383e4b']]){
    ctx.strokeStyle=color;ctx.lineWidth=size*scale;ctx.stroke(path);
  }
  ctx.setLineDash([5,5]);ctx.lineWidth=1;ctx.strokeStyle='#c9d3da80';ctx.stroke(path);ctx.setLineDash([]);
  ctx.textAlign='center';ctx.font='bold 12px Space, sans-serif';
  for(const [i,g] of gates.entries()){
    const px=x(g.s),py=y(g.s,g.x);
    ctx.fillStyle='#ffd18c';
    ctx.fillRect(px-1.5,py-gateRadius*scale,3,2*gateRadius*scale);
    ctx.fillText(i+1,px,py+(py>height/2?-12*scale:12*scale+9));
  }
  ctx.fillStyle=muted;ctx.font='11px Space, sans-serif';
  ctx.textAlign='left';ctx.fillText('0 m',2,14);
  ctx.textAlign='right';ctx.fillText('1,000 m',width-2,height-4);
  return (c,tick)=>{
    runs.forEach(({frames},i)=>{
      const t=Math.min(tick,frames.length-1),f=frames[t];
      c.beginPath();c.lineWidth=2.5;c.strokeStyle=colours[i];
      for(let j=Math.max(0,t-96);j<=t;j+=2)c.lineTo(x(frames[j].distance),y(frames[j].distance,frames[j].offset));
      c.stroke();
      c.beginPath();c.arc(x(f.distance),y(f.distance,f.offset),5.5,0,2*Math.PI);
      c.fillStyle=colours[i];c.fill();c.strokeStyle=ink;c.lineWidth=2;c.stroke();
    });
  };
}

export function chart(canvas,session,mode){
  const ctx=canvas.getContext('2d'),background=document.createElement('canvas');
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio,2);
  canvas.width=background.width=Math.round(w*dpr);
  canvas.height=background.height=Math.round(h*dpr);
  const base=background.getContext('2d');
  base.scale(dpr,dpr);
  const marker=mode==='road'?road(base,w,h,session):plot(base,w,h,session,mode);
  return tick=>{
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(background,0,0);
    ctx.save();ctx.scale(dpr,dpr);marker(ctx,tick);ctx.restore();
  };
}
