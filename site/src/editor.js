import {Level} from '../vendor/level.js';
import {initialMap,validate} from './sim.js';
import {clamp} from '../vendor/modules/math/index.js';
export const tiles={'#':['Wall','#6c7e96'],'.':['Floor','#343d49'],'~':['Lava','#ee563e'],
  S:['Spawn','#43e2ac'],E:['Flag','#fd7183'],a:['Relay A','#ffc161'],A:['Gate A','#de9029'],b:['Relay B','#d698ff'],B:['Gate B','#ab6df9']};
const $=id=>document.getElementById(id);
const grid=$('grid'),ctx=grid.getContext('2d');
let map=structuredClone(initialMap),pen='#',cursor=[1,1],undo=[],step,left,top;
export const current=()=>map;
export function valid(){return Level.check(map).ok;}
function remember(){undo.push(map);if(undo.length>80)undo.shift();}
export function replace(next){remember();map=next;cursor=[1,1];draw();}
export function draw(){
  const w=map.rows[0].length,h=map.rows.length,W=grid.clientWidth,H=grid.clientHeight;
  if(!W||!H)return;
  const d=devicePixelRatio;
  grid.width=W*d;grid.height=H*d;ctx.scale(d,d);
  step=Math.min(W/w,H/h);left=(W-w*step)/2;top=(H-h*step)/2;
  ctx.translate(left,top);
  ctx.font='bold '+Math.floor(step*.52)+'px Space, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  map.rows.forEach((row,y)=>[...row].forEach((t,x)=>{
    ctx.fillStyle=tiles[t][1];ctx.fillRect(x*step+1,y*step+1,step-2,step-2);
    if(!'#.'.includes(t)){ctx.fillStyle='#16171d';ctx.fillText(t,(x+.5)*step,(y+.5)*step);}
  }));
  ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.strokeRect(cursor[0]*step+1,cursor[1]*step+1,step-2,step-2);
  const r=Level.check(map);
  $('size').textContent=w+' × '+h;
  $('check').textContent=r.ok?'Route verified · '+r.steps+' steps to the flag':r.issues[0].message;
  $('check').classList.toggle('invalid',!r.ok);
  $('try').disabled=!r.ok;$('undo').disabled=!undo.length;
}
function paint(x,y,t){
  const w=map.rows[0].length,h=map.rows.length;
  if(x<=0||y<=0||x>=w-1||y>=h-1||map.rows[y][x]===t)return;
  const rows=map.rows.map(row=>'abSE'.includes(t)?row.replace(t,'.'):row);
  rows[y]=rows[y].slice(0,x)+t+rows[y].slice(x+1);
  remember();map={...map,rows};cursor=[x,y];draw();
}
function at(e){
  const rect=grid.getBoundingClientRect();
  paint(Math.floor((e.clientX-rect.left-left)/step),Math.floor((e.clientY-rect.top-top)/step),e.buttons===2?'.':pen);
}
grid.onpointerdown=e=>{grid.setPointerCapture(e.pointerId);at(e);};
grid.onpointermove=e=>{if(grid.hasPointerCapture(e.pointerId)&&e.buttons)at(e);};
grid.oncontextmenu=e=>e.preventDefault();
grid.onkeydown=e=>{
  if(e.key==='Enter')paint(...cursor,pen);
  else if(e.key.startsWith('Arrow')){
    e.preventDefault();
    const [x,y]=cursor;
    cursor=[clamp(x+(e.key==='ArrowRight')-(e.key==='ArrowLeft'),1,map.rows[0].length-2),
      clamp(y+(e.key==='ArrowDown')-(e.key==='ArrowUp'),1,map.rows.length-2)];
    draw();
  }
};
export function resetMap(){replace(structuredClone(initialMap));}
export function bindEditor(){
  document.querySelectorAll('[data-tile]').forEach(b=>{
    b.classList.toggle('selected',b.dataset.tile===pen);
    b.onclick=()=>{pen=b.dataset.tile;bindEditor();};
  });
  $('undo').onclick=()=>{if(undo.length)map=undo.pop();draw();};
  $('open').onclick=()=>$('openMap').click();
  $('openMap').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    try{
      if(file.size>131072)throw Error('Map exceeds 128 KiB');
      const level=validate(JSON.parse(await file.text()));
      replace(level);
    }catch(err){$('check').textContent='Import failed · '+err.message;$('check').classList.add('invalid');}
  };
  $('try').onclick=()=>{if(valid())location.hash='flag';};
  draw();
}
export function minimap(canvas,a){
  const ctx=canvas.getContext('2d'),g=a.world,k=Math.min(178/g.w,138/g.h);
  ctx.clearRect(0,0,188,148);ctx.save();ctx.translate(94-g.w*k/2,74-g.h*k/2);
  for(let i=0;i<g.cells.length;i++){
    const t=g.cells[i],x=i%g.w*k,y=Math.floor(i/g.w)*k;
    if('abAB'.includes(t)&&(a.mask&Level.bit(t.toLowerCase()))||t==='E'&&a.taken)continue;
    if(t==='.'){continue;}
    ctx.fillStyle=tiles[t][1];ctx.fillRect(x,y,k-.5,k-.5);
    if(k>=9&&'SEab'.includes(t)){ctx.fillStyle='#13141a';ctx.font='bold 9px sans-serif';ctx.fillText(t,x+1,y+k-2);}
  }
  ctx.translate((a.x/4+.5)*k,(a.z/4+.5)*k);ctx.rotate(-a.yaw);
  ctx.fillStyle='white';ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(5,5);ctx.lineTo(-5,5);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
}
