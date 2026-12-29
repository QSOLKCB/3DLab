import {brushes,history,paint,move,segment,fill} from './world.js';
import {Level} from '../vendor/level.js';
import {initialMap,validate} from './sim.js';
import {clamp} from '../vendor/modules/math/index.js';
export const tiles={'#':['Wall','#6c7e96'],'.':['Floor','#343d49'],'~':['Lava','#ee563e'],
  S:['Spawn','#43e2ac'],E:['Flag','#fd7183'],a:['Relay A','#ffc161'],A:['Gate A','#de9029'],b:['Relay B','#d698ff'],B:['Gate B','#ab6df9']};

const $=id=>document.getElementById(id);
const grid=$('grid'),ctx=grid.getContext('2d');
const edits=history({map:initialMap,world:[]});
let pen='#',cursor=[1,1],step,left,top,stroke,moving=-1,request=0;
export const current=()=>edits.state.map;
export const placements=()=>edits.state.world;
export function valid(){return Level.check(current()).ok;}
export function cancelEdit(){
  stroke=null;moving=-1;request++;
}
export function replace(map,world=[]){
  cancelEdit();edits.reset({map,world});cursor=[1,1];draw();
}
function commitMap(map){
  cancelEdit();edits.set({map,world:[]});cursor=[1,1];draw();
}
function selectPlacement(){
  const world=placements(),list=$('hierarchy'),groups=new Map();
  list.replaceChildren(new Option('Find placement · '+world.length,-1));
  let selected=-1;
  world.forEach(([x,y,kind],i)=>{
    const [name,,,category]=brushes[kind];
    if(!groups.has(category)){
      const group=document.createElement('optgroup');
      group.label=category;groups.set(category,group);list.append(group);
    }
    groups.get(category).append(new Option(name+' · '+x+', '+y,i));
    if(x===cursor[0]&&y===cursor[1])selected=i;
  });
  list.value=String(selected);
  $('fillCell').disabled=moving>=0||!['moss','slate','.'].includes(pen)||current().rows[cursor[1]][cursor[0]]!=='.';
  $('moveCell').disabled=selected<0&&moving<0;
  $('moveCell').textContent=moving<0?'Move':'Cancel move';
  $('removeCell').disabled=selected<0||moving>=0;
  const [x,y]=cursor,t=current().rows[y][x];
  $('cellInfo').textContent=moving>=0?'Select empty floor · Esc cancels':
    x+', '+y+'  ·  '+tiles[t][0]+'  ·  '+(Level.blocked(t,0,Level.world(current()).need)?'Blocked at start':'Walkable');
}
function marker(x,y,kind){
  const [,color,base]=brushes[kind];
  ctx.fillStyle=color;
  ctx.fillRect(x*step+1,y*step+1,step-2,step-2);
  if(base==='.')return;
  ctx.save();ctx.translate((x+.5)*step,(y+.5)*step);ctx.scale(step,step);
  ctx.fillStyle='#18232e';
  if(kind==='pine'){
    ctx.beginPath();ctx.moveTo(0,-.34);ctx.lineTo(.29,.2);ctx.lineTo(-.29,.2);ctx.fill();
    ctx.fillRect(-.06,.15,.12,.16);
  }else if(kind==='crate'){
    ctx.fillRect(-.28,-.28,.56,.56);ctx.fillStyle=color;
    ctx.rotate(Math.PI/4);ctx.fillRect(-.3,-.04,.6,.08);ctx.fillRect(-.04,-.3,.08,.6);
  }else{
    ctx.beginPath();ctx.arc(0,0,.28,0,2*Math.PI);ctx.fill();
    ctx.beginPath();ctx.arc(0,0,.12,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
  }
  ctx.restore();
}
export function draw(){
  const map=current(),w=map.rows[0].length,h=map.rows.length,W=grid.clientWidth,H=grid.clientHeight;
  if(!W||!H||!$('hierarchy'))return;
  cursor=[clamp(cursor[0],1,w-2),clamp(cursor[1],1,h-2)];
  const d=devicePixelRatio;
  grid.width=W*d;grid.height=H*d;ctx.scale(d,d);
  step=Math.min(W/w,H/h);left=(W-w*step)/2;top=(H-h*step)/2;
  ctx.translate(left,top);
  ctx.font='bold '+Math.floor(step*.52)+'px Space, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  map.rows.forEach((row,y)=>[...row].forEach((t,x)=>{
    ctx.fillStyle=tiles[t][1];ctx.fillRect(x*step+1,y*step+1,step-2,step-2);
    if(!'#.'.includes(t)){ctx.fillStyle='#16171d';ctx.fillText(t,(x+.5)*step,(y+.5)*step);}
  }));
  const r=Level.check(map);
  if(!$('collisionOnly').checked)for(const item of placements())marker(...item);
  if(r.ok&&$('showRoute').checked){
    ctx.strokeStyle='#ffffffbc';ctx.lineWidth=Math.max(1,step*.075);
    ctx.setLineDash([step*.17,step*.12]);ctx.beginPath();
    for(const [x,y] of Level.trace(Level.world(map),r.route))ctx.lineTo((x+.5)*step,(y+.5)*step);
    ctx.stroke();ctx.setLineDash([]);
  }
  ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.strokeRect(cursor[0]*step+1,cursor[1]*step+1,step-2,step-2);
  $('size').textContent=w+' × '+h+' · 4 m grid';
  $('check').textContent=r.ok?'Route verified · '+r.steps+' steps to the flag':r.issues[0].message;
  $('check').classList.toggle('invalid',!r.ok);
  $('try').disabled=!r.ok;$('undo').disabled=!edits.canUndo;$('redo').disabled=!edits.canRedo;
  selectPlacement();
}
function apply(cells,tool){
  request++;
  try{
    let next=edits.state;
    for(const [x,y] of cells){
      cursor=[x,y];
      next=moving>=0?move(next,moving,x,y):paint(next,x,y,tool);
    }
    if(next!==edits.state){
      edits.set(next,stroke?.changed);
      if(stroke)stroke.changed=true;
    }
    moving=-1;draw();
  }catch(e){draw();$('check').textContent=e.message;}
}
function point(e){
  const rect=grid.getBoundingClientRect();
  const x=Math.floor((e.clientX-rect.left-left)/step),y=Math.floor((e.clientY-rect.top-top)/step);
  if(x>0&&y>0&&x<current().rows[0].length-1&&y<current().rows.length-1)return [x,y];
}
grid.onpointerdown=e=>{
  const p=point(e);
  if(!p||stroke||![0,2].includes(e.button))return;
  if(moving>=0){apply([p],pen);return;}
  grid.setPointerCapture(e.pointerId);
  stroke={id:e.pointerId,last:p,tool:e.button===2?'.':pen,changed:false};
  apply([p],stroke.tool);
};
grid.onpointermove=e=>{
  if(stroke?.id!==e.pointerId||!e.buttons)return;
  const p=point(e);
  if(p&&(!stroke.last||p[0]!==stroke.last[0]||p[1]!==stroke.last[1]))
    apply(stroke.last?segment(stroke.last,p):[p],stroke.tool);
  stroke.last=p;
};
grid.onlostpointercapture=grid.onpointerup=grid.onpointercancel=e=>{
  if(stroke?.id===e.pointerId)stroke=null;
};
grid.oncontextmenu=e=>e.preventDefault();
grid.onkeydown=e=>{
  if(stroke)return;
  if(e.key==='Enter')apply([cursor],pen);
  else if(e.key.startsWith('Arrow')){
    e.preventDefault();
    const [x,y]=cursor;
    cursor=[x+(e.key==='ArrowRight')-(e.key==='ArrowLeft'),y+(e.key==='ArrowDown')-(e.key==='ArrowUp')];
    draw();
  }
};
export function resetMap(){commitMap(initialMap);}
function choose(tool){
  pen=tool;moving=-1;
  document.querySelectorAll('[data-tile]').forEach(b=>b.classList.toggle('selected',b.dataset.tile===pen));
  draw();
}
document.addEventListener('keydown',e=>{
  if($('editor').hidden||!$('hierarchy')||document.querySelector('dialog[open]'))return;
  if(e.key==='Escape'){cancelEdit();draw();}
  if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){
    e.preventDefault();
    $(e.shiftKey||e.key.toLowerCase()==='y'?'redo':'undo').click();
  }
});
export function bindEditor(){
  cancelEdit();
  document.querySelectorAll('[data-tile]').forEach(b=>b.onclick=()=>choose(b.dataset.tile));
  for(const key of ['undo','redo'])$(key).onclick=()=>{cancelEdit();edits[key]();draw();};
  $('hierarchy').onchange=e=>{
    const item=placements()[Number(e.target.value)];
    if(item){cursor=item.slice(0,2);choose(item[2]);grid.focus();}
  };
  $('fillCell').onclick=()=>{
    cancelEdit();
    try{edits.set(fill(edits.state,...cursor,pen));draw();}
    catch(e){$('check').textContent=e.message;}
  };
  $('removeCell').onclick=()=>apply([cursor],'.');
  $('moveCell').onclick=()=>{
    moving=moving>=0?-1:Number($('hierarchy').value);draw();grid.focus();
  };
  $('collisionOnly').onchange=$('showRoute').onchange=draw;
  $('open').onclick=()=>$('openMap').click();
  $('openMap').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    const token=++request;
    try{
      if(file.size>131072)throw Error('Map exceeds 128 KiB');
      const level=validate(JSON.parse(await file.text()));
      if(token===request)commitMap(level);
    }catch(err){
      if(token===request){$('check').textContent='Import failed · '+err.message;$('check').classList.add('invalid');}
    }
  };
  $('try').onclick=()=>{if(valid())location.hash='flag';};
  choose(pen);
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
